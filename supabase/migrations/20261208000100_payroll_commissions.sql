-- 0012_payroll_commissions
alter table public.employees
  add column if not exists base_salary numeric(12,2) not null default 0,
  add column if not exists commission_rate_services numeric(5,2) not null default 0,
  add column if not exists commission_rate_products numeric(5,2) not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'employees_base_salary_check' and conrelid = 'public.employees'::regclass) then
    alter table public.employees add constraint employees_base_salary_check check (base_salary >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'employees_commission_rate_services_check' and conrelid = 'public.employees'::regclass) then
    alter table public.employees add constraint employees_commission_rate_services_check check (commission_rate_services >= 0 and commission_rate_services <= 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'employees_commission_rate_products_check' and conrelid = 'public.employees'::regclass) then
    alter table public.employees add constraint employees_commission_rate_products_check check (commission_rate_products >= 0 and commission_rate_products <= 100);
  end if;
end;
$$;

alter table public.sale_items
  add column if not exists employee_id uuid,
  add column if not exists commission_amount numeric(12,2) not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sale_items_employee_shop_fkey' and conrelid = 'public.sale_items'::regclass) then
    alter table public.sale_items add constraint sale_items_employee_shop_fkey
      foreign key (employee_id, shop_id) references public.employees (id, shop_id) on delete set null (employee_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'sale_items_commission_amount_check' and conrelid = 'public.sale_items'::regclass) then
    alter table public.sale_items add constraint sale_items_commission_amount_check check (commission_amount >= 0);
  end if;
end;
$$;

create index if not exists sale_items_employee_id_idx on public.sale_items (employee_id);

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
  v_employee_id uuid;
  v_name text;
  v_price numeric(12, 2);
  v_line_total numeric(12, 2);
  v_commission numeric(12, 2);
  v_rate numeric(5, 2);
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
    v_employee_id := nullif(v_item ->> 'employee_id', '')::uuid;
    v_commission := 0;
    v_rate := 0;

    if v_quantity <= 0 then
      raise exception 'Each item quantity must be greater than zero';
    end if;

    if v_employee_id is not null and not exists (
      select 1 from public.employees e where e.id = v_employee_id and e.shop_id = v_shop_id
    ) then
      raise exception 'Employee not found in this shop';
    end if;

    if v_type = 'service' then
      select s.name, s.price into v_name, v_price
        from public.services s
       where s.id = v_item_id and s.shop_id = v_shop_id and s.active;
      if not found then
        raise exception 'Service not found or inactive';
      end if;
      v_has_service := true;
      v_line_total := round(v_price * v_quantity, 2);
      if v_employee_id is not null then
        select coalesce(e.commission_rate_services, 0) into v_rate
          from public.employees e where e.id = v_employee_id and e.shop_id = v_shop_id;
        v_commission := round(v_line_total * v_rate / 100, 2);
      end if;
      insert into public.sale_items
        (sale_id, shop_id, service_id, employee_id, name, unit_price, quantity, line_total, commission_amount)
      values
        (v_sale_id, v_shop_id, v_item_id, v_employee_id, v_name, v_price, v_quantity, v_line_total, v_commission);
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
       where id = v_item_id and shop_id = v_shop_id and stock >= v_quantity;
      if not found then
        raise exception 'Not enough stock for %', v_name;
      end if;
      v_line_total := round(v_price * v_quantity, 2);
      if v_employee_id is not null then
        select coalesce(e.commission_rate_products, 0) into v_rate
          from public.employees e where e.id = v_employee_id and e.shop_id = v_shop_id;
        v_commission := round(v_line_total * v_rate / 100, 2);
      end if;
      insert into public.sale_items
        (sale_id, shop_id, product_id, employee_id, name, unit_price, quantity, line_total, commission_amount)
      values
        (v_sale_id, v_shop_id, v_item_id, v_employee_id, v_name, v_price, v_quantity, v_line_total, v_commission);
    else
      raise exception 'Unknown item type: %', v_type;
    end if;

    v_subtotal := v_subtotal + v_line_total;
  end loop;

  v_tax := round(v_subtotal * 0.19, 2);
  v_total := v_subtotal + v_tax;

  update public.sales
     set subtotal = v_subtotal, tax = v_tax, total = v_total
   where id = v_sale_id;

  if p_client_id is not null then
    update public.clients
       set total_spent = total_spent + v_total,
           appointments_count = appointments_count + case when v_has_service then 1 else 0 end,
           last_visit = current_date
     where id = p_client_id and shop_id = v_shop_id;
  end if;

  return v_sale_id;
end;
$$;
grant execute on function public.create_sale(uuid, text, jsonb) to authenticated;
