-- =============================================================================
-- 0005_realtime.sql
-- Enable Realtime changes for tenant-scoped tables.
-- =============================================================================

do $$
declare
  table_name text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  foreach table_name in array array[
    'profiles', 'shops', 'subscriptions', 'clients', 'employees', 'services',
    'appointments', 'products', 'expenses', 'offers'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;

    -- Needed so DELETE events can be filtered by shop_id and carry the old row.
    execute format('alter table public.%I replica identity full', table_name);
  end loop;
end;
$$;
