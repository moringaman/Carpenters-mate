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
