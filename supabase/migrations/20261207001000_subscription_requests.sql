-- =============================================================================
-- 0010_subscription_requests.sql
-- Owners cannot grant themselves a paid plan. Upgrades are requested from the
-- app and activated server-side once payment is confirmed, and the request is
-- visible in the billing screen while it is pending.
-- =============================================================================

-- Trial rows are created by a security definer trigger, so the browser never
-- needs write access to subscriptions.
revoke insert, update on public.subscriptions from authenticated;

drop policy if exists "Owners can insert own shop subscriptions" on public.subscriptions;
drop policy if exists "Owners can update own shop subscriptions" on public.subscriptions;

create table if not exists public.subscription_requests (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  requested_plan text not null check (requested_plan in ('six_months', 'yearly')),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists subscription_requests_shop_id_idx
  on public.subscription_requests (shop_id);

-- One open request per shop.
create unique index if not exists subscription_requests_one_pending_idx
  on public.subscription_requests (shop_id)
  where status = 'pending';

alter table public.subscription_requests enable row level security;

drop policy if exists "Owners can view own shop requests" on public.subscription_requests;
create policy "Owners can view own shop requests"
  on public.subscription_requests for select to authenticated
  using (public.owns_shop(shop_id));

drop policy if exists "Owners can request a plan" on public.subscription_requests;
create policy "Owners can request a plan"
  on public.subscription_requests for insert to authenticated
  with check (public.owns_shop(shop_id) and status = 'pending');

drop policy if exists "Owners can cancel own pending request" on public.subscription_requests;
create policy "Owners can cancel own pending request"
  on public.subscription_requests for delete to authenticated
  using (public.owns_shop(shop_id) and status = 'pending');

grant select, insert, delete on public.subscription_requests to authenticated;
revoke update on public.subscription_requests from authenticated;
revoke all on public.subscription_requests from anon;

create or replace function public.request_subscription_plan(p_plan text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_request_id uuid;
begin
  v_shop_id := public.current_shop_id();
  if v_shop_id is null then
    raise exception 'No shop is linked to this account';
  end if;

  if p_plan not in ('six_months', 'yearly') then
    raise exception 'Unknown plan: %', p_plan;
  end if;

  -- The plan is already running, nothing to request.
  if exists (
    select 1 from public.subscriptions
     where shop_id = v_shop_id
       and plan = p_plan
       and status in ('trialing', 'active')
       and end_date > now()
  ) then
    raise exception 'This plan is already active';
  end if;

  insert into public.subscription_requests (shop_id, requested_plan)
  values (v_shop_id, p_plan)
  returning id into v_request_id;

  return v_request_id;
exception
  when unique_violation then
    raise exception 'You already have a pending plan request';
end;
$$;

grant execute on function public.request_subscription_plan(text) to authenticated;

-- Activating a request is a staff operation: it closes the request and starts a
-- fresh paid subscription in one transaction. It is intentionally not granted
-- to authenticated users; run it with the service role after payment.
create or replace function public.activate_subscription_request(
  p_request_id uuid,
  p_payment_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.subscription_requests;
  v_subscription_id uuid;
  v_days integer;
begin
  select * into v_request
    from public.subscription_requests
   where id = p_request_id and status = 'pending'
   for update;

  if not found then
    raise exception 'Pending request not found';
  end if;

  update public.subscriptions
     set status = 'expired'
   where shop_id = v_request.shop_id
     and status in ('trialing', 'active');

  v_days := case v_request.requested_plan when 'six_months' then 183 else 365 end;

  insert into public.subscriptions
    (shop_id, plan, status, start_date, end_date, trial_used,
     payment_provider, payment_reference)
  values
    (v_request.shop_id, v_request.requested_plan, 'active', now(),
     now() + make_interval(days => v_days), true, 'manual', p_payment_reference)
  returning id into v_subscription_id;

  update public.subscription_requests
     set status = 'approved', resolved_at = now()
   where id = p_request_id;

  return v_subscription_id;
end;
$$;

revoke all on function public.activate_subscription_request(uuid, text) from public;
