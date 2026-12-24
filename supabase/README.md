# Supabase migrations

Apply in this order:

| File | Purpose |
| --- | --- |
| `20261207000100_profiles.sql` | Profiles, RLS, `updated_at` helper, auto-create profile on signup |
| `20261207000200_shops.sql` | Shops, tenant helpers, slug generation, shop RLS |
| `20261207000300_core_entities.sql` | Clients, employees, services, appointments, products, expenses, offers + RLS |
| `20261207000400_subscriptions.sql` | Subscriptions, one live plan per shop, 7-day trial trigger |
| `20261207000500_realtime.sql` | Adds tables to `supabase_realtime` and sets `REPLICA IDENTITY FULL` |
| `20261207000600_fix_shop_slug.sql` | Fixes slug generation casing (`Smoke Test` → `smoke-test`) |
| `20261207000700_sales.sql` | Sales, sale items and the atomic `create_sale` checkout |
| `20261207000800_appointment_counters.sql` | Syncs client/employee appointment counters and verifies `create_sale` |
| `20261207000900_sales_write_lockdown.sql` | Makes sales read-only for owners; checkout only through `create_sale` |
| `20261207001000_subscription_requests.sql` | Owner-plan requests, locked subscriptions and staff activation RPC |
| `20261211000100_business_hours_slot_overlap_tax.sql` | Configurable shop hours/slots/VAT, overlap-safe appointments |
| `20261212000100_default_slot_interval_15.sql` | Quarter-hour booking grid (15-minute default spacing) |
| `20261207001100_employee_rating_default.sql` | New employees start with a 0 rating |
| `20261208000100_payroll_commissions.sql` | Payroll base salary and commission fields |
| `20261209000100_dashboard_sales_status_goal.sql` | Sale payment status and dashboard revenue goal |
| `20261209000200_lock_subscription_activation.sql` | Locks subscription activation behind staff/service role |
| `20261214000100_public_booking_hardening.sql` | Hardens public booking and cancellation tokens |
| `20261215000100_multitenant_onboarding.sql` | Multi-tenant onboarding fields and RPCs |
| `20261224000100_shop_logo_storage.sql` | Public-read `shop-logos` bucket with owner-scoped upload/list/delete policies (2 MB; PNG/JPEG/WebP) |

## Safety

- These migrations create a fresh schema; do not apply them to the existing production project without a backup and a migration plan.
- Apply to the new development project first and run the tenant isolation checks (two users, separate shops).
- RLS is enabled on every table. Anonymous access is revoked. The `authenticated` role only sees rows whose `shop_id` belongs to `auth.uid()`.
- `shop_id` has a `DEFAULT public.current_shop_id()` so clients cannot forget it; explicit values are still checked by RLS and composite foreign keys.

## Local CLI

```bash
npx supabase link --project-ref <new-project-ref>
npx supabase db push
```

The hosted project can also be updated with the Supabase MCP `apply_migration` tool, which records versions in `supabase_migrations.schema_migrations`.
