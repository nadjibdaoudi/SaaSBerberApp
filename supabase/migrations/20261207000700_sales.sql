-- =============================================================================
-- 0007_sales.sql
-- Point-of-sale persistence: sales, sale line items and one atomic checkout
-- function that prices from the database, decrements stock and updates client
-- statistics in a single transaction.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Sales
-- ---------------------------------------------------------------------------
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  client_id uuid,
  payment_method text not null default 'cash' check (payment_method in ('cash', 'card')),
  subtotal numeric(12, 2) not null default 0 check (subtotal >= 0),
  tax numeric(12, 2) not null default 0 check (tax >= 0),
  total numeric(12, 2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sales_id_shop_key unique (id, shop_id),
  constraint sales_client_shop_fkey
    foreign key (client_id, shop_id) references public.clients (id, shop_id) on delete set null (client_id)
);

create index if not exists sales_shop_id_idx on public.sales (shop_id);
create index if not exists sales_created_at_idx on public.sales (shop_id, created_at desc);
create index if not exists sales_client_id_idx on public.sales (client_id);

alter table public.sales enable row level security;
drop policy if exists "Shop owners can manage sales" on public.sales;
create policy "Shop owners can manage sales"
  on public.sales for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_sales_updated_at on public.sales;
create trigger set_sales_updated_at
  before update on public.sales
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Sale items. Name and price are snapshots so later catalog edits do not
-- rewrite historical receipts.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_id_shop_key' and conrelid = 'public.products'::regclass
  ) then
    alter table public.products add constraint products_id_shop_key unique (id, shop_id);
  end if;
end;
$$;

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null,
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  service_id uuid,
  product_id uuid,
  name text not null,
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total numeric(12, 2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  constraint sale_items_sale_shop_fkey
    foreign key (sale_id, shop_id) references public.sales (id, shop_id) on delete cascade,
  constraint sale_items_service_shop_fkey
    foreign key (service_id, shop_id) references public.services (id, shop_id) on delete set null (service_id),
  constraint sale_items_product_shop_fkey
    foreign key (product_id, shop_id) references public.products (id, shop_id) on delete set null (product_id)
);

create index if not exists sale_items_sale_id_idx on public.sale_items (sale_id);
create index if not exists sale_items_shop_id_idx on public.sale_items (shop_id);
create index if not exists sale_items_service_id_idx on public.sale_items (service_id);
create index if not exists sale_items_product_id_idx on public.sale_items (product_id);

alter table public.sale_items enable row level security;
drop policy if exists "Shop owners can manage sale items" on public.sale_items;
create policy "Shop owners can manage sale items"
  on public.sale_items for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

-- ---------------------------------------------------------------------------
-- Atomic checkout.
--
-- p_items is a JSON array of { "type": "service" | "product",
--                              "id": "<uuid>", "quantity": <int> }.
-- Prices, names, discounts and stock are read from the database; the client
-- cannot choose its own totals. Product stock is decremented with a
-- stock >= quantity guard so concurrent sales cannot oversell.
-- ---------------------------------------------------------------------------
create or replace function public.create_sale(
  p_client_id uuid,
  p_payment_method text,
  p_items jsonb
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
  v_name text;
  v_price numeric(12, 2);
  v_line_total numeric(12, 2);
  v_subtotal numeric(12, 2) := 0;
  v_tax numeric(12, 2);
  v_total numeric(12, 2);
  v_has_service boolean := false;
begin
  v_shop_id := public.current_shop_id();
  if v_shop_id is null then
    raise exception 'No shop is linked to this account';
  end if;

  if p_payment_method not in ('cash', 'card') then
    raise exception 'Unsupported payment method: %', p_payment_method;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'The cart is empty';
  end if;

  if p_client_id is not null and not exists (
    select 1 from public.clients where id = p_client_id and shop_id = v_shop_id
  ) then
    raise exception 'Client not found in this shop';
  end if;

  insert into public.sales (shop_id, client_id, payment_method)
  values (v_shop_id, p_client_id, p_payment_method)
  returning id into v_sale_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_type := v_item ->> 'type';
    v_item_id := (v_item ->> 'id')::uuid;
    v_quantity := coalesce((v_item ->> 'quantity')::integer, 0);

    if v_quantity <= 0 then
      raise exception 'Each item quantity must be greater than zero';
    end if;

    if v_type = 'service' then
      select s.name, s.price
        into v_name, v_price
        from public.services s
       where s.id = v_item_id and s.shop_id = v_shop_id and s.active;

      if not found then
        raise exception 'Service not found or inactive';
      end if;

      v_has_service := true;

      insert into public.sale_items
        (sale_id, shop_id, service_id, name, unit_price, quantity, line_total)
      values
        (v_sale_id, v_shop_id, v_item_id, v_name, v_price, v_quantity,
         round(v_price * v_quantity, 2));
    elsif v_type = 'product' then
      select p.name, round(p.price * (1 - coalesce(p.discount, 0) / 100), 2)
        into v_name, v_price
        from public.products p
       where p.id = v_item_id and p.shop_id = v_shop_id;

      if not found then
        raise exception 'Product not found';
      end if;

      update public.products
         set stock = stock - v_quantity,
             status = case
               when stock - v_quantity = 0 then 'out-of-stock'
               when stock - v_quantity < 10 then 'low-stock'
               else 'in-stock'
             end
       where id = v_item_id
         and shop_id = v_shop_id
         and stock >= v_quantity;

      if not found then
        raise exception 'Not enough stock for %', v_name;
      end if;

      insert into public.sale_items
        (sale_id, shop_id, product_id, name, unit_price, quantity, line_total)
      values
        (v_sale_id, v_shop_id, v_item_id, v_name, v_price, v_quantity,
         round(v_price * v_quantity, 2));
    else
      raise exception 'Unknown item type: %', v_type;
    end if;

    v_line_total := round(v_price * v_quantity, 2);
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  -- Algerian standard VAT.
  v_tax := round(v_subtotal * 0.19, 2);
  v_total := v_subtotal + v_tax;

  update public.sales
     set subtotal = v_subtotal,
         tax = v_tax,
         total = v_total
   where id = v_sale_id;

  if p_client_id is not null then
    update public.clients
       set total_spent = total_spent + v_total,
           appointments_count = appointments_count + case when v_has_service then 1 else 0 end,
           last_visit = current_date
     where id = p_client_id
       and shop_id = v_shop_id;
  end if;

  return v_sale_id;
end;
$$;

grant select, insert, update, delete on public.sales, public.sale_items to authenticated;
grant execute on function public.create_sale(uuid, text, jsonb) to authenticated;
revoke all on public.sales, public.sale_items from anon;

-- ---------------------------------------------------------------------------
-- Realtime for dashboards.
-- ---------------------------------------------------------------------------
alter table public.sales replica identity full;
alter table public.sale_items replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sales'
  ) then
    alter publication supabase_realtime add table public.sales;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sale_items'
  ) then
    alter publication supabase_realtime add table public.sale_items;
  end if;
end;
$$;
