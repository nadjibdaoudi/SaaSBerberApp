-- =============================================================================
-- Multi-tenant onboarding
--
--  * shops.onboarding_*          -> resumable setup wizard state
--  * create_shop_for_owner(...)  -> idempotent, owner derived from auth.uid()
--  * mark_onboarding_step(...)   -> records completed/skipped/pending steps
--  * protect_shop_ownership()    -> owner_id and id can never be rewritten
--  * least-privilege grants      -> direct shop inserts, TRUNCATE, and unsafe
--                                   helper execution are removed
--
-- Existing shops are marked as fully onboarded so their owners never see the
-- new wizard. No existing row is deleted or re-owned.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Resumable onboarding state
-- ---------------------------------------------------------------------------
alter table public.shops
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists onboarding_completed_steps text[] not null default '{}'::text[],
  add column if not exists onboarding_skipped_steps text[] not null default '{}'::text[];

-- Shops created before this migration are already in production. Treat them
-- as complete instead of showing their owners a setup checklist.
update public.shops
   set onboarding_completed_at = now(),
       onboarding_completed_steps = array['business', 'hours', 'services', 'team', 'logo']
 where onboarding_completed_at is null
   and created_at < now();

-- ---------------------------------------------------------------------------
-- 2. Idempotent shop creation
--
-- The owner is always auth.uid(): the client cannot choose or spoof it. The
-- unique index on shops.owner_id plus the early "return existing" branch make
-- repeated requests (double click, retry after a network error, email
-- confirmation redirect) return the same shop instead of creating another.
-- ---------------------------------------------------------------------------
create or replace function public.create_shop_for_owner(
  p_name text,
  p_owner_name text default null,
  p_phone text default null,
  p_email text default null,
  p_address text default null,
  p_city text default null,
  p_country text default 'Algeria',
  p_currency text default 'DZD',
  p_timezone text default 'Africa/Algiers',
  p_business_type text default 'Barber Shop',
  p_logo_url text default null
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_shop public.shops;
  v_name text := btrim(coalesce(p_name, ''));
  v_owner_name text := btrim(coalesce(p_owner_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_email text := btrim(coalesce(p_email, ''));
  v_address text := btrim(coalesce(p_address, ''));
  v_city text := btrim(coalesce(p_city, ''));
  v_country text := btrim(coalesce(p_country, ''));
  v_currency text := upper(btrim(coalesce(p_currency, 'DZD')));
  v_timezone text := btrim(coalesce(p_timezone, ''));
  v_business_type text := btrim(coalesce(p_business_type, ''));
  v_logo_url text := btrim(coalesce(p_logo_url, ''));
begin
  if v_uid is null then
    raise exception 'You must be signed in to create a shop' using errcode = '28000';
  end if;

  -- Idempotency: one shop per owner. A retry or a second request returns the
  -- shop that already exists and never creates a duplicate.
  select * into v_shop
    from public.shops
   where owner_id = v_uid
   order by created_at
   limit 1;

  if found then
    if v_owner_name <> '' then
      update public.profiles
         set full_name = v_owner_name,
             updated_at = now()
       where id = v_uid
         and coalesce(btrim(full_name), '') = '';
    end if;
    return v_shop;
  end if;

  -- Server-side validation. The browser validates too, but these rules are the
  -- authoritative ones because the RPC can be called directly.
  if v_name = '' then
    raise exception 'Shop name is required' using errcode = '22023';
  end if;
  if char_length(v_name) > 120 then
    raise exception 'Shop name is too long (120 characters maximum)' using errcode = '22023';
  end if;
  if v_owner_name <> '' and (char_length(v_owner_name) < 2 or char_length(v_owner_name) > 120) then
    raise exception 'Owner name must be between 2 and 120 characters' using errcode = '22023';
  end if;
  if char_length(v_phone) > 40
     or char_length(v_email) > 254
     or char_length(v_address) > 240
     or char_length(v_city) > 80
     or char_length(v_logo_url) > 2048 then
    raise exception 'One of the shop fields is too long' using errcode = '22023';
  end if;
  if v_phone <> '' and length(regexp_replace(v_phone, '\D', '', 'g')) < 6 then
    raise exception 'Phone number is invalid' using errcode = '22023';
  end if;
  if v_email <> '' and (position('@' in v_email) = 0 or position('.' in split_part(v_email, '@', 2)) = 0) then
    raise exception 'Email address is invalid' using errcode = '22023';
  end if;
  if v_currency not in ('DZD', 'EUR', 'USD', 'MAD', 'TND', 'GBP') then
    raise exception 'Unsupported currency: %', v_currency using errcode = '22023';
  end if;
  if v_logo_url <> '' and v_logo_url !~* '^https?://' then
    raise exception 'Logo URL must start with http:// or https://' using errcode = '22023';
  end if;

  -- The signup trigger normally creates the profile. Self-heal it here so a
  -- missed trigger can never make shop creation fail on the owner foreign key.
  insert into public.profiles (id, email, full_name)
  values (
    v_uid,
    nullif(v_email, ''),
    nullif(v_owner_name, '')
  )
  on conflict (id) do nothing;

  insert into public.shops (
    owner_id, name, phone, email, address, city, country, currency, timezone,
    business_type, logo_url, onboarding_completed_steps
  )
  values (
    v_uid,
    v_name,
    nullif(v_phone, ''),
    nullif(v_email, ''),
    nullif(v_address, ''),
    nullif(v_city, ''),
    coalesce(nullif(v_country, ''), 'Algeria'),
    v_currency,
    coalesce(nullif(v_timezone, ''), 'Africa/Algiers'),
    coalesce(nullif(v_business_type, ''), 'Barber Shop'),
    nullif(v_logo_url, ''),
    array['business']
  )
  returning * into v_shop;

  update public.profiles
     set full_name = coalesce(nullif(v_owner_name, ''), full_name),
         email = coalesce(nullif(email, ''), nullif(v_email, '')),
         updated_at = now()
   where id = v_uid;

  return v_shop;
exception
  when unique_violation then
    -- Two concurrent calls: the unique owner index won the race, so return
    -- the shop the other transaction just created.
    select * into v_shop
      from public.shops
     where owner_id = v_uid
     order by created_at
     limit 1;
    if v_shop.id is not null then
      return v_shop;
    end if;
    raise;
end;
$$;

revoke all on function public.create_shop_for_owner(
  text, text, text, text, text, text, text, text, text, text, text
) from public, anon;
grant execute on function public.create_shop_for_owner(
  text, text, text, text, text, text, text, text, text, text, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Resumable wizard steps
-- ---------------------------------------------------------------------------
create or replace function public.mark_onboarding_step(
  p_step text,
  p_status text default 'completed'
)
returns public.shops
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_shop public.shops;
  v_step text := lower(btrim(coalesce(p_step, '')));
  v_status text := lower(btrim(coalesce(p_status, 'completed')));
  v_all_resolved boolean;
begin
  if v_uid is null then
    raise exception 'You must be signed in to update the setup' using errcode = '28000';
  end if;
  if v_step not in ('business', 'hours', 'services', 'team', 'logo') then
    raise exception 'Unknown onboarding step: %', v_step using errcode = '22023';
  end if;
  if v_status not in ('completed', 'skipped', 'pending') then
    raise exception 'Unknown onboarding status: %', v_status using errcode = '22023';
  end if;

  select * into v_shop
    from public.shops
   where owner_id = v_uid
   order by created_at
   limit 1
   for update;

  if not found then
    raise exception 'No shop is linked to this account' using errcode = 'P0002';
  end if;

  if v_status = 'completed' then
    update public.shops
       set onboarding_completed_steps = (
             select array_agg(distinct step order by step)
               from unnest(onboarding_completed_steps || v_step) as step
           ),
           onboarding_skipped_steps = array_remove(onboarding_skipped_steps, v_step)
     where id = v_shop.id;
  elsif v_status = 'skipped' then
    update public.shops
       set onboarding_skipped_steps = (
             select array_agg(distinct step order by step)
               from unnest(onboarding_skipped_steps || v_step) as step
           ),
           onboarding_completed_steps = array_remove(onboarding_completed_steps, v_step)
     where id = v_shop.id;
  else
    update public.shops
       set onboarding_completed_steps = array_remove(onboarding_completed_steps, v_step),
           onboarding_skipped_steps = array_remove(onboarding_skipped_steps, v_step)
     where id = v_shop.id;
  end if;

  select array['business', 'hours', 'services', 'team', 'logo']
         <@ (onboarding_completed_steps || onboarding_skipped_steps)
    into v_all_resolved
    from public.shops
   where id = v_shop.id;

  update public.shops
     set onboarding_completed_at = case
           when v_all_resolved then coalesce(onboarding_completed_at, now())
           else null
         end
   where id = v_shop.id
   returning * into v_shop;

  return v_shop;
end;
$$;

revoke all on function public.mark_onboarding_step(text, text) from public, anon;
grant execute on function public.mark_onboarding_step(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Ownership is immutable
--
-- The RLS policy already checks auth.uid() = owner_id on update, but this
-- trigger makes the invariant explicit and independent of future policy edits.
-- ---------------------------------------------------------------------------
create or replace function public.protect_shop_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'A shop id cannot be changed' using errcode = '42501';
  end if;
  if new.owner_id is distinct from old.owner_id then
    raise exception 'A shop owner cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_shop_ownership on public.shops;
create trigger protect_shop_ownership
  before update on public.shops
  for each row execute function public.protect_shop_ownership();

-- ---------------------------------------------------------------------------
-- 5. Least privilege
--
-- Shops can now only be created through create_shop_for_owner(), which derives
-- the owner from the session and records onboarding state. TRUNCATE is never
-- needed from a client role and, unlike DML, it is not filtered by RLS.
-- recompute_client_last_visit() is an internal helper: it accepts an arbitrary
-- client/shop id and must not be callable by a signed-in owner.
-- ---------------------------------------------------------------------------
drop policy if exists "Owners can insert own shop" on public.shops;
revoke insert on public.shops from authenticated;

revoke truncate, references, trigger on all tables in schema public from authenticated;
revoke truncate, references, trigger on all tables in schema public from anon;
revoke delete on public.subscriptions from authenticated;
revoke delete on public.profiles from authenticated;

revoke execute on function public.recompute_client_last_visit(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.is_shop_slug_available(text) from public, anon, authenticated;
revoke execute on function public.generate_unique_shop_slug(text) from public, anon, authenticated;
revoke execute on function public.current_shop_id() from public, anon;
revoke execute on function public.owns_shop(uuid) from public, anon;
revoke execute on function public.get_effective_subscription_status(public.subscriptions) from public, anon;
revoke execute on function public.request_subscription_plan(text) from public, anon;
revoke execute on function public.handle_new_shop_trial() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.set_shop_slug() from public, anon, authenticated;
revoke execute on function public.prevent_appointment_overlap() from public, anon, authenticated;
revoke execute on function public.sync_appointment_counters() from public, anon, authenticated;
revoke execute on function public.protect_shop_ownership() from public, anon, authenticated;

-- The security-definer helper is still called by sync_appointment_counters()
-- (which runs as its owner), so revoking client execution does not break the
-- appointment counter triggers.
