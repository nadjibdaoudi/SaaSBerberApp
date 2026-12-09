-- 0013_dashboard_sales_status_goal
alter table public.sales add column if not exists payment_status text not null default 'paid';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sales_payment_status_check' and conrelid = 'public.sales'::regclass) then
    alter table public.sales add constraint sales_payment_status_check check (payment_status in ('paid','unpaid','partial'));
  end if;
end;
$$;

alter table public.shops add column if not exists monthly_revenue_goal numeric(12,2) not null default 0;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shops_monthly_revenue_goal_check' and conrelid = 'public.shops'::regclass) then
    alter table public.shops add constraint shops_monthly_revenue_goal_check check (monthly_revenue_goal >= 0);
  end if;
end;
$$;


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
  v_tax := round(v_subtotal * 0.19, 2);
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
