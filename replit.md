# MaddOptions - Shopify App

## Overview
MaddOptions is a Shopify embedded app that provides custom "Option Sets" for Shopify products. Merchants can add complex product options (text fields, image selections, color swatches, file uploads, etc.) with price adjustments, conditional logic, and translations.

## Tech Stack
- **Framework**: React Router v7 (formerly Remix) with Vite
- **UI**: Shopify App Bridge React (embedded UI)
- **Backend**: Node.js / React Router SSR
- **Database**: PostgreSQL via Prisma ORM
- **Shopify Integration**: `@shopify/shopify-app-react-router`

## Project Structure
```
app/
  routes/          # File-based routes (app.jsx, app.option-sets.jsx, etc.)
  shopify.server.js # Shopify API + billing configuration
  auth.server.js   # requireAdmin helper + dev mode detection
  db.server.js     # Prisma client
  root.jsx         # Root layout
prisma/
  schema.prisma    # Database models
  migrations/      # SQL migrations
extensions/
  madd-options/    # Shopify Theme App Extension (Liquid block)
```

## Key Routes
| Route | File | Description |
|---|---|---|
| `/app` | `app._index.jsx` | Dashboard with stats + onboarding |
| `/app/option-sets` | `app.option-sets.jsx` | Full option set builder (2300+ lines) |
| `/app/assignments` | `app.assignments.jsx` | Assignments — create product/collection/store-wide assignments inline with live search |
| `/app/report` | `app.report.jsx` | Add-on sales revenue report (Shopify GraphQL) |
| `/app/templates` | `app.templates.jsx` | Pre-built option set templates |
| `/app/variant-options` | `app.variant-options.jsx` | Functional variant linking page — shows live variant links, lookup tool |
| `/api/product-search` | `api.product-search.jsx` | Shopify product/collection search — used by Assignments and Variant Options |
| `/api/variant-lookup` | `api.variant-lookup.jsx` | Returns all variants for a given Shopify product GID |
| `/app/import-export` | `app.import-export.jsx` | JSON backup/restore of option sets |
| `/app/settings` | `app.settings.jsx` | Theme accent color, corner radius |
| `/app/translations` | `app.translations.jsx` | Multi-language label management |
| `/app/pricing` | `app.pricing.jsx` | Shopify Billing API integration |
| `/app/privacy` | `app.privacy.jsx` | Privacy policy (required for App Store) |
| `/apps/maddoptions` | `apps.maddoptions.jsx` | App proxy (storefront data + upload tokens) |
| `/webhooks/app/uninstalled` | `webhooks.app.uninstalled.jsx` | Cleans up sessions |
| `/webhooks/customers/data_request` | `webhooks.customers.data_request.jsx` | GDPR |
| `/webhooks/customers/redact` | `webhooks.customers.redact.jsx` | GDPR |
| `/webhooks/shop/redact` | `webhooks.shop.redact.jsx` | GDPR — deletes all shop data |

## Billing
Billing is wired to Shopify's Billing API via `shopify.server.js`. Three tiers:
- **Free**: $0/month — 2 option sets, 5 product assignments, core fields, 3 templates
- **Pro Monthly**: $9.99/month (`BillingInterval.Every30Days`) — unlimited sets, all fields, conditional logic, price add-ons, 10 templates, import/export
- **Pro Annual**: $107.89/year (~$8.99/mo) — same as Pro Monthly
- **Unlimited Monthly**: $19.99/month — everything in Pro + translations, 20+ templates, revenue report, min/max qty, advanced features
- **Unlimited Annual**: $215.89/year (~$17.99/mo) — same as Unlimited Monthly

In dev mode (no Shopify session), billing is simulated via DB flags.
In production (real Shopify), `billing.check()` / `billing.request()` / `billing.cancel()` are used.
DB plan values: `"free"`, `"pro"`, `"unlimited"` stored in `AppSetting` key `pricing.plan.${shop}`.

## Running the App
The workflow command is: `npx prisma generate && npx react-router dev`
- Runs on port **5000**
- Server binds to `0.0.0.0` (required for Replit preview)
- `allowedHosts: true` in Vite config (required for Replit proxy)

## Environment Variables / Secrets Required
- `DATABASE_URL` — PostgreSQL connection string (auto-provisioned by Replit)
- `SHOPIFY_API_KEY` — From Shopify Partner dashboard → App → API credentials (Client ID)
- `SHOPIFY_API_SECRET` — From Shopify Partner dashboard → App → API credentials (Secret)
- `PORT` — Set to `5000`
- `SHOPIFY_APP_URL` — Set to `http://localhost:5000` for dev; production URL for deploy
- `SCOPES` — `read_products,read_orders,read_files,write_files,write_app_proxy`

## Important Notes
- This is a **Shopify embedded app** — it only works fully when installed from Shopify Admin via OAuth.
- Hydration warnings in console are expected for Shopify embedded apps and self-correct.
- `tsconfig-paths` warnings from `.local/skills/artifacts/` are safe to ignore.
- GDPR webhooks (`customers/data_request`, `customers/redact`, `shop/redact`) are registered in `shopify.app.toml` and handled by dedicated route files.

## Database
Tables: `Session`, `OptionSet`, `OptionField`, `OptionChoice`, `ProductOptionSet`, `AppSetting`, `TranslationLocale`, `TranslationEntry`.

## Polaris / "Built for Shopify" (BFS) Migration
All 21 app route pages have been migrated to use Shopify Polaris `Page` + `Layout` shell:
- `app.jsx`, `app._index.jsx`, `app.option-sets.jsx`, `app.assignments.jsx`, `app.pricing.jsx`
- `app.templates.jsx`, `app.settings.jsx`, `app.import-export.jsx`, `app.setup.jsx`, `app.migrate.jsx`
- `app.advanced-features.jsx`, `app.packing-slip.jsx`, `app.cart-edit.jsx`, `app.variant-options.jsx`
- `app.translations.jsx`, `app.report.jsx`, `app.size-charts.jsx`
- Polaris CSS loaded globally via `links()` in `root.jsx` using `@shopify/polaris/build/esm/styles.css?url`
- Inner builder/editor content retains inline styles for complex interactive layouts

Remaining BFS gaps:
- `read_all_orders` Protected Customer Data declaration in Partner Dashboard (admin action)
- Accessibility audit once in production

## App Store Readiness
- [x] GDPR webhooks implemented (all 3 required)
- [x] Shopify Billing API wired up (Monthly + Annual)
- [x] Privacy Policy page at `/app/privacy`
- [x] Onboarding welcome banner for new merchants
- [x] `app/uninstalled` webhook cleans sessions
- [x] Full Polaris UI migration complete (21/21 pages) — BFS-ready
- [ ] App Store listing assets (screenshots, icon, description — done in Partner Dashboard)
- [ ] Terms of Service URL (provide external URL in Partner Dashboard)
- [ ] Production deployment URL registered in Partner Dashboard
- [ ] `read_all_orders` Protected Customer Data declaration in Partner Dashboard

## Deployment
For production:
1. Deploy to a public HTTPS URL (Replit Deployments)
2. Update `SHOPIFY_APP_URL` env var
3. Register the URL + redirect URLs in Shopify Partner Dashboard
4. Run `shopify app deploy` to push `shopify.app.toml` config to Shopify
