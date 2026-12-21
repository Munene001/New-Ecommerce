# PaziaTech: notes for Claude

PaziaTech is a multi-tenant e-commerce SaaS for businesses in Kenya. Each business (a **tenant**)
gets a **shop** with its own storefront at `<slug>.paziatech.co.ke` or its own domain, a dashboard
for products, orders, payments, POS, promotions and reports, and M-Pesa checkout. Platform site:
https://paziatech.co.ke. Demo shop: https://yobra.paziatech.co.ke.

Start with README.md, then this file.

## Status of this repo (2026-12-08)

- **This app is frozen to bug and security fixes.** On 2026-12-08 the user decided to rebuild
  PaziaTech as a new app on Postgres (with row-level security) and a new deploy pipeline, porting
  the logic from here (the order transaction, server-side pricing, the stock guards) rather than
  reinventing it. Don't start large refactors or new subsystems here. If a request looks like new
  architecture (migrations tooling, ORM, Docker deploys), ask whether it belongs in the rebuild.
- **Exceptions are isolated modules meant to port**, such as the NexG catalogue sync (below).
- **Promotions** are merged (see the feature log); `sql/2026-12-09_promotions_production.sql`
  has been applied to production.

## Stack

- Next.js 16 (App Router, `reactCompiler: true`), React 19, TypeScript, Tailwind CSS 4.
- **MySQL through `mysql2/promise`**: one pool in `lib/db.ts`, raw SQL everywhere. There is no ORM,
  no migrations folder and no schema file in the repo. Schema changes are made by hand on the server.
- **Supabase is for Auth only** (email/password, email OTP, Google OAuth) through `@supabase/ssr`.
  Every app row lives in MySQL. `users.supabase_uid` links a Supabase user to the MySQL `users` row.
- Email: Resend (`lib/email/`). `nodemailer` is installed but unused.
- Payments: M-Pesa STK push and KopoKopo through a **separate Spring Boot payment gateway**
  (another repo, run in Docker on the server), plus "direct M-Pesa" (the customer pays the shop's
  till or paybill by hand).
- Images: `sharp` on the server; `browser-image-compression` and `@squoosh-kit/*` in the browser.
- Charts: `recharts`. PDFs: `@react-pdf/renderer`, `jspdf-html2canvas-up` (html2canvas is
  overridden with `html2canvas-pro` in `pnpm-workspace.yaml`).
- Icons: `lucide-react`, `@iconify/react`. Carousel: `embla-carousel-react`.
- Package manager: **pnpm only** (`pnpm-lock.yaml`). Path alias `@/*` is the repo root.

## Architecture and routing

### Tenant routing: `proxy.ts`

Next 16's middleware is `proxy.ts` (the `proxy` export). For every non-asset request it:

1. Refreshes the Supabase session (`supabase.auth.getUser()`) and writes the cookies. In production
   they are set on `COOKIE_DOMAIN` (default `.paziatech.co.ke`), so one sign-in covers every
   subdomain. Redirects and rewrites copy the refreshed cookies (`createRedirect`, `createRewrite`).
2. Leaves `paziatech.co.ke` and `www.` alone (the platform site).
3. Loads every `shops.shop_slug` and `custom_domain` into an **in-memory cache for 5 minutes**
   (`getCachedShopData`). A new shop or a changed domain can take up to 5 minutes to resolve. On a
   database error it falls back to the last cache.
4. **Custom domain** → rewrites to `/<slug>/...`. A path that already starts with the slug gets a
   301 redirect to the clean path.
5. **Subdomain** (`<slug>.paziatech.co.ke`, or `<slug>.localhost` in dev; `www`, `staging`, `mail`,
   `admin` and `support` are excluded) → rewrites to `/<slug>/...`. If that shop has a custom
   domain, it gets a 301 redirect there. An unknown slug answers a plain 404 "Shop not found".

So `app/(shop)/[shopSlug]/...` is the storefront, reached through rewrites. Test storefronts locally
at `http://<slug>.localhost:3000` (`pnpm dev` listens on `0.0.0.0`).

### Route groups (`app/`)

