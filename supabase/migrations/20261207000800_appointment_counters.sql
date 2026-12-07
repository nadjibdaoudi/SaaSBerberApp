-- =============================================================================
-- 0008_appointment_counters.sql
-- Keep client/employee appointment counters in sync with real appointments
-- instead of pretending a product sale was an appointment.
-- =============================================================================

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

  if new.status = 'completed'
     and old.status is distinct from 'completed'
     and new.date <= current_date then
    update public.clients
       set last_visit = greatest(coalesce(last_visit, new.date), new.date)
     where id = new.client_id and shop_id = new.shop_id;
  end if;

  return new;
end;
$$;

drop trigger if exists sync_appointment_counters on public.appointments;
create trigger sync_appointment_counters
  after insert or update of status, client_id, employee_id, date or delete
  on public.appointments
  for each row execute function public.sync_appointment_counters();

-- Repair counters for data that was created before this trigger existed.
update public.clients c
   set appointments_count = (
     select count(*) from public.appointments a
      where a.client_id = c.id and a.status <> 'cancelled'
   );

update public.employees e
   set appointments_count = (
     select count(*) from public.appointments a
      where a.employee_id = e.id and a.status <> 'cancelled'
   );

-- POS sales update money and last visit, never the appointment counter.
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
           last_visit = current_date
     where id = p_client_id
       and shop_id = v_shop_id;
  end if;

  return v_sale_id;
end;
$$;

grant execute on function public.sync_appointment_counters() to authenticated;
grant execute on function public.create_sale(uuid, text, jsonb) to authenticated;
