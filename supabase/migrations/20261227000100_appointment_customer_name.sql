-- =============================================================================
-- Preserve the name entered on public bookings
--
-- Public bookings still link/dedupe the client by phone/email, but the
-- appointment keeps the name the customer actually typed. The SaaS UI prefers
-- appointments.customer_name over the linked client's name, so a booking made
-- as "hoho" with an existing client's phone shows "hoho" in the calendar.
-- =============================================================================

alter table public.appointments
  add column if not exists customer_name text;

comment on column public.appointments.customer_name is
  'Name entered by the customer for this booking. Falls back to the linked client name when null.';

-- Backfill existing website bookings from the structured note written by the
-- public API before this column existed ("Client: <name> | Phone: ...").
update public.appointments a
   set customer_name = nullif(trim(substring(a.notes from 'Client: ([^|]+)')), '')
 where a.customer_name is null
   and a.notes like '%Online booking%'
   and a.notes ~ 'Client: [^|]+';

create or replace function public.create_public_booking(
  p_shop_id uuid,
  p_client_name text,
  p_client_phone text,
  p_client_email text,
  p_service_id uuid,
  p_employee_id uuid,
  p_date date,
  p_time text,
  p_duration integer,
  p_price numeric,
  p_notes text
)
returns table (
  appointment_id uuid,
  client_id uuid,
  status text,
  appointment_date date,
  appointment_time text,
  duration integer,
  cancel_token text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client_id uuid;
  v_appointment_id uuid;
  v_token text;
  v_token_hash text;
  v_identity text;
  v_recent integer;
  v_phone text;
  v_email text;
  v_name text;
  v_phone_digits text;
  v_phone_key text;
  v_service_employee_ids uuid[];
  v_employee_eligible boolean := true;
begin
  if p_shop_id is null then
    raise exception 'Shop is required';
  end if;

  v_name := trim(coalesce(p_client_name, ''));
  if v_name = '' then
    raise exception 'Customer name is required';
  end if;
  if length(v_name) > 120 then
    raise exception 'Customer name is too long';
  end if;

  v_phone := nullif(trim(coalesce(p_client_phone, '')), '');
  v_phone_digits := nullif(regexp_replace(coalesce(v_phone, ''), '\D', '', 'g'), '');
  if v_phone_digits is not null and length(v_phone_digits) < 7 then
    raise exception 'A valid phone number is required';
  end if;
  if length(coalesce(v_phone_digits, '')) > 15 then
    raise exception 'The phone number is too long';
  end if;

  v_phone_key := case
    when v_phone_digits is null then null
    when length(v_phone_digits) >= 9 then right(v_phone_digits, 9)
    else v_phone_digits
  end;

  v_email := nullif(lower(trim(coalesce(p_client_email, ''))), '');
  if v_email is not null and length(v_email) > 254 then
    raise exception 'The email address is too long';
  end if;

  if p_service_id is null then
    raise exception 'Service is required';
  end if;

  select s.employee_ids
    into v_service_employee_ids
    from public.services s
   where s.id = p_service_id
     and s.shop_id = p_shop_id
     and s.active;
  if not found then
    raise exception 'Service not found for this shop';
  end if;

  if p_employee_id is not null then
    select exists (
      select 1
        from public.employees e
       where e.id = p_employee_id
         and e.shop_id = p_shop_id
         and e.status = 'active'
         and (
           (cardinality(coalesce(v_service_employee_ids, '{}'::uuid[])) > 0
             and p_employee_id = any(v_service_employee_ids))
           or
           (cardinality(coalesce(v_service_employee_ids, '{}'::uuid[])) = 0
             and (cardinality(coalesce(e.service_ids, '{}'::uuid[])) = 0
                  or p_service_id = any(e.service_ids)))
         )
    ) into v_employee_eligible;

    if not coalesce(v_employee_eligible, false) then
      raise exception 'Employee not found for this service';
    end if;
  end if;

  if p_date is null or p_time is null or p_duration is null or p_duration <= 0 then
    raise exception 'Invalid appointment time';
  end if;
  if p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid appointment time';
  end if;

  -- Serialize lookups for the same customer inside this shop. This is what
  -- prevents two concurrent requests from creating two client rows.
  v_identity := case
    when v_phone_key is not null then 'phone:' || v_phone_key
    when v_email is not null then 'email:' || v_email
    else 'anonymous'
  end;
  perform pg_advisory_xact_lock(
    hashtextextended(p_shop_id::text || ':' || v_identity, 0)
  );

  -- Phone is the stronger identity: a shared family email must never pull a
  -- booking onto a different person's phone number. Only fall back to email
  -- when no client owns that phone yet.
  if v_phone_key is not null then
    select c.id
      into v_client_id
      from public.clients c
     where c.shop_id = p_shop_id
       and (case
              when length(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g')) >= 9
                then right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 9)
              else regexp_replace(coalesce(c.phone, ''), '\D', '', 'g')
            end) = v_phone_key
     order by c.created_at asc
     limit 1;
  end if;

  if v_client_id is null and v_email is not null then
    select c.id
      into v_client_id
      from public.clients c
     where c.shop_id = p_shop_id
       and lower(coalesce(c.email, '')) = v_email
     order by c.created_at asc
     limit 1;
  end if;

  if v_client_id is null then
    insert into public.clients (shop_id, name, phone, email, status)
    values (
      p_shop_id,
      v_name,
      coalesce(trim(p_client_phone), ''),
      coalesce(trim(p_client_email), ''),
      'active'
    )
    returning id into v_client_id;
  end if;

  -- Light anti-spam guard. The optional shop API key and the edge rate limit
  -- are the primary controls; this one stops a single customer flooding a shop.
  select count(*)
    into v_recent
    from public.appointments a
   where a.shop_id = p_shop_id
     and a.client_id = v_client_id
     and a.status <> 'cancelled'
     and a.created_at > now() - interval '1 hour';

  if v_recent >= 5 then
    raise exception 'Too many bookings from this customer. Please try again later.';
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  v_token_hash := encode(extensions.digest(v_token, 'sha256'), 'hex');

  insert into public.appointments as a (
    shop_id, client_id, service_id, employee_id, date, time, duration,
    status, price, notes, cancel_token_hash, customer_name
  ) values (
    p_shop_id, v_client_id, p_service_id, p_employee_id, p_date, p_time, p_duration,
    'pending', greatest(coalesce(p_price, 0), 0), nullif(trim(coalesce(p_notes, '')), ''),
    v_token_hash, v_name
  )
  returning a.id into v_appointment_id;

  return query
    select v_appointment_id, v_client_id, 'pending'::text, p_date, p_time, p_duration, v_token;
end;
$$;

revoke all on function public.create_public_booking(
  uuid, text, text, text, uuid, uuid, date, text, integer, numeric, text
) from public, anon, authenticated;
grant execute on function public.create_public_booking(
  uuid, text, text, text, uuid, uuid, date, text, integer, numeric, text
) to service_role;
