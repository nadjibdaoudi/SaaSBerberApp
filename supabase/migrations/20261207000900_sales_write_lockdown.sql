-- =============================================================================
-- 0009_sales_write_lockdown.sql
-- Sales are created only by public.create_sale (security definer). Owners can
-- read their receipts but cannot insert, edit or delete rows directly, so
-- totals and stock movements cannot be tampered with from the client.
-- =============================================================================

revoke insert, update, delete on public.sales from authenticated;
revoke insert, update, delete on public.sale_items from authenticated;

grant select on public.sales, public.sale_items to authenticated;

-- Keep the API surface explicit: the RPC needs to be executable, the raw
-- tables are read-only for signed-in users.
grant execute on function public.create_sale(uuid, text, jsonb) to authenticated;
