-- =============================================================================
-- 0002_shops.sql
-- Multi-tenant shops, tenant helpers and case-insensitive unique slugs.
-- =============================================================================

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null,
  slug text not null,
  phone text,
  email text,
  address text,
  city text,
  country text default 'Algeria',
  logo_url text,
  business_type text default 'Barber Shop',
  currency text not null default 'DZD',
  timezone text not null default 'Africa/Algiers',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists shops_slug_lower_key on public.shops (lower(slug));
-- One shop per owner for now; keeps getCurrentShop().maybeSingle() deterministic.
create unique index if not exists shops_owner_unique_idx on public.shops (owner_id);

alter table public.shops enable row level security;

drop policy if exists "Owners can view own shop" on public.shops;
create policy "Owners can view own shop"
  on public.shops for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owners can insert own shop" on public.shops;
create policy "Owners can insert own shop"
  on public.shops for insert to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "Owners can update own shop" on public.shops;
create policy "Owners can update own shop"
  on public.shops for update to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Owners can delete own shop" on public.shops;
create policy "Owners can delete own shop"
  on public.shops for delete to authenticated
  using (auth.uid() = owner_id);

drop trigger if exists set_shops_updated_at on public.shops;
create trigger set_shops_updated_at
  before update on public.shops
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Tenant helpers (security definer so RLS does not hide the owner's own shop
-- from policies/defaults that run before the policy itself is evaluated).
-- -----------------------------------------------------------------------------

create or replace function public.owns_shop(p_shop_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.shops
    where id = p_shop_id and owner_id = auth.uid()
  );
$$;

create or replace function public.current_shop_id()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select id from public.shops
  where owner_id = auth.uid()
  order by created_at
  limit 1;
$$;

create or replace function public.is_shop_slug_available(p_slug text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select not exists (
    select 1 from public.shops where lower(slug) = lower(btrim(p_slug))
  );
$$;

create or replace function public.generate_unique_shop_slug(p_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  base_slug text;
  candidate text;
  counter int := 1;
begin
  base_slug := lower(regexp_replace(coalesce(p_name, ''), '[^a-z0-9]+', '-', 'g'));
  base_slug := trim(both '-' from base_slug);
  if base_slug = '' then
    base_slug := 'barber-shop';
  end if;

  candidate := base_slug;
  while exists (select 1 from public.shops where lower(slug) = candidate) loop
    counter := counter + 1;
    candidate := base_slug || '-' || counter;
  end loop;

  return candidate;
end;
$$;

-- Normalise the slug and generate one when the client omitted it.
create or replace function public.set_shop_slug()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.slug is null or btrim(new.slug) = '' then
    new.slug := public.generate_unique_shop_slug(new.name);
  else
    new.slug := trim(both '-' from lower(regexp_replace(btrim(new.slug), '[^a-z0-9]+', '-', 'g')));
    if new.slug = '' then
      new.slug := public.generate_unique_shop_slug(new.name);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists set_shop_slug on public.shops;
create trigger set_shop_slug
  before insert on public.shops
  for each row execute function public.set_shop_slug();

grant select, insert, update, delete on public.shops to authenticated;
grant execute on function public.owns_shop(uuid) to authenticated;
grant execute on function public.current_shop_id() to authenticated;
grant execute on function public.is_shop_slug_available(text) to authenticated;
grant execute on function public.generate_unique_shop_slug(text) to authenticated;
revoke all on public.shops from anon;
