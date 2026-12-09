-- Harden subscription activation.
-- Supabase grants EXECUTE on new functions to anon/authenticated by default, so the
-- earlier `revoke ... from public` was not enough: any signed-in owner could call
-- activate_subscription_request with their own pending request id and get a paid
-- plan without payment. Only the service role (admin) may approve requests.
revoke all on function public.activate_subscription_request(uuid, text) from public;
revoke all on function public.activate_subscription_request(uuid, text) from anon;
revoke all on function public.activate_subscription_request(uuid, text) from authenticated;
grant execute on function public.activate_subscription_request(uuid, text) to service_role;

-- Prevent double-booking the same chair/slot under concurrent website bookings.
create unique index if not exists appointments_unique_slot_idx
  on public.appointments (shop_id, employee_id, date, time)
  where status <> 'cancelled' and employee_id is not null;
