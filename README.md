# ShopEase

A small eCommerce store: a **React + Vite** front end and a **Node.js + Express** API,
with **Neon Serverless Postgres** for the catalog, stock levels and orders, and
**[Better Auth](https://www.better-auth.com)** for accounts and sessions.

Frontend and backend are **one app**: a single Node process serves the API under `/api`
and the React app on every other path. There is one command to run it, one port, and one
thing to deploy.

## Setup

Requires Node.js 22 or newer and a Neon project (the free tier is fine).

1. In the [Neon console](https://console.neon.tech), open your project, click **Connect**
   and copy the connection string.
2. Create your env file, paste the string in as `DATABASE_URL`, and set a session secret:
   ```bash
   cp .env.example .env
   openssl rand -base64 32    # paste the output as BETTER_AUTH_SECRET
   ```
3. Install and run:
   ```bash
   npm install
   npm run dev        # http://localhost:5173, with the API and hot reload on one port
   ```

On start the server creates any missing tables (Better Auth's `user`, `session`, `account`,
`verification`, then the store's own) and loads the seed catalog from `server/seed-data.js`
into an empty database. You don't need a separate migration step.

| Command | What it does |
| --- | --- |
| `npm run dev` | Express + Vite dev middleware (HMR). Restarts itself when `server/` or `.env` changes. |
| `npm run build` | Builds the React app into `dist/`. |
| `npm start` | Production server on port 3000 (or `PORT`): API + files from `dist/`. |
| `npm run db:reset` | Deletes **all** orders and restores the seed catalog and stock. |

### Environment variables

| Name | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon connection string, with `sslmode=require`. |
| `BETTER_AUTH_SECRET` | yes in production | Signs session cookies. Generate with `openssl rand -base64 32`. Changing it signs everyone out. |
| `BETTER_AUTH_URL` | yes in production | The app's public URL, e.g. `https://shop.example.com`. Cookies become `Secure` when it's `https`. |
| `PORT` | no | Defaults to 5173 in dev and 3000 in production. |
| `ALLOW_DEMO_RESET` | no | `true` lets the footer's "Reset demo data" also restore stock for everyone. Leave it unset in a deployed store. |

## Deploying

The whole store ships as one artifact. Pick whichever fits your host:

- **Any Node host** (Render, Railway, Fly, a VM…): build command `npm ci && npm run build`,
  start command `npm start`, and set `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`.
  The included `.npmrc` keeps `npm ci` from failing on Better Auth's optional Prisma peer dependencies.
- **Docker:** `docker build -t shopease .` then
  `docker run -p 3000:3000 -e DATABASE_URL=… -e BETTER_AUTH_SECRET=… -e BETTER_AUTH_URL=… shopease`.

## What you can test

| Feature | Where |
| --- | --- |
| Browse, search, filter by category / price / rating / stock, sort | Home page (filters are kept in the URL) |
| Product page with quantity picker, related items, wishlist | Click any product |
| Cart with quantity changes, removal, promo codes | 🛒 Cart |
| Sign up, sign in, sign out | 👤 Sign in, in the header |
| Profile, active sessions (sign out one device or all), change password | 👤 your name → Account |
| Checkout with validation, delivery options, mock card payment (requires sign-in) | Cart → Proceed to checkout |
| Order confirmation, history, simulated status tracking (requires sign-in) | 📦 Orders |
| Wishlist | ♡ Wishlist |
| Reset your cart and wishlist (and your orders, when signed in) | "Reset demo data" in the footer |

- **Test card:** `4242 4242 4242 4242`, any future expiry (e.g. `12/30`), any 3-digit CVC.
- **Promo codes:** `SAVE10` (10% off), `WELCOME5` ($5 off over $25), `FREESHIP`.
- Free standard shipping over $50, 8% tax.
- Stock is stored in Postgres and shared by every shopper. The *Mechanical Keyboard* has
  only 3, so you can watch it sell out. The *4K Action Camera* starts out of stock.
- Order status moves Processing → Shipped (after 2 min) → Delivered (after 10 min).

## How data is stored

| Data | Where | Why |
| --- | --- | --- |
| Categories, products, stock | Postgres | Shared by everyone, so it has to live on the server. |
| Users, password hashes, sessions | Postgres (Better Auth tables) | Managed by Better Auth. |
| Orders and order lines | Postgres, linked to `"user"` | Prices and names are copied in, so old orders don't change when the catalog does. |
| Cart, wishlist, saved delivery details | Browser `localStorage` | Kept per browser, so you can shop before signing in. Delivery details are cleared on sign-out. |

## Authentication and sessions

- **Email and password** accounts. Passwords must be 8–128 characters and are stored hashed
  (scrypt) by Better Auth. Signing up signs you in.
- **Sessions** are rows in the `session` table, referenced by an `httpOnly` cookie that page
  scripts can't read. A session lasts **7 days** and is extended (at most once a day) while
  you keep using the site.
- **Session management:** the Account page lists every device you're signed in on, with
  browser, OS and last activity. You can sign out one device, all other devices, or everywhere.
  Changing your password signs out your other devices by default. Listing sessions needs a
  sign-in from the last 24 hours; older sessions are asked to sign in again.
- **Revocation is immediate.** Every request checks the session in the database. Better Auth's
  cookie cache is turned off so a signed-out device can't keep using a cached session for a few minutes.
- **What needs an account:** checkout, orders and the account page (`RequireAuth` in the app,
  `requireUser` on the API). Browsing, cart and wishlist don't. After signing in you're sent
  back to the page you came from (only paths on this site are allowed).
- **Protections:** requests from other origins are rejected (CSRF), and sign-in, sign-up and
  password changes are limited to 5 attempts per minute per IP. The limiter keeps its counts
  in memory, which is fine for one server process. If you run several instances, set it to
  `storage: "database"`.
- Orders placed before accounts existed have no user, so they no longer appear in the app.

**Checkout runs in one transaction.** It locks the product rows, checks stock, re-prices
the cart from the database using the same `computeTotals` the UI uses (prices sent by the
browser are ignored), lowers stock and inserts the order. Two people can't both buy the
last keyboard.

## API

| Method & path | Description |
| --- | --- |
| `GET /api/health` | Checks the database connection. |
| `GET /api/categories` | All categories. |
| `GET /api/products?q=&category=&sort=&maxPrice=&minRating=&inStock=1` | Filtered, sorted catalog. `sort` is one of `featured`, `price-asc`, `price-desc`, `rating`, `newest`. |
| `GET /api/products/:id` | One product, or 404. |
| `GET /api/products/:id/related?limit=4` | Other products in the same category. |
| `/api/auth/*` | Better Auth: `sign-up/email`, `sign-in/email`, `sign-out`, `get-session`, `list-sessions`, `revoke-session`, `revoke-other-sessions`, `revoke-sessions`, `change-password`, `update-user`. |
| `GET /api/orders` 🔒 | Your orders, newest first. |
| `GET /api/orders/:id` 🔒 | One of your orders, or 404. |
| `POST /api/orders` 🔒 | Place an order: `{ items: [{id, qty}], customer, shippingMethod, promoCode, payment: {brand, last4} }`. Returns 409 if stock ran out. |
| `POST /api/reset` 🔒 | Deletes your orders. Also restores stock if `ALLOW_DEMO_RESET=true`. |

🔒 = needs a signed-in session, otherwise 401. Errors come back as `{ "error": "message" }` with a matching HTTP status.

## Project layout

```
server/
  index.js              entry point: /api/auth + /api + React app (Vite middleware in dev, dist/ in prod)
  dev.js                `npm run dev` runner: restarts index.js when server/ or .env changes
  auth.js               Better Auth config, auth table migrations, getUser(req)
  api.js                REST routes, validation, checkout transaction
  db.js                 Neon pool, schema, migrate-on-start, seeding
  seed-data.js          initial catalog
  reset-db.js           `npm run db:reset`
src/
  lib/authClient.js     Better Auth React client (useSession, signIn, signUp, …)
  services/api.js       fetch client for /api (components only talk to this)
  services/session.js   sign out here / everywhere
  components/RequireAuth.jsx       redirects to /login when signed out
  pages/Auth.jsx, Account.jsx      sign-in / sign-up; profile, sessions, password
  services/storage.js   namespaced localStorage helpers
  utils/pricing.js      totals, shipping, tax and promo rules, shared by UI and server
  context/              cart / wishlist store, toasts
  components/, pages/   UI
Dockerfile              single-image production build
```

## Next steps

1. **More account features:** email verification and "forgot password" (both need an email
   provider such as Resend; Better Auth has `sendVerificationEmail` / `sendResetPassword` hooks),
   social sign-in if you want it, and moving the cart and wishlist into Postgres so they follow
   the user across devices.
2. **Payments:** replace the mock card form with a provider's hosted fields (e.g. Stripe
   Elements) and create the order from the payment webhook.
3. **Schema changes:** `db.js` creates tables with `CREATE TABLE IF NOT EXISTS`, which is
   enough for now. Once you need to change existing tables, switch to a migration tool
   such as `node-pg-migrate`.