| Group | Path | Who |
| --- | --- | --- |
| `(home)` | `/`, `/pricing`, `/contact`, `/terms`, `/privacy`, `/shopType`, `/auth/*`, `/errors/*` | Public platform site, sign-in and sign-up |
| `(shop)` | `/[shopSlug]`, `/[shopSlug]/[productSlug]`, `/checkout`, `/checkout/payment`, `/orders/[orderId]`, `/profile` | Storefront (customers, guests) |
| `(shopowner)` | `/dashboard/[shopSlug]/...` (products, orders, payments, POS, promotions, sales and reports, analytics, appearance, settings) | Shop owner (also super_admin and the tenant's affiliate) |
| `(admin)` | `/view/...` (shops, tenants, affiliates, analytics) | super_admin |
| `(affiliate)` | `/affiliate/shops`, `/affiliate/tenants` | affiliate |
| `go/[code]` | `/go/<ref_code>` | Affiliate referral link: sets the `affiliate_id` cookie and redirects |

API routes are in `app/api/`, split the same way:

- `api/shops/*`: storefront and checkout (public, or the customer's own data): shop data, products,
  cart, orders, payments, customers' orders, reviews and wishlist (`shops/actions`), signup.
- `api/shopowner/*`: the dashboard. Every route here checks access with `verifyShopAccess`, except
  `signup`, `shop-type`, `products/attributes` and `complete-onboarding` (the last checks the
  Supabase user itself).
- `api/admin/*`: `verifyAdminAccess`. `api/affiliate/*`: `verifyAffiliateAccess`.
- `api/auth/*`: OAuth/OTP callback (creates the MySQL user and tenant), resend, user-info.
- `api/tracking/*`: lead tracking (`shop_leads`, `shopowner_leads`) with session-id cookies.
- `api/contact`: the contact form, emailed with Resend.

### Roles and access (`lib/role/helper.ts`, `lib/auth/order-access.ts`)

`users.role` is one of `customer`, `shop_owner`, `affiliate`, `super_admin`. Ownership chain:
`users` → `tenant` (`tenant.user_id`) → `shops` (`shops.tenant_id`). An affiliate is linked to
tenants through `tenant.affiliate_id`.

- `verifyShopAccess(request, shopId)` → `{ authorized, response, shopId, user, role }`. It allows a
  super_admin; a shop_owner whose tenant owns the shop; or an affiliate whose tenant owns the shop.
  On failure, return `response` as it is (401, 403 or 404).
- `verifyAdminAccess(request)`: super_admin only.
- `verifyAffiliateAccess(request)` → `affiliateId` (null for super_admin, who sees all).
- `getOrderAccess(req, orderId)`: a signed-in customer whose `customer_id` or email matches the
  order, or a guest holding the order's JWT (`order_token`, signed with `JWT_SECRET` for 7 days and
  returned when the order is created).
- **Tenant isolation is by convention only** (no database-level security). Every query on
  tenant data must filter by the `shop_id` that `verifyShopAccess` approved, e.g.
  `DELETE FROM promotions WHERE promotion_id = ? AND shop_id = ?`.

### Client state (`context/`)

- `authcontext.tsx`: the signed-in user and role from `/api/auth/user-info`.
- `shopCartContext.tsx`: the cart per shop in `localStorage`, re-priced and stock-checked against
  `POST /api/shops/[shopSlug]/cart`.
- `shopFilterContext.tsx`: storefront search and filters. `recentlyViewed.tsx`: `localStorage`.
  `toastContext.tsx`: toasts.
- Hooks for data are in `lib/hooks/` (`usePos`, `useProductDashboard`, `useProductShop`,
  `useProductVariant`, tracking) or next to their pages (`.../orders/hooks`, `.../promotions/hooks`).
- Shared UI is in `app/components/ui/` (button, modal, input, formField, searchBar, switch...) and
  `app/components/layout/` (shop and dashboard headers, `leftNav`, `mobileBottomNav`, `wizard`,
  `precheckout`, footers).

### Main tables (MySQL)

`users`, `tenant`, `shops`, `shop_settings` (appearance, WhatsApp number), `shop_banners`,
`products`, `product_variants`, `product_images`, `categories`, `product_categories`,
`global_shop_products`, `orders`, `order_items`, `delivery_tiers`, `shop_payment_settings`
(`cod_enabled`, `active_payment_type`), `shop_stk_push`, `shop_kopokopo`, `shop_direct_mpesa`,
`stk_push_transactions`, `promotions`, `promotion_products`, `reviews`, `wishlist`, `affiliate`, `shop_leads`,
`shopowner_leads`, `inventory_counts`, `outreach_leads`, `outreach_lead_notes`.

## Feature log

### Sign-up, sign-in and onboarding

- Shop owners and customers sign up with email OTP or Google (`(home)/auth/*`). The callback
  (`api/auth/callback`) creates the `users` row (`shop_owner` or `customer`) and, for owners, the
  `tenant` with a unique `business_slug`. It checks the business name case-insensitively and links
  the tenant to an affiliate from the `affiliate_id` cookie (set by `/go/<code>`).
- Welcome email: `lib/email/onBoard.ts`.
- Choosing the shop type (`/shopType`, `api/shopowner/shop-type`) and the dashboard **wizard**
  (`api/shopowner/wizard`, `app/components/layout/wizard.tsx`) set the business info and the
  WhatsApp number and mark `shops.business_info_complete`. `complete-onboarding` finishes it.
- The redirect after sign-in is kept in `lib/redirect/helper.ts` (`storeRedirect`,
  `getAndClearRedirect`).

### Products and inventory

- Dashboard pages `products`, `products/add` and `products/[productId]/update`. API:
  `api/shopowner/products`, `[productId]` (with `status`, `categories`, `images`,
  `images/primary`), `products/attributes`.
- Simple products have `stock_quantity` on `products`. Variant products have `product_variants`
  (attributes as JSON, own price, `discount_price` and stock). The effective price is
  `discount_price` when > 0, else `price`.
- **Images** are compressed in the browser, converted to WebP with `sharp`, and written to disk at
  **`/home/munene/storage/originals/<productId>/...`** (banners too). This path is hard-coded in
  several routes. They are served through `GET /api/shopowner/products/[id]/images/primary?w=<px>`
  (resized on request), not from `public/`.

### Storefront, cart and checkout

- `(shop)/[shopSlug]`: the home page with banners, search and filters, product pages
  (`[productSlug]`), recently viewed, reviews and owner replies, wishlist, the floating WhatsApp
  button, and the customer's profile and orders.
- Checkout (`checkout`, `checkout/payment`): the delivery tier (`delivery_tiers`), cash on delivery
  if `cod_enabled`, otherwise the shop's active payment type.

### Orders (`api/shops/orders/route.ts`): logic to port carefully

- `source` is `online` or `pos`. Allowed methods: online `mpesa` or `cash_on_delivery`; POS
  `cash`, `pos_direct_mpesa` or `mpesa`.
- **Prices are worked out on the server** from `products` and `product_variants`. The client's
  prices are ignored, and `order_items.price_at_time` keeps the price paid. The delivery fee comes
  from `delivery_tiers` (0 for POS).
- The order and its items are written in one MySQL transaction (`pool.getConnection()`,
  `beginTransaction`, `rollback`/`release` on every early return).
- **Stock**: an instant POS sale (cash or pos_direct_mpesa) is `paid` and `delivered` and deducts
  stock at once (`stock_deducted = 1`). Every other order is `pending`, and its stock is deducted
  when payment is confirmed (`update-order`), guarded by
  `... SET stock_quantity = stock_quantity - ? WHERE ... AND stock_quantity >= ?` and the
  `orders.stock_deducted` flag so it happens once.
- Known weakness: `validateProductsAndStock` reads through `pool`, not the transaction's
  connection, so the stock check isn't inside the transaction.
- Emails: `lib/email/ordermail.ts` (`sendBuyerOrderEmail`, `sendSellerOrderEmail`) through
  `Promise.allSettled`, so a failed email never fails the order.
- Dashboard: `orders`, `orders/[orderId]` (status, items, `viewed_by_seller` through
  `.../view(s)`).

### Payments

- Configuration (`dashboard/.../payments/configuration`, `api/shopowner/payments`): one
  `shop_payment_settings` row per shop, `active_payment_type` set to `stk_push`, `kopokopo` or
  `direct_mpesa`, with credentials in `shop_stk_push` (shortcode, consumer key and secret, passkey;
  paybill or till), `shop_kopokopo` or `shop_direct_mpesa`.
- **STK push** (`api/shops/payments/stk`): checks the order with `getOrderAccess`, normalises the
  phone to `2547XXXXXXXX`/`2541XXXXXXXX`, calls the gateway at `SPRING_BOOT_URL` (default
  `http://localhost:8081`) `/api/payments/stk-push` with header `X-Internal-Api-Key`
  (`INTERNAL_API_KEY`), and stores a `stk_push_transactions` row. KopoKopo is the same through
  `/api/payments/kopokopo-stk-push`. `retrystk` retries a failed, retryable one.
- **Callback** (`api/shops/payments/update-order`): the gateway posts the result with header
  `x-internal-secret` = `SPRING_BOOT_INTERNAL_SECRET`. It is idempotent: an in-memory
  `activeProcessingKeys` set, then `UPDATE ... WHERE status = 'pending'`, and nothing more if no
  row changed. Success → transaction `completed`, order `paid`/`processing`, stock deducted, emails
  sent. Result code 1032 → `cancelled`; others → `failed`. Retryable codes: 1032, 1, 2001, 1037,
  8006.
- Direct M-Pesa (`api/shops/orders/direct-mpesa`): the customer pays the shop's number by hand.
- Delivery tiers: `api/shopowner/payments/delivery`, `[tierId]`, `toggle`. Transactions list:
  `api/shopowner/payments/transactions`.

### POS

- `dashboard/.../pos` and `lib/hooks/usePos.ts`: in-store sales through the same order route with
  `source: 'pos'` (cash, pos_direct_mpesa, or an M-Pesa STK push).

### Promotions

- Rules: a product can be in **many promotions** (`promotion_products`, with its own optional discount
  in each), but a shop has only **one promotion on at a time** (overlapping dates are refused, with the
  shop row locked while saving). A promotion has an optional discount (percent or amount off; none =
  theme, message or delivery only). The discount goes **on top of** the product's own `discount_price`,
  which is never changed and applies again when the promotion ends. Whole product in or out. Dates are
  Nairobi time, `ends_at` required. Only published products can be added.
- **Pricing in one place, `lib/pricing.ts`** (TypeScript `priceFor`, and the SQL `LIVE_PROMO_JOIN_SQL`,
  `discountPriceSql`, `effectivePriceSql`; keep the two in step). Used by the order route (which also
  writes `order_items.promotion_id`), cart, storefront, shop data and POS. An order keeps the price
  from its creation.
- **POS**: `promotions.apply_in_pos` = 0 keeps normal prices in store. POS queries use
  `POS_PROMO_JOIN_SQL`, and the dashboard's cart sends `source: 'pos'` to the cart route. POS shows a
  tag on products and a line at the bottom linking to the switch (`pos/components/promoInfo.tsx`).
- **Delivery zones** (`lib/deliveryZones.ts`): `delivery_tiers.promotion_id` NULL = a normal zone; a live
  promotion with its own zones replaces the normal ones. Always read zones through this file.
- **Refused orders (409)**: the order route compares what the customer saw (`delivery_fee`, `subtotal`;
  never charged) and answers `DELIVERY_CHANGED` or `PRICE_CHANGED`. Checkout and POS refresh and ask
  them to confirm; they never resend by themselves.
- Dashboard: `promotions` (list), `promotions/new` and `promotions/[promotionId]`, both one full page
  (`promotions/editor/`: `form.ts` has the values and checks, one component per section). API
  `api/shopowner/promotions` saves the promotion, its products and its zones in one transaction, as
  full lists (a key left out = no change; `lib/promotionProducts.ts`); `promotions/products` lists the
  products for the form. Delete only when off or ended and without sales.
- Look: the shop's colour by default, a different colour, or a preset (`THEME_PRESETS` in
  `lib/promotions.ts`: Christmas). The slug is made by the server.
