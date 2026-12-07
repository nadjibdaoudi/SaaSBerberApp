-- =============================================================================
-- 0004_subscriptions.sql
-- Shop subscriptions with a 7-day trial created automatically per shop.
-- =============================================================================

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  plan text not null check (plan in ('trial', 'six_months', 'yearly')),
  status text not null check (status in ('trialing', 'active', 'expired', 'cancelled')),
  start_date timestamptz not null default now(),
  end_date timestamptz not null,
  trial_used boolean not null default false,
  payment_provider text,
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_end_after_start check (end_date > start_date)
);

create index if not exists subscriptions_shop_id_idx on public.subscriptions (shop_id);

-- At most one live subscription per shop. Expire the previous row before
-- inserting a new one (payment webhooks should do this in a transaction).
create unique index if not exists subscriptions_single_active_idx
  on public.subscriptions (shop_id)
  where status in ('trialing', 'active');

alter table public.subscriptions enable row level security;

drop policy if exists "Owners can view own shop subscriptions" on public.subscriptions;
create policy "Owners can view own shop subscriptions"
  on public.subscriptions for select to authenticated
  using (public.owns_shop(shop_id));

drop policy if exists "Owners can insert own shop subscriptions" on public.subscriptions;
create policy "Owners can insert own shop subscriptions"
  on public.subscriptions for insert to authenticated
  with check (public.owns_shop(shop_id));

drop policy if exists "Owners can update own shop subscriptions" on public.subscriptions;
create policy "Owners can update own shop subscriptions"
  on public.subscriptions for update to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_subscriptions_updated_at on public.subscriptions;
create trigger set_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- Effective status: a live row whose end_date has passed is expired.
create or replace function public.get_effective_subscription_status(sub public.subscriptions)
returns text
language sql
stable
set search_path = public
as $$
  select case
    when sub.status in ('trialing', 'active') and sub.end_date <= now() then 'expired'
    else sub.status
  end;
$$;

-- Every new shop receives one 7-day trial.
create or replace function public.handle_new_shop_trial()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.subscriptions (shop_id, plan, status, start_date, end_date, trial_used)
  values (new.id, 'trial', 'trialing', now(), now() + interval '7 days', true)
  on conflict do nothing;

  return new;
exception
  when others then
    raise warning 'handle_new_shop_trial trigger error: %', sqlerrm;
    return new;
end;
$$;

drop trigger if exists on_shop_created_trial on public.shops;
create trigger on_shop_created_trial
  after insert on public.shops
  for each row execute function public.handle_new_shop_trial();

grant select, insert, update on public.subscriptions to authenticated;
revoke all on public.subscriptions from anon;
