-- =============================================================================
-- Public booking hardening
--
--  * appointments.cancel_token_hash  -> independent cancellation secret
--  * shops.public_api_key            -> optional per-shop publishable key
--  * clients shop-wide unique phones -> one client per phone number per shop
--  * prevent_appointment_overlap     -> unassigned bookings block every barber
--  * create_public_booking(...)      -> atomic client dedupe + booking + token
--  * create_sale                     -> no longer fakes appointment counters
--  * recompute_client_last_visit     -> single source of truth for last visit
--  * increment_client_stats          -> revoked (unused, unsafe to keep public)
--
-- All statements are additive or replace functions with the same signatures,
-- so the current production data and the currently deployed app keep working.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

alter table public.appointments
  add column if not exists cancel_token_hash text;

alter table public.shops
  add column if not exists public_api_key text;

-- One client per phone number per shop. Phone numbers are compared by their
-- last nine digits so "0664 60 33 07" and "+213 664 60 33 07" are the same
-- person. Clients without a usable phone are left alone.
create unique index if not exists clients_shop_phone_digits_key
  on public.clients (
    shop_id,
    (case
       when length(regexp_replace(phone, '\D', '', 'g')) >= 9
         then right(regexp_replace(phone, '\D', '', 'g'), 9)
       else regexp_replace(phone, '\D', '', 'g')
     end)
  )
  where length(regexp_replace(phone, '\D', '', 'g')) >= 7;

create index if not exists clients_shop_email_idx
  on public.clients (shop_id, lower(email))
  where email <> '';

-- ---------------------------------------------------------------------------
-- 1. Overlap trigger
--
-- An appointment without an employee has no known chair, so it must block
-- every barber, and a named barber must also see it as blocking. The previous
-- version mapped NULL to a sentinel and only compared equal sentinels, which
-- allowed a named appointment to overlap an unassigned one.
-- ---------------------------------------------------------------------------
create or replace function public.prevent_appointment_overlap()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'cancelled' then
    return new;
  end if;

  if exists (
    select 1
      from public.appointments a
     where a.shop_id = new.shop_id
       and a.id <> new.id
       and a.status <> 'cancelled'
       and a.date = new.date
       and (a.employee_id is null or new.employee_id is null or a.employee_id = new.employee_id)
       and a.time::time < (new.time::time + make_interval(mins => new.duration))
       and (a.time::time + make_interval(mins => a.duration)) > new.time::time
  ) then
    raise exception 'This appointment overlaps another booking for the same barber'
      using errcode = '23P01';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Last visit