- Storefront: `loadLivePromotions` (`lib/promotionsServer.ts`) adds `livePromotions` to the shop
  data; `applyLiveTheme` (layout, product page and the 5-minute refresh in `ShopContext`) sets the
  theme and the top-bar message. `promotionStrip.tsx`: strip with a looping carousel, live
  countdown, stock labels (`lib/stock.ts`), ✕ hides it for the day. A promotion is a filter
  (`?promotion=<slug>`, "Offers" in the filter panel), not a page. Christmas adds snow, bells and
  a Santa hat.
- Schema: `sql/2026-12-09_promotions_*.sql`, then `sql/2026-12-17_promotion_delivery_zones.sql`,
  `_pos_switch.sql` and `_products.sql` (run on dev; production needs all three **before** this code
  reaches `main`). `products.promotion_id` and `promo_discount_*` are no longer used, to be dropped later.

### Sales, reports and analytics

- `dashboard/.../sales` and `sales/reports` (PDF from the browser, `reportAction.tsx`).
- `dashboard/.../analytics` and `api/shopowner/analytics` (orders, order items and filters;
  recharts).
- Admin analytics: `api/admin/analytics`, `(admin)/view/analytics`.

### Appearance and settings

- `api/shopowner/appearance` (`shop_settings` fields), `api/shopowner/banners` (at most a fixed
  number per shop, stored on disk like product images), `api/shopowner/settings`, categories.
