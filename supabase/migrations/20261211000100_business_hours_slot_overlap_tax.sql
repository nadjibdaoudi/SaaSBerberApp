-- =============================================================================
-- Configurable booking hours, overlap-safe appointments and editable VAT.
--
-- * shops.business_hours  -> per-weekday opening hours used by the public API
-- * shops.slot_interval   -> spacing of the generated booking slots (minutes)
-- * shops.tax_rate        -> VAT percentage used by create_sale
-- =============================================================================

-- Monday-first keys are not used; 0 = Sunday ... 6 = Saturday, matching JS.
alter table public.shops
  add column if not exists business_hours jsonb not null default '{
    "0": {"open": "09:00", "close": "19:00", "closed": false},
    "1": {"open": "09:00", "close": "19:00", "closed": false},
    "2": {"open": "09:00", "close": "19:00", "closed": false},
    "3": {"open": "09:00", "close": "19:00", "closed": false},
    "4": {"open": "09:00", "close": "19:00", "closed": false},
    "5": {"open": "09:00", "close": "19:00", "closed": false},
    "6": {"open": "09:00", "close": "19:00", "closed": false}
  }'::jsonb;

alter table public.shops
  add column if not exists slot_interval integer not null default 30;

alter table public.shops
  add column if not exists tax_rate numeric(5, 2) not null default 19;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'shops_slot_interval_check' and conrelid = 'public.shops'::regclass
  ) then
    alter table public.shops
      add constraint shops_slot_interval_check check (slot_interval between 5 and 240);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'shops_tax_rate_check' and conrelid = 'public.shops'::regclass
  ) then
    alter table public.shops
      add constraint shops_tax_rate_check check (tax_rate >= 0 and tax_rate <= 100);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reject overlapping appointments for the same barber instead of relying on
-- the public API alone. Dashboard, website and manual inserts all go through
-- this trigger.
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
       and coalesce(a.employee_id, '00000000-0000-0000-0000-000000000000'::uuid)
           = coalesce(new.employee_id, '00000000-0000-0000-0000-000000000000'::uuid)
       and a.time::time < (new.time::time + make_interval(mins => new.duration))
       and (a.time::time + make_interval(mins => a.duration)) > new.time::time
  ) then
    raise exception 'This appointment overlaps another booking for the same barber'
      using errcode = '23P01';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_appointment_overlap on public.appointments;
create trigger prevent_appointment_overlap
  before insert or update of date, time, duration, employee_id, status
  on public.appointments
  for each row execute function public.prevent_appointment_overlap();

-- ---------------------------------------------------------------------------
-- create_sale: read the shop VAT rate instead of hardcoding 19%.
-- Same signature as the dashboard/payment-status version.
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
  v_has_service boolean := false;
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
      v_has_service := true;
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
    update public.clients set total_spent = total_spent + v_total,
      appointments_count = appointments_count + case when v_has_service then 1 else 0 end,
      last_visit = current_date
    where id = p_client_id and shop_id = v_shop_id;
  end if;

  return v_sale_id;
end;
$$;

grant execute on function public.create_sale(uuid, text, jsonb, text) to authenticated;
