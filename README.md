# SaaS Berber App

Barbershop management app (React 18 + Vite 6 + Tailwind 4 + Supabase).

The original Figma source is at https://www.figma.com/design/wTlbQ6zOtgRVgmjHNFFazp/SaaS-Berber-App.

## Requirements

- Node.js 20+
- A Supabase project (see `supabase/README.md`)
- npm

## Setup

```bash
npm ci
cp .env.example .env.local
```

Fill in `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Use the **publishable/anon** key only. Never put the `service_role`/secret key in a `VITE_*` variable.

Apply the database migrations in `supabase/migrations` (see `supabase/README.md`), then:

```bash
npm run dev
```

Open http://127.0.0.1:3000.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Vite dev server on `127.0.0.1:3000` |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |

## Authentication

Email/password sign-up and sign-in work out of the box. Google, Apple and Microsoft buttons are present but require the providers to be configured in Supabase → Authentication → Providers with their client IDs and secrets.

New email accounts must confirm their address before signing in unless email confirmation is disabled in the Supabase Auth settings.

## Multi-tenancy

Every business table is scoped by `shop_id`. RLS only exposes rows belonging to the signed-in owner's shop, and writes use composite foreign keys so cross-shop references are rejected by Postgres. See `src/services/supabase/README.md` for client-side conventions.

## Point of Sale

Checkout is handled by the `create_sale` Postgres function. Prices come from the catalog, product stock is decremented with an oversell guard, VAT is calculated server-side and client statistics are updated in the same transaction. Sales, dashboard charts and reports read from the `sales` / `sale_items` tables, so there is no mock financial data in the UI.

## Subscriptions

New shops get a 7-day trial automatically. Owners cannot edit their own subscription rows: the billing screen sends a plan request, and staff activate it with `activate_subscription_request` after the payment is confirmed.