- Custom domains: `shops.custom_domain`, read by `proxy.ts`. SSL and DNS are set up by hand on the
  server and Cloudflare.

### Admin and affiliates

- super_admin: `(admin)/view/` shops, tenants and affiliates, with each affiliate's dashboard.
- Affiliates: `/go/<ref_code>` sets the cookie, sign-up links the tenant, and the affiliate sees
  their tenants and shops (`api/affiliate/*`) and may open those shops' dashboards.

### Lead tracking

- `api/tracking/shoplead` (storefront visits, cookie `shop_session_id`) and `api/tracking/leads`
  (platform visitors, cookie `shopowner_session_id`); hooks `useTracking`, `useShopOwnerTracking`.

### Outreach leads

- One shared list of businesses we are contacting, seen and edited by super_admin (`/view/outreach`) and by
  affiliates with `affiliate.can_access_outreach = 1` (`/affiliate/outreach`; the switch is on
  `/view/affiliates`). Separate from **Prospects**, which are `/shelf` sign-ups.
- An isolated module meant to port: `lib/outreach/` (input checks, access, queries, list logic),
  `app/components/outreach/` (the one page both use) and `api/outreach/*`. Every route calls
  `verifyOutreachAccess`; the switch itself is `api/admin/affiliates/[affiliateId]/outreach`.