--
-- A client can visit through a completed appointment or through a paid POS
-- service sale. Keeping both sources in one helper prevents the POS from
-- inventing appointment counters and lets a deleted/edited appointment
-- recompute the real last visit instead of leaving a stale date behind.
-- ---------------------------------------------------------------------------
create or replace function public.recompute_client_last_visit(p_client_id uuid, p_shop_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appointment date;
  v_sale date;
  v_last date;
begin
  select max(a.date)
    into v_appointment
    from public.appointments a
   where a.client_id = p_client_id
     and a.shop_id = p_shop_id
     and a.status = 'completed'
     and a.date <= current_date;

  select max((s.created_at at time zone coalesce(sh.timezone, 'UTC'))::date)
    into v_sale
    from public.sales s
    join public.shops sh on sh.id = s.shop_id
   where s.client_id = p_client_id
     and s.shop_id = p_shop_id
     and s.payment_status = 'paid'
     and exists (
       select 1
         from public.sale_items si
        where si.sale_id = s.id
          and si.service_id is not null
     );

  v_last := greatest(
    coalesce(v_appointment, '0001-01-01'::date),
    coalesce(v_sale, '0001-01-01'::date)
  );

  if v_last = '0001-01-01'::date then
    v_last := null;
  end if;

  update public.clients
     set last_visit = v_last
   where id = p_client_id
     and shop_id = p_shop_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Appointment counters
--
-- Counters still follow appointments (that is what the column means), but the
-- last visit is recomputed from the real visit sources. The POS no longer
-- touches appointments_count.
-- ---------------------------------------------------------------------------
create or replace function public.sync_appointment_counters()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'cancelled' then
      update public.clients
         set appointments_count = appointments_count + 1
       where id = new.client_id and shop_id = new.shop_id;

      if new.employee_id is not null then
        update public.employees
           set appointments_count = appointments_count + 1
         where id = new.employee_id and shop_id = new.shop_id;
      end if;
    end if;

    if new.status = 'completed' then
      perform public.recompute_client_last_visit(new.client_id, new.shop_id);
    end if;

    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.status <> 'cancelled' then
      update public.clients
         set appointments_count = greatest(appointments_count - 1, 0)
       where id = old.client_id and shop_id = old.shop_id;

      if old.employee_id is not null then
        update public.employees
           set appointments_count = greatest(appointments_count - 1, 0)
         where id = old.employee_id and shop_id = old.shop_id;
      end if;
    end if;

    perform public.recompute_client_last_visit(old.client_id, old.shop_id);

    return old;
  end if;

  -- UPDATE: move the counters when the client/employee changes and adjust
  -- them when the appointment is cancelled or restored.
  if old.status <> 'cancelled' and new.status <> 'cancelled' then
    if old.client_id <> new.client_id then
      update public.clients
         set appointments_count = greatest(appointments_count - 1, 0)
       where id = old.client_id and shop_id = old.shop_id;
      update public.clients
         set appointments_count = appointments_count + 1
       where id = new.client_id and shop_id = new.shop_id;
    end if;

    if old.employee_id is distinct from new.employee_id then
      if old.employee_id is not null then
        update public.employees
           set appointments_count = greatest(appointments_count - 1, 0)
         where id = old.employee_id and shop_id = old.shop_id;
      end if;
      if new.employee_id is not null then
        update public.employees
           set appointments_count = appointments_count + 1
         where id = new.employee_id and shop_id = new.shop_id;
      end if;
    end if;
  elsif old.status <> 'cancelled' and new.status = 'cancelled' then
    update public.clients
       set appointments_count = greatest(appointments_count - 1, 0)
     where id = old.client_id and shop_id = old.shop_id;

    if old.employee_id is not null then
      update public.employees
         set appointments_count = greatest(appointments_count - 1, 0)
       where id = old.employee_id and shop_id = old.shop_id;
    end if;
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    update public.clients
       set appointments_count = appointments_count + 1
     where id = new.client_id and shop_id = new.shop_id;

    if new.employee_id is not null then
      update public.employees
         set appointments_count = appointments_count + 1
       where id = new.employee_id and shop_id = new.shop_id;
    end if;
  end if;

  perform public.recompute_client_last_visit(old.client_id, old.shop_id);
  if new.client_id is distinct from old.client_id then
    perform public.recompute_client_last_visit(new.client_id, new.shop_id);
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. POS
-- ---------------------------------------------------------------------------
create or replace function public.create_sale(
  p_client_id uuid,
  p_payment_method text,
  p_items jsonb,
  p_payment_status text default 'paid'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_sale_id uuid;
  v_item jsonb;
  v_type text;
  v_item_id uuid;
  v_quantity integer;
  v_employee_id uuid;
  v_name text;
  v_price numeric(12, 2);
  v_line_total numeric(12, 2);
  v_commission numeric(12, 2);
  v_rate numeric(5, 2);
  v_tax_rate numeric(5, 2) := 0;
  v_subtotal numeric(12, 2) := 0;
  v_tax numeric(12, 2);
  v_total numeric(12, 2);
begin
  v_shop_id := public.current_shop_id();
  if v_shop_id is null then
    raise exception 'No shop is linked to this account';
  end if;
  if p_payment_method not in ('cash', 'card') then
    raise exception 'Unsupported payment method: %', p_payment_method;
  end if;
  if p_payment_status not in ('paid', 'unpaid', 'partial') then
    raise exception 'Unsupported payment status: %', p_payment_status;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'The cart is empty';
  end if;
  if p_client_id is not null and not exists (
    select 1 from public.clients where id = p_client_id and shop_id = v_shop_id
  ) then
    raise exception 'Client not found in this shop';
  end if;

  select coalesce(tax_rate, 0) into v_tax_rate
    from public.shops
   where id = v_shop_id;

  insert into public.sales (shop_id, client_id, payment_method, payment_status)
  values (v_shop_id, p_client_id, p_payment_method, p_payment_status)
  returning id into v_sale_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_type := v_item ->> 'type';
    v_item_id := (v_item ->> 'id')::uuid;
    v_quantity := coalesce((v_item ->> 'quantity')::integer, 0);
    v_employee_id := nullif(v_item ->> 'employee_id', '')::uuid;
    v_commission := 0;
    v_rate := 0;
    if v_quantity <= 0 then raise exception 'Each item quantity must be greater than zero'; end if;
    if v_employee_id is not null and not exists (select 1 from public.employees e where e.id = v_employee_id and e.shop_id = v_shop_id) then
      raise exception 'Employee not found in this shop';
    end if;
    if v_type = 'service' then
      select s.name, s.price into v_name, v_price from public.services s where s.id = v_item_id and s.shop_id = v_shop_id and s.active;
      if not found then raise exception 'Service not found or inactive'; end if;
      v_line_total := round(v_price * v_quantity, 2);
      if v_employee_id is not null then
        select coalesce(e.commission_rate_services, 0) into v_rate from public.employees e where e.id = v_employee_id and e.shop_id = v_shop_id;
        v_commission := round(v_line_total * v_rate / 100, 2);
      end if;
      insert into public.sale_items (sale_id, shop_id, service_id, employee_id, name, unit_price, quantity, line_total, commission_amount)
      values (v_sale_id, v_shop_id, v_item_id, v_employee_id, v_name, v_price, v_quantity, v_line_total, v_commission);
    elsif v_type = 'product' then
      select p.name, round(p.price * (1 - coalesce(p.discount, 0) / 100), 2) into v_name, v_price from public.products p where p.id = v_item_id and p.shop_id = v_shop_id;
      if not found then raise exception 'Product not found'; end if;
      update public.products set stock = stock - v_quantity,
        status = case when stock - v_quantity = 0 then 'out-of-stock' when stock - v_quantity < 10 then 'low-stock' else 'in-stock' end
       where id = v_item_id and shop_id = v_shop_id and stock >= v_quantity;
      if not found then raise exception 'Not enough stock for %', v_name; end if;
      v_line_total := round(v_price * v_quantity, 2);
      if v_employee_id is not null then
        select coalesce(e.commission_rate_products, 0) into v_rate from public.employees e where e.id = v_employee_id and e.shop_id = v_shop_id;
        v_commission := round(v_line_total * v_rate / 100, 2);
      end if;
      insert into public.sale_items (sale_id, shop_id, product_id, employee_id, name, unit_price, quantity, line_total, commission_amount)
      values (v_sale_id, v_shop_id, v_item_id, v_employee_id, v_name, v_price, v_quantity, v_line_total, v_commission);
    else
      raise exception 'Unknown item type: %', v_type;
    end if;
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  v_tax := round(v_subtotal * v_tax_rate / 100, 2);
  v_total := v_subtotal + v_tax;

  update public.sales set subtotal = v_subtotal, tax = v_tax, total = v_total where id = v_sale_id;

  if p_client_id is not null then
    -- Sales are revenue, not appointments. appointments_count is maintained
    -- only by sync_appointment_counters().
    update public.clients
       set total_spent = total_spent + v_total
     where id = p_client_id and shop_id = v_shop_id;

    perform public.recompute_client_last_visit(p_client_id, v_shop_id);
  end if;

  return v_sale_id;
end;
$$;

revoke all on function public.create_sale(uuid, text, jsonb, text) from public, anon;
grant execute on function public.create_sale(uuid, text, jsonb, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Atomic public booking
--
-- The public endpoint used to run "find client, insert client, insert
-- appointment" as three separate HTTP calls. That allowed duplicate clients
-- under concurrency, left orphan clients when the appointment insert failed,
-- and interpolated user input into a PostgREST filter. This function does the
-- whole operation in one transaction, with a per-customer advisory lock, and
-- returns an independent cancellation token (only its SHA-256 is stored).
-- ---------------------------------------------------------------------------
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
    status, price, notes, cancel_token_hash
  ) values (
    p_shop_id, v_client_id, p_service_id, p_employee_id, p_date, p_time, p_duration,
    'pending', greatest(coalesce(p_price, 0), 0), nullif(trim(coalesce(p_notes, '')), ''),
    v_token_hash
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

-- ---------------------------------------------------------------------------
-- 6. Unused counter helper
-- ---------------------------------------------------------------------------
revoke all on function public.increment_client_stats(uuid, numeric) from public, anon, authenticated;
