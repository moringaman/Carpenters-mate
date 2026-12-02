# Carpenter's Mate API

The backend service for Carpenter's Mate, built with NestJS. It handles timber data management, automated pricing scrapes, and serves as the bridge for geometry calculations.

## Endpoints

### Timber Data
- `GET /api/timber`: List all timber products.
- `GET /api/timber/categories`: List available timber categories.
- `GET /api/timber/last-updated`: Get the timestamp of the last successful scrape.
- `GET /api/timber/:category`: List products in a specific category.
- `GET /api/timber/:category/search`: Search products with filters (`type`, `size`).
- `GET /api/timber/:category/types`: Get unique types within a category.
- `GET /api/timber/:category/sizes`: Get unique sizes within a category.
- `GET /api/timber/:category/price-list`: Get a grouped price list for a category.

### Administrative
- `GET /api/timber/scrape`: Manually trigger a full timber scrape.

### Accounts and subscriptions
- `POST /auth/magic-link` `{email, next?}`: emails a one-time sign-in link (15 minutes). Always 202.
- `POST /auth/verify` `{token}`: swaps the link's token for `{sessionToken, user}` (60-day session).
- `GET /auth/entitlement-key`: the Ed25519 public key for checking entitlement tokens offline.
- `GET /me` (signed in): `{user, plan: 'pro'|'free', subscription, entitlement: {token, expiresAt}}`. The entitlement token is valid for 30 days, which is the app's offline grace period.
- `POST /billing/checkout` `{interval: 'month'|'year'}` (signed in): `{url}` of a Stripe Checkout page. 14-day trial on the first subscription, card required.
- `POST /billing/portal` (signed in): `{url}` of Stripe's customer portal (change plan, card, cancel).
- `POST /billing/webhook`: Stripe events, checked by signature. Keeps the `subscriptions` table in step.
- `POST /signup` `{email, plan?, consent, source?}`: the website's email form. Emails the free plan's link, and adds the address to the Resend audience only when `consent` is true.

Pro is on while the subscription is `trialing`, `active` or `past_due` (Stripe is retrying the card).

## Authentication

Requests need one of:
- an `x-api-key` header (the current mobile build and scripts),
- `Authorization: Bearer <sessionToken>` from a signed-in user (the web app, which can't hold the shared key).

`/health`, `/auth/*`, `/signup` and `/billing/webhook` are public. `/me` and the other `/billing/*` routes need a signed-in user.

### Setting up Stripe (test mode)
1. Create a product with two recurring prices (monthly and yearly) and put their ids in `STRIPE_PRICE_MONTHLY` and `STRIPE_PRICE_YEARLY`.
2. Add a webhook endpoint `https://<api>/billing/webhook` for `checkout.session.completed` and `customer.subscription.created`, `.updated`, `.deleted`, `.paused`, `.resumed`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
3. Turn on the customer portal (Settings → Billing → Customer portal) with cancel and plan switching.
4. Locally: `stripe listen --forward-to localhost:3003/billing/webhook`.

## Rate Limiting

Requests are limited to **100 requests per minute** per IP address to ensure service stability.

## Timber Scraper

The API includes an automated scraper that tracks timber prices from **Savoy Timber**.

- **Schedule**: Runs daily at **1:00 AM UTC**.
- **Categories**: Redwood, Whitewood, MDF, Plywood.
- **Implementation**: Uses Puppeteer for reliable data extraction from dynamic pages.

## Setup

### Environment Variables

The following environment variables are required:

- `DATABASE_URL`: PostgreSQL connection string.
- `API_KEY`: The secret key for `x-api-key` authentication.
- `SENTRY_DSN`: Sentry project DSN for error tracking.
- Accounts, email and payments: see `.env.example` (`JWT_SECRET`, `ENTITLEMENT_PRIVATE_KEY`, `APP_URL`, `SITE_URL`, `EMAIL_SERVICE_URL`, `EMAIL_SERVICE_API_KEY`, `RESEND_*`, `EMAIL_FROM`, `STRIPE_*`). Email goes through microservice-email (`sender_org: carpenters-mate`; sign-in links as `account_verification`, plan links as `generic`) when it is configured, else straight to Resend. Each feature answers 503 until its variables are set.

### Development

```bash
pnpm --filter @carpenters-mate/api dev
```

## Deployment

The API is configured for deployment on **Railway**.