- `outreach_leads.contact` is one box, a phone or a link, cleaned by `parseContact` and unique, so the same
  business can't be added twice (409 `LEAD_EXISTS` with the existing lead). Notes are a dated history in
  `outreach_lead_notes`, deleted with the lead. Follow-up dates are Nairobi dates.
- Schema: `sql/2026-12-21_outreach_leads.sql` (run on dev; production needs it **before** this code reaches
  `main`).

### NexG catalogue sync (planned)

- For one client: push that client's products and prices to NexG's marketplace (nexgapp.com). Not
  delivery and not orders. API docs: https://api.nexgapp.com/docs. Endpoints: `GET /v1/catalog/items`,
  `PATCH /v1/catalog/items/{id}`, bulk `PATCH /v1/catalog/items` (at most 100), scope
  `catalogue_write`. New items and photos can't be created through the API (console or CSV only).
- Build it as an **isolated module** (its own folder under `lib/`, with thin routes) so it ports
  to the rebuild.

## Conventions

- API route handlers: `export async function GET|POST|PUT|DELETE(req: NextRequest)`. Parse and
  check the input by hand and return `NextResponse.json({ error }, { status })` (400 for bad input,
  401 not signed in, 403 forbidden, 404 not found). Log with `console.error('[Area] ...', err)`.
- Shop-owner route: read `shopId` (query or body), call `verifyShopAccess`, return its `response`
  if not authorized, then filter every query by that `shop_id`.
- SQL: always `?` placeholders (`pool.query<RowType[]>(sql, params)`), with a row interface that
  extends `RowDataPacket` (or `ResultSetHeader` for writes). Never build SQL from user input; dynamic
  `SET` lists must use field names from a fixed whitelist (as `appearance` does).
