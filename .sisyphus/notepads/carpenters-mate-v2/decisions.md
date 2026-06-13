# Decisions — carpenters-mate-v2

## Confirmed Decisions (from interview)
- One mega-plan: all 5 themes
- Railway for deployment: NestJS API + cron + Postgres
- Designer deliverables: spec'd as discrete tasks (tokens → component catalog → screen layouts)
- TDD: geometry engine + all critical paths

## Technical Defaults Applied
- Jest (not vitest/bun test) — matches existing NestJS test setup
- GBP (£) currency only
- ±5mm dimension tolerance for SKU matching
- 25h = "verified", 7d = "stale" for price freshness badges
- Simple opacity pulse for skeleton loading (no external animation lib)
- Portrait tablet only (no landscape)
- Light mode only (no dark mode for v2)
- pnpm (not yarn/npm)

## Scope Boundaries
IN: monorepo, shared types, geometry TDD, API hardening, design system, pricing engine, Railway
OUT: E2E tests, user accounts/OAuth, admin dashboard, PDF export, offline mode, push notifications, dark mode, landscape tablet
