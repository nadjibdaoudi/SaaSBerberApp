# Supabase schema

All database changes live in [`/supabase/migrations`](../../supabase/migrations) and are applied in filename order.

The old `profiles.sql`, `shops.sql` and `subscriptions.sql` files were removed because they mixed table creation with policies and contained bugs (slug generation used uppercase letters as separators, the subscription index blocked plan upgrades, and `IMMUTABLE` was used for a function reading `now()`).

## Applying migrations

With the Supabase CLI:

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push
```

Or apply each file through the Supabase MCP `apply_migration` tool / SQL editor, then run the integration checks.

## Conventions

- Table columns use `snake_case`; the client services in this folder map them to `camelCase` app models.
- Every tenant table has `shop_id`, defaults to `public.current_shop_id()`, and is protected by RLS through `public.owns_shop(shop_id)`.
- Realtime channels are unique per table/shop/subscription; never reuse `custom-all-channel`.
- Reads and writes are explicitly filtered by `shop_id` in addition to RLS.
- Keep aggregate updates atomic in Postgres functions (for example `create_sale`, which prices items, decrements stock and updates client totals in one transaction).