- Multi-step writes: take a connection, `beginTransaction`, and `rollback()` + `release()` on
  every path (including early returns), `commit()` at the end.
- Money and stock: never trust the client's price, total or stock. Recompute on the server.
  Deduct stock only with the `stock_quantity >= ?` guard.
- Payment callbacks must stay idempotent (update only `WHERE status = 'pending'`).
- Emails go through `lib/email/*` and never block or fail the main action.
- Page folders keep their own `components/` and `hooks/` next to `page.tsx`. Client components
  are often named `xxxClient.tsx` and rendered by a server `page.tsx`.
- Phone numbers: Kenyan format `2547…`/`2541…` (see `normalizeKenyanPhone`); inputs use
  `react-phone-number-input`.

## Environment

- `.env.local` keys: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DB_HOST`,
  `DB_PORT` (default 3309), `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `NEXT_PUBLIC_APP_URL`,
  `SPRING_BOOT_INTERNAL_SECRET`, `RESEND_API_KEY`, `CONTACT_NOTIFICATION_EMAIL`, `JWT_SECRET`.
  The code also reads `SPRING_BOOT_URL`, `INTERNAL_API_KEY` and `COOKIE_DOMAIN`, which are not in
  `.env.local` (the defaults apply).
- **Databases**: dev and production MySQL are both on the one production server. Local development
  reaches the **dev** database through an SSH tunnel.
- Server: nginx, the Spring Boot gateway in Docker, Next.js under pm2 (`pazia-production`, port
  3000), Cloudflare DNS.
- Deploy: `.github/workflows/deploy.yml`. A push to `main` SSHes to the server, `git reset --hard
  origin/main` in `~/production`, `pnpm install --frozen-lockfile`, `pnpm build` **on the server**,
  then recreates the pm2 process.

## Hard rules

- **Ask before anything that reaches the server.** Local terminal commands on the user's machine
  are fine without asking (editing files, tests, lint, type-check, local dev servers, local
  `curl`), as long as the other rules here allow them (no push, ask before packages, build only
  before a push). But any command that touches the production server needs the user's yes first:
  `ssh`/`scp` to `myserver`, anything run on it, deploys, and **every database query through the
  tunnel** (dev or production, reads included). Say what it does and why, then wait. A request
  like "next step" is not that permission.
- **Never write to any database without the user's explicit yes for that write**, even the dev
  database. Show the exact SQL (and which database) first.
- **Never touch the production database.** Use only the dev database through the tunnel. Never run
  writes, DDL or data fixes against production. For a schema change, write the SQL (`ALTER TABLE`
  ...) in your reply or a file for the user to apply to both databases; don't run it.
- **Ask before adding, removing or upgrading any package.** Use pnpm only.
- **After each step, run the tests, the type-check (`npx tsc --noEmit`) and `pnpm lint`** on the
  changed files, and report the result honestly (with the errors if they fail). **Run `pnpm build`
  only when the work is about to be committed for pushing**, not after every step (it takes minutes).
- Don't change `proxy.ts` cookie handling, the payment callback or the order transaction without
  saying exactly what changes and why. They have had many fix branches (`bug/cookie-handling`,
  `bug/proxy-blocking`, `feature/callback-optimization`).
- Don't hard-code secrets or credentials. Shop M-Pesa credentials stay in the database.

## Git workflow

- Branches: `dev` is the main branch (PRs target it); `main` is production (every push deploys).
- For each piece of work, branch off `dev` with `feature/<name>` or `bug/<name>`. Never commit
  to `main`, and never merge PRs.
- **Claude may commit, but never pushes to GitHub** (no `git push`, no opening PRs, nothing that
  sends commits to the remote). The user pushes and opens PRs.
- **Commit messages carry no Co-Authored-By line** (or any other attribution).

## Working with the user

- Keep replies brief and direct: the answer first, a few bullets at most.
- **Work one step at a time.** The user sets the plan and says which step to do. Do only that
  step, run its checks (tests, lint, build as fits), report whether it succeeded, then stop and
  wait for the user to say to move to the next step. Never run ahead into later steps.
