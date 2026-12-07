-- =============================================================================
-- 0003_core_entities.sql
-- Clients, employees, services, appointments, products, expenses and offers.
-- Every row is scoped to a shop and protected by RLS.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  name text not null,
  email text not null default '',
  phone text not null default '',
  address text,
  status text not null default 'active' check (status in ('active', 'inactive', 'vip')),
  total_spent numeric(12, 2) not null default 0 check (total_spent >= 0),
  appointments_count integer not null default 0 check (appointments_count >= 0),
  last_visit date,
  join_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_id_shop_key unique (id, shop_id)
);

create index if not exists clients_shop_id_idx on public.clients (shop_id);

alter table public.clients enable row level security;
drop policy if exists "Shop owners can manage clients" on public.clients;
create policy "Shop owners can manage clients"
  on public.clients for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_clients_updated_at on public.clients;
create trigger set_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Employees
-- ---------------------------------------------------------------------------
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  name text not null,
  email text not null default '',
  phone text not null default '',
  role text not null default 'stylist' check (role in ('admin', 'manager', 'stylist', 'technician', 'receptionist')),
  status text not null default 'active' check (status in ('active', 'on-leave', 'inactive')),
  service_ids uuid[] not null default '{}'::uuid[],
  specialties text[] not null default '{}'::text[],
  hire_date date not null default current_date,
  appointments_count integer not null default 0 check (appointments_count >= 0),
  rating numeric(2, 1) not null default 5.0 check (rating >= 0 and rating <= 5),
  schedule jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employees_id_shop_key unique (id, shop_id)
);

create index if not exists employees_shop_id_idx on public.employees (shop_id);

alter table public.employees enable row level security;
drop policy if exists "Shop owners can manage employees" on public.employees;
create policy "Shop owners can manage employees"
  on public.employees for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_employees_updated_at on public.employees;
create trigger set_employees_updated_at
  before update on public.employees
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Services
-- ---------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  name text not null,
  description text not null default '',
  price numeric(12, 2) not null default 0 check (price >= 0),
  duration integer not null default 30 check (duration > 0),
  category text not null default '',
  employee_ids uuid[] not null default '{}'::uuid[],
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint services_id_shop_key unique (id, shop_id)
);

create index if not exists services_shop_id_idx on public.services (shop_id);

alter table public.services enable row level security;
drop policy if exists "Shop owners can manage services" on public.services;
create policy "Shop owners can manage services"
  on public.services for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_services_updated_at on public.services;
create trigger set_services_updated_at
  before update on public.services
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Appointments
-- Composite foreign keys keep every reference inside the same shop.
-- ---------------------------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  client_id uuid not null,
  service_id uuid,
  employee_id uuid,
  date date not null default current_date,
  time text not null default '09:00' check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duration integer not null default 60 check (duration > 0),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'completed', 'cancelled')),
  price numeric(12, 2) not null default 0 check (price >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_client_shop_fkey
    foreign key (client_id, shop_id) references public.clients (id, shop_id) on delete cascade,
  constraint appointments_service_shop_fkey
    foreign key (service_id, shop_id) references public.services (id, shop_id) on delete set null (service_id),
  constraint appointments_employee_shop_fkey
    foreign key (employee_id, shop_id) references public.employees (id, shop_id) on delete set null (employee_id)
);

create index if not exists appointments_shop_id_idx on public.appointments (shop_id);
create index if not exists appointments_client_id_idx on public.appointments (client_id);
create index if not exists appointments_date_idx on public.appointments (shop_id, date);

alter table public.appointments enable row level security;
drop policy if exists "Shop owners can manage appointments" on public.appointments;
create policy "Shop owners can manage appointments"
  on public.appointments for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_appointments_updated_at on public.appointments;
create trigger set_appointments_updated_at
  before update on public.appointments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  name text not null,
  category text not null default '',
  price numeric(12, 2) not null default 0 check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  sku text not null default '',
  status text not null default 'in-stock' check (status in ('in-stock', 'low-stock', 'out-of-stock')),
  discount numeric(5, 2) check (discount is null or (discount >= 0 and discount <= 100)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_id_shop_key unique (id, shop_id)
);

create index if not exists products_shop_id_idx on public.products (shop_id);
create unique index if not exists products_shop_sku_key
  on public.products (shop_id, lower(sku)) where btrim(sku) <> '';

alter table public.products enable row level security;
drop policy if exists "Shop owners can manage products" on public.products;
create policy "Shop owners can manage products"
  on public.products for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_products_updated_at on public.products;
create trigger set_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  title text not null,
  category text not null default 'Other',
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  date date not null default current_date,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_shop_id_idx on public.expenses (shop_id);
create index if not exists expenses_date_idx on public.expenses (shop_id, date);

alter table public.expenses enable row level security;
drop policy if exists "Shop owners can manage expenses" on public.expenses;
create policy "Shop owners can manage expenses"
  on public.expenses for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_expenses_updated_at on public.expenses;
create trigger set_expenses_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  name text not null,
  description text not null default '',
  type text not null default 'discount' check (type in ('discount', 'package', 'loyalty')),
  value numeric(12, 2) not null default 0 check (value >= 0),
  value_type text not null default 'percentage' check (value_type in ('percentage', 'fixed')),
  start_date date not null default current_date,
  end_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists offers_shop_id_idx on public.offers (shop_id);

alter table public.offers enable row level security;
drop policy if exists "Shop owners can manage offers" on public.offers;
create policy "Shop owners can manage offers"
  on public.offers for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_offers_updated_at on public.offers;
create trigger set_offers_updated_at
  before update on public.offers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Atomic client stats update used by the POS.
-- ---------------------------------------------------------------------------
create or replace function public.increment_client_stats(p_client_id uuid, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.clients
     set total_spent = total_spent + greatest(coalesce(p_amount, 0), 0),
         appointments_count = appointments_count + 1,
         last_visit = current_date
   where id = p_client_id
     and public.owns_shop(shop_id);

  if not found then
    raise exception 'Client not found or access denied';
  end if;
end;
$$;

grant select, insert, update, delete on public.clients, public.employees, public.services,
  public.appointments, public.products, public.expenses, public.offers to authenticated;
grant execute on function public.increment_client_stats(uuid, numeric) to authenticated;
revoke all on public.clients, public.employees, public.services, public.appointments,
  public.products, public.expenses, public.offers from anon;
