Root README.md:
# Carpenter's Mate
> Precision woodworking cut-list calculator and timber pricing app.

[![CI](https://github.com/leonduffus/carpenters-mate/actions/workflows/ci.yml/badge.svg)](https://github.com/leonduffus/carpenters-mate/actions)

Carpenter's Mate is a comprehensive tool for woodworkers, providing a deterministic geometry engine for traditional joinery and a real-time timber pricing scraper to help estimate material costs accurately.

## Architecture

```text
apps/mobile (Expo) ----> apps/api (NestJS) <---- packages/pricing-engine
                             |
                             +------------------ packages/geometry-engine
                             |
                             +------------------ packages/shared-types
```

## Tech Stack

| Component | Technology |
| :--- | :--- |
| **Backend** | NestJS 11, PostgreSQL, TypeORM |
| **Mobile** | Expo 54, React Native |
| **Monorepo** | pnpm, Turborepo |
| **Infrastructure** | Railway |
| **Scraper** | Puppeteer |

## Workspace Structure

- `apps/api`: NestJS backend providing timber data and geometry calculations.
- `apps/mobile`: Expo mobile application for on-site calculations.
- `packages/shared-types`: Common TypeScript interfaces and types.
- `packages/geometry-engine`: Pure TypeScript engine for joinery math.
- `packages/pricing-engine`: Logic for processing and normalizing scraped timber prices.

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm 9+
- Docker (for local PostgreSQL)

### Installation

```bash
pnpm install
```

### Running Locally

**Start the API:**
```bash
pnpm --filter @carpenters-mate/api dev
```

**Start the Mobile App:**
```bash
pnpm --filter @carpenters-mate/mobile start
```

## License

MIT

API README.md:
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

## Authentication

All endpoints (except `/api/health/*`) require an `x-api-key` header for authorization.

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

### Development

```bash
pnpm --filter @carpenters-mate/api dev
```

## Deployment

The API is configured for deployment on **Railway**.
