# Carpenter's Mate v2 — Full-Stack Improvement Plan

## TL;DR

> **Quick Summary**: Transform Carpenter's Mate from a two-directory prototype into a production-grade monorepo with a shared geometry engine, hardened API, design system, and multi-supplier pricing — all deployed on Railway with TDD throughout.
>
> **Deliverables**:
> - Monorepo (pnpm + Turborepo) with 3 shared packages + 2 apps
> - Geometry engine with 4 fully-tested templates, property-based invariants
> - Hardened NestJS API on Railway Postgres with transactional scraper, auth, rate limiting, Sentry
> - Design tokens + component library + redesigned Editor/Result screens with annotated SVG
> - Shared pricing engine with multi-supplier abstraction and price history
> - GitHub Actions CI pipeline (lint, type-check, test)
>
> **Estimated Effort**: XL (51 implementation tasks + 4 verification)
> **Parallel Execution**: YES — 5 implementation waves
> **Critical Path**: Foundation → Geometry interface → Template implementations → App wiring → Final verification

---

## Context

### Original Request
User requested a tech-lead review of the Carpenter's Mate project (NestJS API + Expo mobile app for woodworking cut-list calculation and timber pricing). After the review identified 5 improvement themes, user confirmed: one mega-plan, Railway deployment, designer deliverables spec'd, TDD for critical paths.

### Interview Summary
**Key Discussions**:
- **Scope**: All 5 themes in a single work plan — Repo Foundations, API Hardening, Geometry Engine v2, App UX & Design System, Pricing & Sourcing
- **Deployment**: Railway for everything — NestJS API, cron scraper, Postgres database
- **Design**: Designer agent owns tokens, component library specs, and screen layouts as discrete deliverables before implementation
- **Testing**: TDD for geometry engine and all critical paths; NO on E2E tests; NO on user accounts (API key auth only)
- **DB**: PostgreSQL via Railway managed service (replacing SQLite)
- **Monorepo**: pnpm workspaces + Turborepo

**Research Findings**:
- `timber-api`: NestJS 11, TypeORM with SQLite, Puppeteer scraper, 9 debug-scrape files committed, no auth/rate-limiting
- `TimberScale`: Expo 54, RN 0.81, react-native-svg installed, 983-line `geometry.ts` with zero tests, 4 templates, inline styles everywhere, 47-line theme.ts
- No shared types between API and app — `WoodSpecies`, `CutPart` types already drifting
- Scraper uses delete-then-save (data-loss risk), selects `.col-xs-3.has-rrp` (brittle selector)
- `PHASE2_PLAN.md` references Supabase but user chose Railway instead
- No CI, no structured logging, no `.gitignore` entries for `*.db`, `*.log`, `debug-*`

### Metis Review
**Identified Gaps** (Metis unavailable — provider error; manual gap analysis applied):
- Transactional scraper safety must be verified end-to-end
- Cheerio viability for Savoy pages must be confirmed before removing Puppeteer
- AsyncStorage key schema needs to be defined to avoid collision
- SVG annotation rendering performance on low-end Android tablets
- Property-based test generators need seed reproducibility

---

## Work Objectives

### Core Objective
Upgrade Carpenter's Mate from prototype to production-grade: monorepo foundations, hardened API, tested geometry engine, professional UI with design system, and extensible pricing infrastructure — deployed end-to-end on Railway.

### Concrete Deliverables
- `packages/shared-types/` — all shared TypeScript interfaces and enums
- `packages/geometry-engine/` — 4 template implementations with 100% unit test coverage + property-based invariants
- `packages/pricing-engine/` — SKU matcher, multi-supplier abstraction, cost calculator
- `apps/api/` — hardened NestJS app with Postgres, transactional scraper, auth, rate limiting, Sentry
- `apps/mobile/` — redesigned Expo app with component library, annotated SVG, project persistence, tablet layout
- `.github/workflows/ci.yml` — lint, type-check, test on every PR
- `railway.toml` / `Procfile` — deployment config for Railway

### Definition of Done
- [ ] `pnpm lint` passes all workspaces
- [ ] `pnpm type-check` passes all workspaces
- [ ] `pnpm test` passes all geometry-engine tests (≥ 95% coverage)
- [ ] `pnpm test` passes all API tests (contract tests for scraper, auth guard tests)
- [ ] `pnpm build` succeeds for all packages and apps
- [ ] Scraper runs transactional upsert without data loss (verified by contract test)
- [ ] All 4 templates produce correct cut-lists verified by property-based tests
- [ ] Mobile app renders annotated SVG preview for Box Sash template
- [ ] Editor → Result flow shows priced cut-list with last-verified badge
- [ ] API returns 429 on rate-limit exceeded, 401 without API key
- [ ] Railway deploys successfully from `main`

### Must Have
- Shared types package (single source of truth for all interfaces)
- 100% test coverage on geometry engine (core IP)
- Transactional scraper (no data-loss window)
- Design tokens → component library → screen designs (designer → engineer handoff)
- Auth (API key guard) + rate limiting on API
- CI passing on every PR
- All 9 debug-scrape files deleted, no `.db`/`.log` files committed

### Must NOT Have (Guardrails)
- **NO E2E tests** — unit + contract tests only; QA scenarios cover integration
- **NO user accounts or OAuth** — single shared API key for v2
- **NO admin dashboard** — out of scope
- **NO PDF export** — out of scope
- **NO offline mode** — online-only for v2
- **NO push notifications** — out of scope
- **NO Puppeteer as primary scraper** — cheerio-first; Puppeteer kept only as fallback
- **NO committed binaries/DBs/logs** — enforced by `.gitignore` + CI
- **NO inline styles in new code** — all styling via design tokens + theme
- **NO circular dependencies between workspace packages**
- **DO NOT rewrite geometry logic** — extract and test the existing implementation; preserve all dimension formulas

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** — ALL verification is agent-executed. No exceptions.
> Acceptance criteria requiring "user manually tests/confirms" are FORBIDDEN.

### Test Decision
- **Infrastructure exists**: Partially — Jest in NestJS API, nothing in mobile/geometry
- **Automated tests**: TDD (Test-Driven Development) for geometry engine and all critical paths
- **Framework**: Jest (consistent across all packages; TypeScript via ts-jest)
- **If TDD**: Each implementation task follows RED (failing test) → GREEN (minimal impl) → REFACTOR

### QA Policy
Every task MUST include agent-executed QA scenarios (see TODO template below).
Evidence saved to `.sisyphus/evidence/task-{N}-{scenario-slug}.{ext}`.

- **API/Backend**: Use Bash (curl) — Send requests, assert status + response fields
- **Monorepo/CLI**: Use Bash — Run commands, validate output, check exit codes
- **Frontend/UI (mobile)**: Use interactive_bash (expo) — Start dev server, validate build
- **Playwright**: Available for web rendering verification but mobile is Expo

---

## Execution Strategy

### Parallel Execution Waves

> Maximize throughput by grouping independent tasks into parallel waves.
> Each wave completes before the next begins.
> Target: 5-8 tasks per wave. Fewer than 3 per wave (except final) = under-splitting.

```
Wave 1 — Foundations (Start Immediately — 10 tasks, MAX PARALLEL):
├── T1: Clean repo — delete debug-scrape*.js, server.log, timber.db, update .gitignore [quick]
├── T2: Create pnpm workspace root — pnpm-workspace.yaml, .npmrc, turbo.json, base tsconfig [quick]
├── T3: Move timber-api → apps/api [quick]
├── T4: Move TimberScale → apps/mobile [quick]
├── T5: Extract shared types → packages/shared-types [unspecified-high]
├── T6: Set up GitHub Actions CI — lint, type-check, test matrix [quick]
├── T7: Write project README (replacing Nest boilerplate) [writing]
├── T8: Write apps/api README [writing]
├── T9: [DESIGNER] Create design tokens — colors, spacing, typography, radii, shadows [visual-engineering]
├── T10: [DESIGNER] Design token-code mapping — theme.ts structure [visual-engineering]

Wave 2 — Infrastructure (After Wave 1 — 10 tasks, MAX PARALLEL):
├── T11: Configure Railway Postgres + connection string [quick]
├── T12: Migrate TypeORM config from SQLite → Postgres [unspecified-high]
├── T13: Refactor scraper to cheerio-first with Puppeteer fallback [unspecified-high]
├── T14: Implement transactional upsert in scraper [unspecified-high]
├── T15: Scraper contract tests — TDD [unspecified-high]
├── T16: Create geometry-engine package structure [quick]
├── T17: Define Template.build() interface — TDD [deep]
├── T18: Create pricing-engine package structure [quick]
├── T19: [DESIGNER] Design component library — catalog of all components with states [visual-engineering]
├── T20: [DESIGNER] Design Editor screen layout — wireframe + annotated SVG preview spec [visual-engineering]

Wave 3 — Core Engine + API Security (After Wave 2 — 15 tasks, MAX PARALLEL):
├── T21: BoxSashWindow geometry — RED tests [deep]
├── T22: BoxSashWindow geometry — GREEN implementation [deep]
├── T23: Bookcase geometry — RED tests [deep]
├── T24: Bookcase geometry — GREEN implementation [deep]
├── T25: Cabinet geometry — RED tests [deep]
├── T26: Cabinet geometry — GREEN implementation [deep]
├── T27: PanelDoor geometry — RED tests [deep]
├── T28: PanelDoor geometry — GREEN implementation [deep]
├── T29: Property-based tests for dimension invariants [deep]
├── T30: Implement Helmet + throttler in NestJS [unspecified-high]
├── T31: Implement API key auth guard — TDD [unspecified-high]
├── T32: Add Sentry error tracking to NestJS [quick]
├── T33: Add scrape-health endpoint [quick]
├── T34: [DESIGNER] Design Result screen — tabs + progressive disclosure layout [visual-engineering]
├── T35: [DESIGNER] Design tablet-responsive layout variant [visual-engineering]

Wave 4 — Integration + UI (After Wave 3 — 10 tasks, MAX PARALLEL):
├── T36: Wire mobile app to geometry-engine package [unspecified-high]
├── T37: Wire API to shared-types package [quick]
├── T38: Implement design tokens in app theme.ts [quick]
├── T39: Build component library — Button, Card, InputField, DimensionInput, PriceBadge, SectionHeader [visual-engineering]
├── T40: Build component library — LoadingState, ErrorState, EmptyState [visual-engineering]
├── T41: Redesign EditorScreen with annotated SVG preview [visual-engineering]
├── T42: Restructure ResultScreen — tabs: Cut List, Glass, Weights, Cost [visual-engineering]
├── T43: Implement tablet-responsive layout [visual-engineering]
├── T44: Implement project persistence — AsyncStorage with typed keys [unspecified-high]
├── T45: Add empty/loading/error states to pricing data fetch [quick]

Wave 5 — Pricing Engine + Cost UI (After Wave 4 — 6 tasks, MAX PARALLEL):
├── T46: Implement SKU matcher — dimensions → nearest product lookup [unspecified-high]
├── T47: Implement multi-supplier abstraction — interface + Savoy implementation [unspecified-high]
├── T48: Add price history tracking — price_snapshots table + API endpoint [unspecified-high]
├── T49: Add "last verified" badge component [visual-engineering]
├── T50: Build cost breakdown UI — line items × price with total [visual-engineering]
├── T51: Wire pricing engine to ResultScreen cost tab [unspecified-high]

Wave FINAL — Verification (After ALL tasks — 4 parallel review agents):
├── F1: Plan Compliance Audit (oracle)
├── F2: Code Quality Review (unspecified-high)
├── F3: Real Manual QA (unspecified-high)
├── F4: Scope Fidelity Check (deep)
→ Present consolidated results → Get explicit user okay

Critical Path: T2 → T16 → T17 → (T21→T22) → T36 → T41 → T51 → F1-F4
Parallel Speedup: ~65% faster than sequential
Max Concurrent: 15 (Wave 3)
```

### Dependency Matrix

| Task | Blocks | Blocked By |
|------|--------|------------|
| T1 | — | — |
| T2 | T3,T4,T5,T6,T11,T13,T16,T18,T30 | — |
| T3 | T37 | T2 |
| T4 | T36 | T2 |
| T5 | T12,T17,T18,T37,T46 | T2 |
| T6 | — | T2 |
| T7 | — | — |
| T8 | — | — |
| T9 | T10,T19,T38 | — |
| T10 | T38 | T9 |
| T11 | T12 | T2 |
| T12 | T14,T31,T32 | T5,T11 |
| T13 | T14,T33 | T2 |
| T14 | T15,T33 | T12,T13 |
| T15 | — | T14 |
| T16 | T17,T21-T28 | T2 |
| T17 | T21-T28 | T5,T16 |
| T18 | T46,T47 | T2,T5 |
| T19 | T39,T40 | T9 |
| T20 | T41 | T9 |
| T21 | T22 | T17 |
| T22 | T29 | T21 |
| T23 | T24 | T17 |
| T24 | T29 | T23 |
| T25 | T26 | T17 |
| T26 | T29 | T25 |
| T27 | T28 | T17 |
| T28 | T29 | T27 |
| T29 | T36 | T22,T24,T26,T28 |
| T30 | — | T2,T12 |
| T31 | — | T2,T12 |
| T32 | — | T2,T12 |
| T33 | — | T13,T14 |
| T34 | T42 | T19 |
| T35 | T43 | T19 |
| T36 | T41,T51 | T4,T29 |
| T37 | — | T3,T5 |
| T38 | T39,T40,T41 | T9,T10 |
| T39 | T41,T42,T44,T49 | T19,T38 |
| T40 | T41,T42,T45 | T19,T38 |
| T41 | — | T20,T36,T38,T39,T40 |
| T42 | T51 | T34,T39,T40 |
| T43 | — | T35,T39 |
| T44 | — | T39 |
| T45 | — | T40 |
| T46 | T50,T51 | T5,T18 |
| T47 | T50 | T18 |
| T48 | T49 | T12 |
| T49 | T50 | T39,T48 |
| T50 | T51 | T46,T47,T49 |
| T51 | — | T36,T42,T46,T50 |

### Agent Dispatch Summary

- **Wave 1**: 10 — T1→`quick`, T2→`quick`, T3→`quick`, T4→`quick`, T5→`unspecified-high`, T6→`quick`, T7→`writing`, T8→`writing`, T9→`visual-engineering`, T10→`visual-engineering`
- **Wave 2**: 10 — T11→`quick`, T12→`unspecified-high`, T13→`unspecified-high`, T14→`unspecified-high`, T15→`unspecified-high`, T16→`quick`, T17→`deep`, T18→`quick`, T19→`visual-engineering`, T20→`visual-engineering`
- **Wave 3**: 15 — T21→`deep`, T22→`deep`, T23→`deep`, T24→`deep`, T25→`deep`, T26→`deep`, T27→`deep`, T28→`deep`, T29→`deep`, T30→`unspecified-high`, T31→`unspecified-high`, T32→`quick`, T33→`quick`, T34→`visual-engineering`, T35→`visual-engineering`
- **Wave 4**: 10 — T36→`unspecified-high`, T37→`quick`, T38→`quick`, T39→`visual-engineering`, T40→`visual-engineering`, T41→`visual-engineering`, T42→`visual-engineering`, T43→`visual-engineering`, T44→`unspecified-high`, T45→`quick`
- **Wave 5**: 6 — T46→`unspecified-high`, T47→`unspecified-high`, T48→`unspecified-high`, T49→`visual-engineering`, T50→`visual-engineering`, T51→`unspecified-high`
- **FINAL**: 4 — F1→`oracle`, F2→`unspecified-high`, F3→`unspecified-high`, F4→`deep`

---

## TODOs

> Implementation + Test = ONE Task. Never separate.
> EVERY task MUST have: Recommended Agent Profile + Parallelization info + QA Scenarios.
> **A task WITHOUT QA Scenarios is INCOMPLETE. No exceptions.**

- [x] 1. Clean repo — delete committed junk files, update .gitignore

  **What to do**:
  - Delete all 9 `timber-api/debug-scrape*.js` files
  - Delete `timber-api/server.log`
  - Delete `timber-api/timber.db`
  - Update `timber-api/.gitignore` to ignore `*.log`, `*.db`, `debug-*`
  - Create root `.gitignore` with `node_modules/`, `dist/`, `.env`, `.DS_Store`, `*.log`, `*.db`
  - Run `git rm --cached` on any tracked files that should be ignored
  - Verify with `git status` that no binary/junk files remain tracked

  **Must NOT do**:
  - Do NOT delete `TimberScale/PHASE2_PLAN.md` — it contains valuable design notes
  - Do NOT touch any source code in `src/`

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Straightforward file deletion and .gitignore updates — low complexity, no design decisions
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed — pure file operations

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T2, T3, T4, T5, T6, T7, T8, T9, T10)
  - **Blocks**: None
  - **Blocked By**: None

  **References**:
  - `timber-api/` directory listing (from explore) — Contains 9 debug-scrape*.js, server.log, timber.db
  - `timber-api/.gitignore` — Existing gitignore (may be missing entries)

  **Acceptance Criteria**:
  - [ ] All 9 debug-scrape*.js files deleted from `timber-api/`
  - [ ] `timber-api/server.log` deleted
  - [ ] `timber-api/timber.db` deleted
  - [ ] `timber-api/.gitignore` contains `*.log`, `*.db`, `debug-*`
  - [ ] Root `.gitignore` exists with `node_modules/`, `dist/`, `.env`, `.DS_Store`, `*.log`, `*.db`
  - [ ] `git status` shows no binary/junk files tracked

  **QA Scenarios**:
  ```
  Scenario: Verify clean git status after cleanup
    Tool: Bash
    Preconditions: Repo has been cleaned, .gitignore updated, files `git rm --cached`
    Steps:
      1. Run: git status
      2. Run: git ls-files | grep -E '(debug-scrape|\.log$|\.db$)'
      3. Assert: grep returns zero results
    Expected Result: No debug-scrape*.js, *.log, or *.db files in git tracking
    Failure Indicators: Any debug-scrape file, .log, or .db appears in git ls-files output
    Evidence: .sisyphus/evidence/task-1-clean-status.txt

  Scenario: Verify .gitignore patterns work
    Tool: Bash
    Preconditions: Clean repo state
    Steps:
      1. Run: touch timber-api/test-file.log timber-api/test-file.db timber-api/debug-test.js
      2. Run: git status
      3. Assert: git status does NOT show test-file.log, test-file.db, or debug-test.js as untracked
      4. Run: rm timber-api/test-file.log timber-api/test-file.db timber-api/debug-test.js
    Expected Result: Ignored files do not appear in git status
    Evidence: .sisyphus/evidence/task-1-gitignore-test.txt
  ```

  **Commit**: YES (groups with T2-T8 in Wave 1)
  - Message: `chore: clean repo - delete debug scrapers, logs, DBs; update gitignore`
  - Files: `timber-api/.gitignore`, `.gitignore`, deleted files

- [x] 2. Create pnpm workspace root — pnpm-workspace.yaml, .npmrc, turbo.json, base tsconfig

  **What to do**:
  - Create root `pnpm-workspace.yaml` with packages: `['packages/*', 'apps/*']`
  - Create root `.npmrc` with `shamefully-hoist=true`, `strict-peer-dependencies=false`
  - Create root `turbo.json` with build, lint, type-check, test pipelines
  - Create root `tsconfig.base.json` with shared compiler options (strict, ESNext, paths)
  - Create root `package.json` with workspace scripts: `lint`, `type-check`, `test`, `build`, `dev`
  - Install workspace-level dev deps: `turbo`, `typescript`

  **Must NOT do**:
  - Do NOT delete existing package.json files in timber-api or TimberScale
  - Do NOT set up Rush or Nx — pnpm + Turborepo only

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Standard monorepo config files with well-known patterns — low complexity
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed — config file creation

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1, T3, T4, T5, T6, T7, T8, T9, T10)
  - **Blocks**: T3, T4, T5, T6, T11, T13, T16, T18, T30
  - **Blocked By**: None

  **References**:
  - Turborepo docs: `https://turbo.build/repo/docs` — pipeline configuration reference
  - pnpm docs: `https://pnpm.io/workspaces` — workspace configuration

  **Acceptance Criteria**:
  - [ ] `pnpm-workspace.yaml` exists at root with correct package globs
  - [ ] `.npmrc` exists at root
  - [ ] `turbo.json` exists with build/lint/type-check/test pipelines
  - [ ] `tsconfig.base.json` exists with strict mode
  - [ ] Root `package.json` exists with workspace scripts
  - [ ] `pnpm install` succeeds from root

  **QA Scenarios**:
  ```
  Scenario: Verify pnpm workspace is recognized
    Tool: Bash
    Preconditions: All config files created
    Steps:
      1. Run: pnpm install
      2. Assert: exit code 0
      3. Run: pnpm list --depth=0 --recursive
      4. Assert: output shows packages and apps directories
    Expected Result: pnpm recognizes all workspace members
    Evidence: .sisyphus/evidence/task-2-workspace-recognized.txt

  Scenario: Verify turbo pipelines registered
    Tool: Bash
    Preconditions: turbo.json created
    Steps:
      1. Run: pnpm turbo run build --dry-run
      2. Assert: output shows build pipeline cache configuration
      3. Assert: exit code 0
    Expected Result: Turbo dry-run parses turbo.json without errors
    Evidence: .sisyphus/evidence/task-2-turbo-dry-run.txt
  ```

  **Commit**: YES (groups with T1, T3-T8 in Wave 1)
  - Message: `chore: set up pnpm workspace with Turborepo`
  - Files: `pnpm-workspace.yaml`, `.npmrc`, `turbo.json`, `tsconfig.base.json`, `package.json`

- [x] 3. Move timber-api → apps/api

  **What to do**:
  - Move `timber-api/` → `apps/api/` (keep all files intact)
  - Update `apps/api/package.json` name to `@carpenters-mate/api`
  - Update `apps/api/tsconfig.json` to extend `../../tsconfig.base.json`
  - Add `apps/api/tsconfig.json` paths to reference workspace packages
  - Verify NestJS build still works after the move
  - Run `pnpm install` from root after moving

  **Must NOT do**:
  - Do NOT change any source code — only paths and package name
  - Do NOT change the NestJS configuration (nest-cli.json stays)

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: File move + package.json/tsconfig updates — mechanical, no logic changes
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1, T2, T4, T5, T6, T7, T8, T9, T10)
  - **Blocks**: T37
  - **Blocked By**: T2

  **References**:
  - `timber-api/package.json` — Current package name and scripts
  - `timber-api/tsconfig.json` — Current TS configuration to update extends
  - `timber-api/nest-cli.json` — NestJS CLI config (must still work after move)

  **Acceptance Criteria**:
  - [ ] `apps/api/` exists with all original timber-api files
  - [ ] `apps/api/package.json` name is `@carpenters-mate/api`
  - [ ] `apps/api/tsconfig.json` extends `../../tsconfig.base.json`
  - [ ] `pnpm install` succeeds and `apps/api/node_modules` is populated
  - [ ] `pnpm --filter @carpenters-mate/api build` succeeds (NestJS build)

  **QA Scenarios**:
  ```
  Scenario: Verify NestJS build works after move
    Tool: Bash
    Preconditions: pnpm install completed
    Steps:
      1. Run: pnpm --filter @carpenters-mate/api build
      2. Assert: exit code 0
      3. Run: ls apps/api/dist/main.js
      4. Assert: file exists
    Expected Result: NestJS app compiles and outputs dist/
    Failure Indicators: Build errors, missing dist/, import path errors
    Evidence: .sisyphus/evidence/task-3-nest-build.txt

  Scenario: Verify original directory no longer exists
    Tool: Bash
    Preconditions: Move completed
    Steps:
      1. Run: ls timber-api 2>&1
      2. Assert: returns "No such file or directory"
    Expected Result: timber-api/ is gone
    Evidence: .sisyphus/evidence/task-3-old-dir-gone.txt
  ```

  **Commit**: YES (groups with T1-T2, T4-T8 in Wave 1)
  - Message: `chore: move timber-api to apps/api with workspace config`
  - Files: `apps/api/` (renamed from timber-api/)

- [x] 4. Move TimberScale → apps/mobile

  **What to do**:
  - Move `TimberScale/` → `apps/mobile/` (keep all files intact)
  - Update `apps/mobile/package.json` name to `@carpenters-mate/mobile`
  - Update `apps/mobile/tsconfig.json` to extend `../../tsconfig.base.json`
  - Add `apps/mobile/tsconfig.json` paths to reference workspace packages
  - Verify Expo build still works after the move
  - Run `pnpm install` from root after moving

  **Must NOT do**:
  - Do NOT change any source code — only paths and package name
  - Do NOT change `app.json` or Expo configuration

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: File move + package.json/tsconfig updates — mechanical, no logic changes
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1, T2, T3, T5, T6, T7, T8, T9, T10)
  - **Blocks**: T36
  - **Blocked By**: T2

  **References**:
  - `TimberScale/package.json` — Current package name and scripts
  - `TimberScale/tsconfig.json` — Current TS configuration to update extends
  - `TimberScale/app.json` — Expo config (must still work after move)

  **Acceptance Criteria**:
  - [ ] `apps/mobile/` exists with all original TimberScale files
  - [ ] `apps/mobile/package.json` name is `@carpenters-mate/mobile`
  - [ ] `apps/mobile/tsconfig.json` extends `../../tsconfig.base.json`
  - [ ] `pnpm install` succeeds and `apps/mobile/node_modules` is populated
  - [ ] `pnpm --filter @carpenters-mate/mobile tsc --noEmit` passes

  **QA Scenarios**:
  ```
  Scenario: Verify Expo TypeScript compilation works after move
    Tool: Bash
    Preconditions: pnpm install completed
    Steps:
      1. Run: pnpm --filter @carpenters-mate/mobile exec tsc --noEmit
      2. Assert: exit code 0
    Expected Result: TypeScript compiles without errors
    Failure Indicators: TS errors, import path errors
    Evidence: .sisyphus/evidence/task-4-expo-tsc.txt

  Scenario: Verify original directory no longer exists
    Tool: Bash
    Preconditions: Move completed
    Steps:
      1. Run: ls TimberScale 2>&1
      2. Assert: returns "No such file or directory"
    Expected Result: TimberScale/ is gone
    Evidence: .sisyphus/evidence/task-4-old-dir-gone.txt
  ```

  **Commit**: YES (groups with T1-T3, T5-T8 in Wave 1)
  - Message: `chore: move TimberScale to apps/mobile with workspace config`
  - Files: `apps/mobile/` (renamed from TimberScale/)

- [x] 5. Extract shared types → packages/shared-types

  **What to do**:
  - Create `packages/shared-types/` with `package.json` (name: `@carpenters-mate/shared-types`, main: `./src/index.ts`)
  - Copy all types from `apps/mobile/src/types/index.ts` into `packages/shared-types/src/`
  - Split into logical files: `cut-list.ts`, `template.ts`, `pricing.ts`, `materials.ts`, `geometry.ts`, `index.ts` (barrel re-export)
  - Add `WoodSpecies`, `PartCategory`, `SheetMaterial`, `SolidMaterial`, `CutPart`, `GlassResult`, `WeightResult`, `BaseTemplate`, `TemplateInput`, `TemplateSelect`, `BuildResult`, `TimberPrice` (from API entity)
  - Add `TimberPrice` interface matching the API response shape
  - Add `ScrapeHealth` interface for health endpoint
  - Set up Jest in `packages/shared-types` — test that types are importable and compile
  - Set up `tsconfig.json` extending `../../tsconfig.base.json`

  **Must NOT do**:
  - Do NOT change any type names or shapes — extract exactly as-is, then add missing types
  - Do NOT add runtime logic — this is a types-only package initially

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Requires understanding existing type relationships across API and app, careful extraction without breaking either side
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1, T2, T3, T4, T6, T7, T8, T9, T10)
  - **Blocks**: T12, T17, T18, T37, T46
  - **Blocked By**: T2

  **References**:
  - `apps/mobile/src/types/index.ts` — Source of truth for CutPart, BuildResult, BaseTemplate, etc.
  - `apps/api/src/timber/timber.entity.ts` — TimberEntity columns (become TimberPrice interface)
  - `apps/api/src/timber/dto/create-timber.dto.ts` — DTO shape

  **Acceptance Criteria**:
  - [ ] `packages/shared-types/package.json` exists with correct name and exports
  - [ ] All types from mobile `types/index.ts` are present in shared-types
  - [ ] `TimberPrice` interface exists (id, category, type, size, price, priceUnit, productUrl, quickCode, isAvailable, createdAt, updatedAt)
  - [ ] `ScrapeHealth` interface exists (status, lastScrape, categoryCounts)
  - [ ] Barrel `index.ts` re-exports everything
  - [ ] `pnpm --filter @carpenters-mate/shared-types test` passes (type importability test)

  **QA Scenarios**:
  ```
  Scenario: Verify shared types are importable in a TS project
    Tool: Bash
    Preconditions: Package created and built
    Steps:
      1. Create temp test file: echo "import { CutPart, BuildResult, TimberPrice } from '@carpenters-mate/shared-types';" > /tmp/test-shared-types.ts
      2. Run: npx tsc --noEmit --esModuleInterop /tmp/test-shared-types.ts
      3. Assert: exit code 0 (no type errors)
    Expected Result: All key types import without errors
    Evidence: .sisyphus/evidence/task-5-importable.txt

  Scenario: Verify no duplicate types between packages
    Tool: Bash
    Preconditions: Both apps still have source types
    Steps:
      1. After Wave 4 migration, verify apps import from shared-types via grep
      2. Run: grep -r "from.*shared-types" apps/api/src apps/mobile/src | wc -l
      3. Assert: count > 0 (shared types are referenced)
    Expected Result: Apps consume shared types package
    Evidence: .sisyphus/evidence/task-5-shared-usage.txt
  ```

  **Commit**: YES (groups with T1-T4, T6-T8 in Wave 1)
  - Message: `feat: extract shared types to packages/shared-types`
  - Files: `packages/shared-types/`

- [x] 6. Set up GitHub Actions CI — lint, type-check, test matrix

  **What to do**:
  - Create `.github/workflows/ci.yml`
  - Trigger: push to any branch, PR to main
  - Install pnpm with `pnpm/action-setup`
  - Cache: pnpm store + turbo cache
  - Jobs (run in parallel):
    - `lint`: `pnpm lint` (ESLint across all workspaces)
    - `type-check`: `pnpm type-check` (tsc --noEmit across all workspaces)
    - `test`: `pnpm test` (Jest across all workspaces) with coverage report
  - Add status badge to root README

  **Must NOT do**:
  - Do NOT add deploy job — Railway auto-deploys from main
  - Do NOT add E2E or integration test jobs

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Standard CI workflow file with well-known patterns
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1, T2, T3, T4, T5, T7, T8, T9, T10)
  - **Blocks**: None (validates all future work)
  - **Blocked By**: T2

  **References**:
  - pnpm action setup: `https://github.com/pnpm/action-setup` — CI configuration
  - Turborepo docs: `https://turbo.build/repo/docs/ci/github-actions` — CI caching pattern

  **Acceptance Criteria**:
  - [ ] `.github/workflows/ci.yml` exists
  - [ ] Workflow has `lint`, `type-check`, `test` jobs
  - [ ] pnpm cache + turbo cache configured
  - [ ] Status badge in README links to CI workflow

  **QA Scenarios**:
  ```
  Scenario: Validate CI config syntax
    Tool: Bash
    Preconditions: .github/workflows/ci.yml created
    Steps:
      1. Run: cat .github/workflows/ci.yml | python3 -c "import sys,yaml; yaml.safe_load(sys.stdin)" 2>&1
      2. Assert: no YAML parse errors
    Expected Result: YAML parses without errors
    Failure Indicators: YAML parse error output
    Evidence: .sisyphus/evidence/task-6-ci-yaml-valid.txt

  Scenario: Verify CI jobs match workspace scripts
    Tool: Bash
    Preconditions: CI file and root package.json both exist
    Steps:
      1. Run: cat package.json | python3 -c "import sys,json; scripts=json.load(sys.stdin).get('scripts',{}); print('\n'.join(scripts.keys()))"
      2. Assert: lint, type-check, test are all present in scripts
    Expected Result: CI job names match workspace script names
    Evidence: .sisyphus/evidence/task-6-ci-scripts-match.txt
  ```

  **Commit**: YES (groups with T1-T5, T7-T8 in Wave 1)
  - Message: `ci: add GitHub Actions workflow for lint, type-check, test`
  - Files: `.github/workflows/ci.yml`, `README.md`

- [x] 7. Write project README (replacing Nest boilerplate)

  **What to do**:
  - Rewrite root `README.md` with project overview: what Carpenter's Mate is, architecture diagram (text-based), tech stack, getting started (pnpm install, pnpm dev)
  - Include: workspace structure (`packages/`, `apps/`), CI badge, deployment info (Railway)
  - Remove all NestJS branding/logos — this is Carpenter's Mate, not a Nest starter

  **Must NOT do**:
  - Do NOT write API documentation in README — keep it concise (API docs go in apps/api/README.md)
  - Do NOT include emoji-heavy or AI-generic language

  **Recommended Agent Profile**:
  - **Category**: `writing`
    - Reason: Documentation writing with technical accuracy
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1-T6, T8-T10)
  - **Blocks**: None
  - **Blocked By**: None

  **References**:
  - `PHASE2_PLAN.md` — Contains project context and goals
  - `apps/mobile/src/types/index.ts` — Domain model to describe in README
  - Existing root `README.md` (timber-api/README.md) — Nest boilerplate to replace

  **Acceptance Criteria**:
  - [ ] Root `README.md` describes Carpenter's Mate project (not NestJS)
  - [ ] Contains: project overview, workspace structure, tech stack, getting started, deployment
  - [ ] Contains: CI status badge
  - [ ] No NestJS logos, Mau deployment references, or boilerplate Support/Resources sections

  **QA Scenarios**:
  ```
  Scenario: Verify README is informative and non-boilerplate
    Tool: Bash
    Preconditions: README written
    Steps:
      1. Run: grep -c "Nest" README.md
      2. Assert: count is 0 or only in tech stack mention ("NestJS" as framework name)
      3. Run: grep -c "pnpm" README.md
      4. Assert: count >= 1 (getting started uses pnpm)
    Expected Result: README describes the actual project, not NestJS boilerplate
    Evidence: .sisyphus/evidence/task-7-readme-content.txt
  ```

  **Commit**: YES (groups with T1-T6, T8 in Wave 1)
  - Message: `docs: write project README with architecture and getting started`
  - Files: `README.md`

- [x] 8. Write apps/api README

  **What to do**:
  - Create `apps/api/README.md` with API-specific documentation:
    - Endpoints: GET/POST `/api/timber`, GET `/api/timber/categories`, GET `/api/health/scrape`
    - Auth: `x-api-key` header required
    - Rate limiting: 100 req/min per IP
    - Scraper: daily cron at 1AM, source URLs, cheerio + Puppeteer fallback
    - Setup: `pnpm --filter @carpenters-mate/api dev`, requires Postgres connection
  - Delete the existing Nest boilerplate README in `apps/api/` (originally from timber-api/)

  **Must NOT do**:
  - Do NOT duplicate content from root README
  - Do NOT include NestJS boilerplate badges or community links

  **Recommended Agent Profile**:
  - **Category**: `writing`
    - Reason: API documentation
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1-T7, T9-T10)
  - **Blocks**: None
  - **Blocked By**: None

  **References**:
  - `apps/api/src/timber/timber.controller.ts` — Actual endpoint routes
  - `apps/api/src/timber/timber.service.ts` — Scraper locations and cron schedule
  - `PHASE2_PLAN.md` — Data source documentation

  **Acceptance Criteria**:
  - [ ] `apps/api/README.md` exists
  - [ ] Documents all API endpoints
  - [ ] Documents auth mechanism
  - [ ] Documents rate limiting
  - [ ] Documents scraper schedule and sources
  - [ ] Contains setup instructions

  **QA Scenarios**:
  ```
  Scenario: Verify API README covers all endpoints
    Tool: Bash
    Preconditions: README written, controller exists
    Steps:
      1. Run: grep "@Get\|@Post" apps/api/src/timber/timber.controller.ts
      2. Compare grep output with README endpoints section
      3. Assert: each decorator has a corresponding endpoint documented
    Expected Result: All controller routes documented in README
    Evidence: .sisyphus/evidence/task-8-api-readme-coverage.txt
  ```

  **Commit**: YES (groups with T1-T7 in Wave 1)
  - Message: `docs: add API-specific README with endpoint documentation`
  - Files: `apps/api/README.md`

- [x] 9. [DESIGNER] Create design tokens — colors, spacing, typography, radii, shadows

  **What to do**:
  - Create a design token specification document (saved as a markdown reference in the codebase):
    - **Color palette**: Primary (brand/action), Secondary, Neutral (surface, border, text), Semantic (success, warning, error, info) — with light mode values
    - **Spacing scale**: 4px base grid → xs(4), sm(8), md(16), lg(24), xl(32), 2xl(48), 3xl(64)
    - **Typography scale**: Font family (system sans-serif for UI, monospace for dimensions), weights (400, 500, 600, 700), sizes (12, 14, 16, 18, 20, 24, 32, 48px), line heights
    - **Border radii**: none(0), sm(4), md(8), lg(12), xl(16), full(9999)
    - **Shadows/elevation**: none, sm, md, lg (for cards, modals)
    - **Component-level tokens**: button-height, input-height, icon-size-sm/md/lg, card-padding
  - Rationale for each token documented (why this value?)
  - Output: `packages/shared-types/src/design-tokens.ts` with TypeScript types for the token schema

  **Must NOT do**:
  - Do NOT implement in code — this is token definition/spec only
  - Do NOT add dark mode tokens yet — light mode only for v2

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Design system foundations — requires visual design expertise for palette, scale, and proportion decisions
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Design token specification and visual system creation
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1-T8, T10)
  - **Blocks**: T10, T19, T38
  - **Blocked By**: None

  **References**:
  - `apps/mobile/src/theme.ts` — Current 47-line theme (to understand what exists and needs expansion)
  - `apps/mobile/src/screens/EditorScreen.tsx` — Current styling patterns to align with
  - `apps/mobile/src/screens/ResultScreen.tsx` — Current result display styling

  **Acceptance Criteria**:
  - [ ] Token specification document exists with all 5 categories (color, spacing, typography, radii, shadows)
  - [ ] Each token has a name, value, and rationale
  - [ ] Spacing follows 4px base grid
  - [ ] Color palette includes primary, secondary, neutral, and semantic scales
  - [ ] `packages/shared-types/src/design-tokens.ts` exports typed token constants
  - [ ] Token file compiles: `pnpm --filter @carpenters-mate/shared-types tsc --noEmit`

  **QA Scenarios**:
  ```
  Scenario: Verify token file has complete color palette
    Tool: Bash
    Preconditions: Token file created
    Steps:
      1. Run: grep -E "color|Color" packages/shared-types/src/design-tokens.ts | wc -l
      2. Assert: count >= 20 (substantial color tokens)
    Expected Result: Rich color palette with semantic categories
    Evidence: .sisyphus/evidence/task-9-token-colors.txt

  Scenario: Verify spacing follows 4px grid
    Tool: Bash
    Preconditions: Token file created
    Steps:
      1. Run: grep "spacing\|Spacing" packages/shared-types/src/design-tokens.ts
      2. Assert: all numeric spacing values are multiples of 4
    Expected Result: Consistent 4px grid alignment
    Evidence: .sisyphus/evidence/task-9-token-spacing.txt
  ```

  **Commit**: YES (groups with T10 in Wave 1, after T1-T8)
  - Message: `design: create design token specification and TypeScript types`
  - Files: `packages/shared-types/src/design-tokens.ts`, design spec document

- [x] 10. [DESIGNER] Design token-code mapping — theme.ts structure

  **What to do**:
  - Design how tokens map to React Native `StyleSheet` patterns:
    - Define a `Theme` interface with all token categories as sub-objects
    - Create a `createTheme()` function that returns a frozen theme object
    - Design the pattern for consuming tokens: `theme.colors.primary`, `theme.spacing.md`, etc.
    - Create `useTheme()` hook specification (simple context or direct import)
  - Output: `apps/mobile/src/theme.ts` interface spec (NOT full implementation — that's T38)

  **Must NOT do**:
  - Do NOT implement the full theme values — this is interface and architecture design
  - Do NOT wire to components yet

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Theme architecture for React Native — requires understanding of StyleSheet API and token consumption patterns
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Component-level design system architecture
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1-T9)
  - **Blocks**: T38
  - **Blocked By**: T9

  **References**:
  - `apps/mobile/src/theme.ts` — Current theme implementation to understand existing patterns
  - T9 output: `packages/shared-types/src/design-tokens.ts` — Token definitions
  - React Native docs: `https://reactnative.dev/docs/stylesheet` — StyleSheet.create API

  **Acceptance Criteria**:
  - [ ] `Theme` TypeScript interface defined with colors, spacing, typography, radii, shadows
  - [ ] `createTheme()` function signature defined
  - [ ] `useTheme()` hook interface defined
  - [ ] All token values reference T9 token constants (no magic values)
  - [ ] Spec file compiles: `pnpm --filter @carpenters-mate/mobile exec tsc --noEmit`

  **QA Scenarios**:
  ```
  Scenario: Verify theme interface matches token schema
    Tool: Bash
    Preconditions: Theme spec created, tokens from T9 exist
    Steps:
      1. Run: grep "import.*design-tokens" apps/mobile/src/theme.ts
      2. Assert: theme file imports from shared-types/design-tokens
      3. Assert: exit code 0 (import resolves)
    Expected Result: Theme consumes design tokens from shared package
    Evidence: .sisyphus/evidence/task-10-theme-imports.txt

  Scenario: Verify Theme interface is comprehensive
    Tool: Bash
    Preconditions: Theme spec created
    Steps:
      1. Run: grep -E "colors|spacing|typography|radii|shadows" apps/mobile/src/theme.ts | wc -l
      2. Assert: count >= 5 (all categories present)
    Expected Result: All 5 token categories in Theme interface
    Evidence: .sisyphus/evidence/task-10-theme-categories.txt
  ```

  **Commit**: YES (groups with T9 in Wave 1)
  - Message: `design: define theme interface and token consumption architecture`
  - Files: `apps/mobile/src/theme.ts`

- [x] 11. Configure Railway Postgres + connection string

  **What to do**:
  - Create Postgres database on Railway (can be done via Railway CLI or dashboard)
  - Generate `DATABASE_URL` connection string
  - Create `apps/api/.env` (local dev) with `DATABASE_URL`
  - Create `apps/api/.env.example` with placeholder (no real credentials committed)
  - Add TypeORM Postgres driver: install `pg` package in `apps/api`
  - Verify connection: `pnpm --filter @carpenters-mate/api exec ts-node -e "import { DataSource } from 'typeorm'; ..."`
  - Update `apps/api/.gitignore` to ensure `.env` is not committed

  **Must NOT do**:
  - Do NOT commit `.env` file or real credentials
  - Do NOT remove SQLite config yet — keep it for local dev fallback option

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Database provisioning + connection string configuration — straightforward setup
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with T12-T15, T16, T17, T18, T19, T20)
  - **Blocks**: T12
  - **Blocked By**: T2

  **References**:
  - Railway docs: `https://docs.railway.com/databases/postgresql` — Provisioning and connection
  - `apps/api/src/app.module.ts` — Current TypeORM config to understand existing setup
  - TypeORM docs: `https://typeorm.io/data-source-options` — Postgres connection options

  **Acceptance Criteria**:
  - [ ] Postgres database provisioned on Railway
  - [ ] `apps/api/.env` contains `DATABASE_URL` (not committed)
  - [ ] `apps/api/.env.example` exists with `DATABASE_URL=postgresql://user:password@host:5432/db`
  - [ ] `pg` package installed in `apps/api`
  - [ ] Test connection script returns success
  - [ ] `.gitignore` blocks `.env` from being committed

  **QA Scenarios**:
  ```
  Scenario: Verify .env is git-ignored
    Tool: Bash
    Preconditions: .env created, .gitignore updated
    Steps:
      1. Run: git check-ignore apps/api/.env
      2. Assert: exit code 0 (file is ignored)
    Expected Result: .env is excluded from git tracking
    Evidence: .sisyphus/evidence/task-11-env-ignored.txt

  Scenario: Verify Postgres driver installed
    Tool: Bash
    Preconditions: pg installed
    Steps:
      1. Run: ls apps/api/node_modules/pg/package.json
      2. Assert: file exists
    Expected Result: pg driver is available
    Evidence: .sisyphus/evidence/task-11-pg-installed.txt
  ```

  **Commit**: YES (groups with T12 in Wave 2)
  - Message: `chore: configure Railway Postgres connection`
  - Files: `apps/api/.env.example`, `apps/api/package.json`, `apps/api/.gitignore`

- [x] 12. Migrate TypeORM config from SQLite → Postgres

  **What to do**:
  - Update `apps/api/src/app.module.ts`: TypeORM `DataSourceOptions` from `sqlite` → `postgres`
  - Change `type: "sqlite"` → `type: "postgres"`, `database` → `url: process.env.DATABASE_URL`
  - Enable `synchronize: true` for dev (safe since this is scraper data, not user data)
  - Enable `ssl` option for Railway Postgres (rejectUnauthorized: false for cloud)
  - Update `timber.entity.ts` if needed: Postgres column types (SQLite auto-increment → Postgres SERIAL, boolean → boolean)
  - Verify: `pnpm --filter @carpenters-mate/api build` compiles
  - Verify: app starts and connects to Postgres (timber table auto-created)
  - Remove `sqlite3` dependency from `apps/api/package.json` — add `pg` if not already from T11

  **Must NOT do**:
  - Do NOT delete SQLite migration files — keep for reference
  - Do NOT change entity column definitions beyond what Postgres needs

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Requires understanding of TypeORM dialect differences and PostgreSQL-specific configuration
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (wait for T11 + T5)
  - **Parallel Group**: Wave 2 (with T13-T15, T16, T17, T18, T19, T20) — runs in parallel after T11 completes
  - **Blocks**: T14, T31, T32, T48
  - **Blocked By**: T5, T11

  **References**:
  - `apps/api/src/app.module.ts` — Current TypeORM `forRoot()` config
  - `apps/api/src/timber/timber.entity.ts` — Entity column definitions
  - TypeORM docs: `https://typeorm.io/data-source-options#postgres--cockroachdb-data-source-options` — Postgres options
  - Railway docs: `https://docs.railway.com/databases/postgresql#connecting` — SSL requirements

  **Acceptance Criteria**:
  - [ ] `apps/api/src/app.module.ts` uses `type: "postgres"` with `DATABASE_URL`
  - [ ] SSL configured for Railway Postgres
  - [ ] `sqlite3` removed from dependencies, `pg` present
  - [ ] `pnpm --filter @carpenters-mate/api build` succeeds
  - [ ] App starts, connects to Postgres, timber table autocreated
  - [ ] Existing scraped data loadable via `findAll()` query

  **QA Scenarios**:
  ```
  Scenario: Verify Postgres connection and table creation
    Tool: Bash
    Preconditions: DATABASE_URL set, Postgres running
    Steps:
      1. Start API briefly: pnpm --filter @carpenters-mate/api start &
      2. Wait 3 seconds
      3. Run: psql $DATABASE_URL -c "\dt"
      4. Assert: output shows "timber" table
      5. Kill API process
    Expected Result: App connects and creates timber table automatically
    Evidence: .sisyphus/evidence/task-12-postgres-table.txt

  Scenario: Verify SQLite driver removed
    Tool: Bash
    Preconditions: Package migration done
    Steps:
      1. Run: grep sqlite3 apps/api/package.json
      2. Assert: no matches (sqlite3 removed)
    Expected Result: SQLite is gone, PostgreSQL is the only DB
    Evidence: .sisyphus/evidence/task-12-no-sqlite.txt
  ```

  **Commit**: YES (groups with T11 in Wave 2)
  - Message: `refactor: migrate TypeORM from SQLite to PostgreSQL`
  - Files: `apps/api/src/app.module.ts`, `apps/api/src/timber/timber.entity.ts`, `apps/api/package.json`

- [x] 13. Refactor scraper to cheerio-first with Puppeteer fallback

  **What to do**:
  - Create `apps/api/src/scraper/scraper.module.ts` (new NestJS module)
  - Implement `CheerioScraper` class: uses `axios` to fetch HTML, `cheerio` to parse
  - Extract products using same selector: `.col-xs-3.has-rrp` → title, price, quickCode, size
  - Implement `PuppeteerScraper` class: wraps existing puppeteer logic as fallback
  - Implement `ScraperOrchestrator`: tries cheerio → on failure (no products found) falls back to Puppeteer
  - Log which scraper was used and why fallback triggered
  - Remove direct puppeteer usage from `timber.service.ts` — delegate to orchestrator
  - Add scraper timeout: 30s for cheerio, 60s for puppeteer

  **Must NOT do**:
  - Do NOT remove Puppeteer — keep as fallback
  - Do NOT change the scraped data shape — same `ScrapedProduct` interface
  - Do NOT change the cron schedule

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Refactoring existing scraper with orchestrator pattern — moderate complexity
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with T11, T12, T14, T15, T16, T17, T18, T19, T20)
  - **Blocks**: T14, T33
  - **Blocked By**: T2

  **References**:
  - `apps/api/src/timber/timber.service.ts:50-104` — Current Puppeteer scraper logic to extract/refactor
  - `apps/api/src/timber/timber.service.ts:17-22` — SCRAPE_URLS constant (category → URL mapping)
  - `apps/api/src/timber/timber.entity.ts` — TimberCategory enum
  - Cheerio docs: `https://cheerio.js.org/docs/basics/loading` — HTML parsing API

  **Acceptance Criteria**:
  - [ ] `apps/api/src/scraper/` module exists with orchestrator, cheerio, puppeteer classes
  - [ ] Cheerio scraper extracts same product fields as current Puppeteer scraper
  - [ ] Orchestrator falls back to Puppeteer when cheerio returns 0 products
  - [ ] Log output shows `Scraper: used cheerio` or `Scraper: cheerio failed, falling back to puppeteer`
  - [ ] `timber.service.ts` delegates to orchestrator (no direct puppeteer calls)
  - [ ] `pnpm --filter @carpenters-mate/api build` compiles

  **QA Scenarios**:
  ```
  Scenario: Verify cheerio extracts products from a sample HTML page
    Tool: Bash
    Preconditions: Cheerio scraper implemented
    Steps:
      1. Create a test HTML file with .col-xs-3.has-rrp elements matching Savoy's structure
      2. Run scraper against local file (or mock HTTP)
      3. Assert: extracted product array has length > 0
      4. Assert: each product has type, size, price, productUrl, quickCode
    Expected Result: Cheerio parser extracts correct fields from HTML structure
    Evidence: .sisyphus/evidence/task-13-cheerio-extraction.txt

  Scenario: Verify Puppeteer remains available as fallback
    Tool: Bash
    Preconditions: Both scrapers implemented
    Steps:
      1. Run: grep -r "PuppeteerScraper\|puppeteer" apps/api/src/scraper/ | wc -l
      2. Assert: count >= 3 (class defined, imported, used in orchestrator)
    Expected Result: Puppeteer fallback is wired into orchestrator
    Evidence: .sisyphus/evidence/task-13-puppeteer-fallback.txt
  ```

  **Commit**: YES (groups with T14-T15 in Wave 2)
  - Message: `refactor: cheerio-first scraper with Puppeteer fallback`
  - Files: `apps/api/src/scraper/`, `apps/api/src/timber/timber.module.ts`, `apps/api/src/timber/timber.service.ts`

- [x] 14. Implement transactional upsert in scraper

  **What to do**:
  - Replace `repository.delete({ category })` + `repository.save()` with transactional upsert
  - Use TypeORM's `QueryRunner` or `EntityManager.transaction()`:
    - Begin transaction
    - For each scraped product: try `findOne` by `quickCode` (unique ID per product)
    - If exists: update `price`, `updatedAt`
    - If new: insert
    - Commit transaction
    - On error: rollback — old data is untouched
  - Add `quickCode` uniqueness constraint in entity (if not already)
  - Add `lastScrapedAt` timestamp on each product row (not just updatedAt) — marks when scraper last saw it
  - After successful scrape: mark products NOT seen in this scrape as `isAvailable: false` (soft-delete pattern)
  - Log: `Upserted X products, updated Y, inserted Z, marked N unavailable`

  **Must NOT do**:
  - Do NOT use delete-then-save pattern — data-loss risk
  - Do NOT use raw SQL — use TypeORM's transaction API

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Database transaction safety — requires understanding of TypeORM transactions and atomicity guarantees
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (depends on T13 scraper logic)
  - **Parallel Group**: Wave 2 (with T11, T12, T13, T15, T16, T17, T18, T19, T20) — runs after T13
  - **Blocks**: T15, T33
  - **Blocked By**: T12, T13

  **References**:
  - `apps/api/src/timber/timber.service.ts:106-123` — Current saveTimberProducts method (delete + save)
  - `apps/api/src/timber/timber.entity.ts` — Entity with quickCode, isAvailable fields
  - TypeORM docs: `https://typeorm.io/transactions` — Transaction API

  **Acceptance Criteria**:
  - [ ] Scraper uses `EntityManager.transaction()` for atomic upsert
  - [ ] Upsert by `quickCode` — no products deleted during scrape
  - [ ] Products not in latest scrape are marked `isAvailable: false` (not deleted)
  - [ ] Rollback on error preserves previous data
  - [ ] Log output reports insert/update/unavailable counts
  - [ ] `pnpm --filter @carpenters-mate/api test -- scraper` passes (contract test from T15)

  **QA Scenarios**:
  ```
  Scenario: Verify transaction rollback on error
    Tool: Bash
    Preconditions: Database has existing products
    Steps:
      1. Query DB: count rows before scrape
      2. Trigger scrape with a forced error mid-transaction (e.g., invalid product data)
      3. Query DB: count rows after failed scrape
      4. Assert: row count is unchanged (no partial data)
    Expected Result: Failed scrape does not corrupt existing data
    Evidence: .sisyphus/evidence/task-14-rollback-safety.txt

  Scenario: Verify availability flag updates
    Tool: Bash
    Preconditions: Two products in DB (quickCode A and B), scrape returns only A
    Steps:
      1. Run scrape where only product A is returned
      2. Query: SELECT isAvailable FROM timber WHERE quickCode = 'A'
      3. Assert: returns true
      4. Query: SELECT isAvailable FROM timber WHERE quickCode = 'B'
      5. Assert: returns false
    Expected Result: Unreturned products are soft-deleted (isAvailable: false)
    Evidence: .sisyphus/evidence/task-14-availability-flag.txt
  ```

  **Commit**: YES (groups with T13, T15 in Wave 2)
  - Message: `fix: implement transactional upsert in scraper to prevent data loss`
  - Files: `apps/api/src/timber/timber.service.ts`, `apps/api/src/timber/timber.entity.ts`

- [x] 15. Scraper contract tests — TDD

  **What to do**:
  - Create `apps/api/src/scraper/scraper.contract.spec.ts`
  - **RED phase**: Write failing tests for:
    - `scrapePage()` returns `ScrapedProduct[]` with correct shape
    - Every product has non-empty `type`, `size`, `price > 0`, `productUrl`, `quickCode`
    - Transaction rollback preserves existing data on error
    - Upsert by `quickCode` updates price instead of duplicating
    - `isAvailable` flag set correctly after scrape
    - Scraper timeout at 30s for cheerio, 60s for puppeteer
  - **GREEN phase**: These should already pass from T14 implementation
  - Add Jest mock for HTTP requests (cheerio) and Puppeteer browser
  - Add test fixture: sample Savoy HTML with known products

  **Must NOT do**:
  - Do NOT write integration tests against live Savoy website
  - Do NOT test Puppeteer with real browser launch — mock it

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Contract testing with mocks and transaction verification — moderate complexity
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with T11, T12, T13, T14, T16, T17, T18, T19, T20) — runs after T14
  - **Blocks**: None (validates T13-T14)
  - **Blocked By**: T14

  **References**:
  - `apps/api/test/` — Existing test directory structure and Jest config
  - `apps/api/src/timber/timber.service.ts:50-104` — scrapePage implementation to test against
  - `apps/api/src/timber/timber.entity.ts` — Entity to verify upsert behavior

  **Acceptance Criteria**:
  - [ ] `scraper.contract.spec.ts` exists with ≥5 test cases
  - [ ] Tests verify: product shape, upsert behavior, rollback safety, availability flag, timeout
  - [ ] Tests use mocked HTTP/Puppeteer (no live calls)
  - [ ] Test fixture HTML has at least 3 products matching Savoy structure
  - [ ] `pnpm --filter @carpenters-mate/api test -- scraper` passes all tests

  **QA Scenarios**:
  ```
  Scenario: Verify contract tests pass against implementation
    Tool: Bash
    Preconditions: T14 implementation complete, contract tests written
    Steps:
      1. Run: pnpm --filter @carpenters-mate/api test -- scraper.contract 2>&1
      2. Assert: exit code 0
      3. Assert: output shows "Tests: N passed, 0 failed"
    Expected Result: All scraper contract tests pass
    Evidence: .sisyphus/evidence/task-15-contract-tests-pass.txt

  Scenario: Verify tests would catch shape regression
    Tool: Bash
    Preconditions: Contract tests exist
    Steps:
      1. Temporarily remove `price` field from test fixture product
      2. Run tests
      3. Assert: at least 1 test FAILS (catches missing field)
      4. Restore fixture
      5. Run tests again
      6. Assert: all pass
    Expected Result: Contract tests detect missing required fields
    Evidence: .sisyphus/evidence/task-15-regression-detection.txt
  ```

  **Commit**: YES (groups with T13-T14 in Wave 2)
  - Message: `test: add scraper contract tests with transaction safety validation`
  - Files: `apps/api/src/scraper/scraper.contract.spec.ts`, test fixtures

- [x] 16. Create geometry-engine package structure

  **What to do**:
  - Create `packages/geometry-engine/` with `package.json` (name: `@carpenters-mate/geometry-engine`)
  - Set up `tsconfig.json` extending `../../tsconfig.base.json`
  - Set up Jest config (jest.config.ts) for TypeScript tests
  - Create directory structure: `src/templates/`, `src/__tests__/`, `src/index.ts` (barrel)
  - Add `jest` and `ts-jest` as devDependencies
  - Add `@carpenters-mate/shared-types` as workspace dependency
  - Create `src/__tests__/setup.ts` with shared test utilities (material density constants, test fixture helpers)
  - Verify: `pnpm --filter @carpenters-mate/geometry-engine test` runs (0 tests, but framework works)

  **Must NOT do**:
  - Do NOT extract geometry code yet — this is scaffolding only
  - Do NOT include any template implementation logic

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Package scaffolding with standard config files
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with T11-T15, T17, T18, T19, T20)
  - **Blocks**: T17, T21-T28
  - **Blocked By**: T2

  **References**:
  - `packages/shared-types/package.json` — Use as template for workspace package structure
  - `apps/mobile/src/utils/geometry.ts` — Source code that will eventually live here
  - Jest docs: `https://jestjs.io/docs/configuration` — TypeScript Jest config

  **Acceptance Criteria**:
  - [ ] `packages/geometry-engine/package.json` exists with correct name and Jest scripts
  - [ ] `tsconfig.json` extends base, compiles TypeScript
  - [ ] Jest config works: `pnpm --filter @carpenters-mate/geometry-engine test` runs without errors
  - [ ] Package imports from `@carpenters-mate/shared-types` successfully
  - [ ] `src/templates/` directory exists (empty, ready for implementations)
  - [ ] `src/__tests__/setup.ts` exists with shared test utilities

  **QA Scenarios**:
  ```
  Scenario: Verify Jest test runner works
    Tool: Bash
    Preconditions: Package scaffolded
    Steps:
      1. Create a trivial test: echo "test('jest works', () => { expect(1+1).toBe(2); });" > src/__tests__/trivial.test.ts
      2. Run: pnpm --filter @carpenters-mate/geometry-engine test
      3. Assert: exit code 0, "Tests: 1 passed"
      4. Remove trivial test
    Expected Result: Jest configured correctly for TypeScript
    Evidence: .sisyphus/evidence/task-16-jest-works.txt

  Scenario: Verify shared types import
    Tool: Bash
    Preconditions: Package set up, shared-types built
    Steps:
      1. Create temp file importing: echo "import { CutPart } from '@carpenters-mate/shared-types';" > src/__tests__/import-test.ts
      2. Run: npx tsc --noEmit src/__tests__/import-test.ts
      3. Assert: no compilation errors
      4. Remove temp file
    Expected Result: geometry-engine can import shared types
    Evidence: .sisyphus/evidence/task-16-shared-import.txt
  ```

  **Commit**: YES (groups with T17 in Wave 2)
  - Message: `chore: scaffold geometry-engine workspace package`
  - Files: `packages/geometry-engine/`

- [x] 17. Define Template.build() interface — TDD

  **What to do**:
  - Create `packages/geometry-engine/src/Template.ts`
  - Define `Template` interface:
    ```typescript
    interface Template {
      readonly id: string;
      readonly name: string;
      readonly description: string;
      readonly inputs: TemplateInput[];
      readonly selects?: TemplateSelect[];
      readonly defaults: Record<string, number>;
      build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult;
    }
    ```
  - **RED phase**: Write failing tests for `Template` contract:
    - `build()` returns `BuildResult` with all required fields (cutList, glass, weights)
    - `cutList` array is non-empty for valid inputs
    - `weights.totalWeight > 0` for valid inputs
    - `glass` has positive `height`, `width`, `thickness`
    - Throws on invalid inputs (negative dimension, missing required input)
  - Create a `MockTemplate` that implements the interface for contract test
  - **GREEN phase**: MockTemplate passes all contract tests
  - Export `Template` interface from package barrel

  **Must NOT do**:
  - Do NOT implement any real template logic — this is interface + contract definition only

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Core architecture decision — the Template interface is the contract all geometry engines must satisfy; requires thoughtful API design
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with T11-T16, T18, T19, T20)
  - **Blocks**: T21-T28
  - **Blocked By**: T5, T16

  **References**:
  - `packages/shared-types/src/index.ts` — TemplateInput, TemplateSelect, BuildResult, CutPart, GlassResult, WeightResult types
  - `apps/mobile/src/templates/BoxSashTemplate.ts` — Example BaseTemplate definition to align interface with
  - `apps/mobile/src/utils/geometry.ts:18-21` — Current calculateCutList signature to match

  **Acceptance Criteria**:
  - [ ] `Template` interface defined with `build()` method signature
  - [ ] Contract tests exist: `template.contract.spec.ts` with ≥4 test cases
  - [ ] MockTemplate passes all contract tests
  - [ ] Interface exported from `packages/geometry-engine/src/index.ts`
  - [ ] `pnpm --filter @carpenters-mate/geometry-engine test` passes

  **QA Scenarios**:
  ```
  Scenario: Verify Template interface enforces required fields
    Tool: Bash
    Preconditions: Template interface defined, contract tests exist
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- template.contract
      2. Assert: exit code 0, all tests pass
      3. Assert: tests include validation for BuildResult fields (cutList, glass, weights)
    Expected Result: Template contract is well-defined and testable
    Evidence: .sisyphus/evidence/task-17-template-contract.txt

  Scenario: Verify invalid input throws
    Tool: Bash
    Preconditions: Contract tests exist
    Steps:
      1. Check test file for negative dimension test
      2. Run: pnpm --filter @carpenters-mate/geometry-engine test
      3. Assert: at least one test verifies error on invalid input
    Expected Result: Contract catches invalid inputs
    Evidence: .sisyphus/evidence/task-17-input-validation.txt
  ```

  **Commit**: YES (groups with T16 in Wave 2)
  - Message: `feat: define Template.build() interface with contract tests`
  - Files: `packages/geometry-engine/src/Template.ts`, `packages/geometry-engine/src/__tests__/template.contract.spec.ts`

- [x] 18. Create pricing-engine package structure

  **What to do**:
  - Create `packages/pricing-engine/` with `package.json` (name: `@carpenters-mate/pricing-engine`)
  - Set up `tsconfig.json` extending `../../tsconfig.base.json`
  - Set up Jest config for TypeScript tests
  - Create directory structure: `src/suppliers/`, `src/__tests__/`, `src/index.ts`
  - Add `@carpenters-mate/shared-types` as workspace dependency
  - Create `src/types.ts` with pricing-specific types:
    - `Supplier` interface (id, name, baseUrl)
    - `PricedPart { cutPartId: string; sku: string; unitPrice: number; totalPrice: number; supplier: string; lastVerified: Date }`
    - `PricedBuildResult extends BuildResult { pricedParts: PricedPart[]; totalCost: number }`

  **Must NOT do**:
  - Do NOT implement pricing logic — scaffolding and types only

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Package scaffolding and type definitions
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with T11-T17, T19, T20)
  - **Blocks**: T46, T47
  - **Blocked By**: T2, T5

  **References**:
  - `packages/geometry-engine/package.json` — Package scaffold template
  - `packages/shared-types/src/index.ts` — CutPart, BuildResult, TimberPrice types to extend
  - `PHASE2_PLAN.md` — Pricing calculation logic description

  **Acceptance Criteria**:
  - [ ] `packages/pricing-engine/` scaffolded with package.json, tsconfig, jest config
  - [ ] `src/types.ts` exports `Supplier`, `PricedPart`, `PricedBuildResult` interfaces
  - [ ] Imports from `@carpenters-mate/shared-types` work
  - [ ] `pnpm --filter @carpenters-mate/pricing-engine test` runs (0 tests, but framework works)
  - [ ] TypeScript compiles: `pnpm --filter @carpenters-mate/pricing-engine exec tsc --noEmit`

  **QA Scenarios**:
  ```
  Scenario: Verify pricing types extend shared types
    Tool: Bash
    Preconditions: Types defined
    Steps:
      1. Run: grep "extends BuildResult" packages/pricing-engine/src/types.ts
      2. Assert: match found — PricedBuildResult extends BuildResult
      3. Run: grep "CutPart" packages/pricing-engine/src/types.ts
      4. Assert: match found — PricedPart references CutPart
    Expected Result: Pricing types compose shared types correctly
    Evidence: .sisyphus/evidence/task-18-pricing-types.txt
  ```

  **Commit**: YES (groups with T46-T47 later)
  - Message: `chore: scaffold pricing-engine workspace package`
  - Files: `packages/pricing-engine/`

- [x] 19. [DESIGNER] Design component library — catalog of all components with states

  **What to do**:
  - Design a full component catalog spec document for the mobile app:
    - **Button**: variants (primary, secondary, danger, ghost), sizes (sm, md, lg), states (default, pressed, disabled, loading)
    - **Card**: variants (default, elevated, bordered), content slots (header, body, footer)
    - **InputField**: types (text, number, select), states (default, focused, error, disabled), with label and helper text
    - **DimensionInput**: specialized numeric input for mm/inches with unit toggle and preset suggestions
    - **PriceBadge**: variants (verified, estimated, stale), with last-updated date and supplier name
    - **SectionHeader**: with title, optional action link, optional count badge
    - **TabBar**: horizontal tab bar for Result screen navigation
    - **EmptyState**: icon + title + description + optional CTA
    - **ErrorState**: icon + error message + retry button
    - **LoadingState**: skeleton/spinner variants for cards, lists, full-page
  - For each component: specify props interface (TypeScript), visual spec (spacing, colors, typography), and all visual states
  - Output: a spec document or markdown file cataloging all components

  **Must NOT do**:
  - Do NOT implement code — this is spec/design only

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Full component library design requiring visual consistency, state thinking, and prop API design
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Component library specification and visual system design
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with T11-T18, T20)
  - **Blocks**: T39, T40
  - **Blocked By**: T9

  **References**:
  - `apps/mobile/src/components/TimberPriceCard.tsx` — Existing component pattern to build upon
  - `apps/mobile/src/screens/EditorScreen.tsx` — Current input patterns to improve
  - `apps/mobile/src/screens/ResultScreen.tsx` — Current display patterns
  - T9 output: `packages/shared-types/src/design-tokens.ts` — Token values to reference

  **Acceptance Criteria**:
  - [ ] Component catalog covers all 10 component types listed above
  - [ ] Each component has TypeScript props interface spec
  - [ ] Each component has visual states documented (default, disabled, error, loading, empty)
  - [ ] Component dimensions reference design tokens (spacing, colors, typography)
  - [ ] Spec includes which components are shared vs. screen-specific

  **QA Scenarios**:
  ```
  Scenario: Verify all component types are specified
    Tool: Bash
    Preconditions: Component catalog document exists
    Steps:
      1. Count component sections in spec doc
      2. Assert: >= 10 component types defined
      3. Assert: each has props interface documented
    Expected Result: Complete component catalog
    Evidence: .sisyphus/evidence/task-19-component-catalog.txt
  ```

  **Commit**: YES (groups with T20 in Wave 2)
  - Message: `design: specify component library catalog with all states`
  - Files: component spec document

- [x] 20. [DESIGNER] Design Editor screen layout — wireframe + annotated SVG preview spec

  **What to do**:
  - Design the Editor screen UX:
    - **Layout**: Template selector at top → scrollable inputs section → live annotated SVG preview below (mobile: stacked; tablet: side-by-side)
    - **Template selector**: Segmented control or dropdown to switch between Box Sash, Bookcase, Cabinet, Panel Door
    - **Inputs section**: Grouped by category (Overall Dimensions, Component Dimensions, Defaults/Overrides). Each input: label, current value, +/- stepper, unit
    - **SVG preview**: Shows the joinery piece with dimensions annotated directly on the drawing (height, width, rail widths, stile widths, glass dimensions)
    - **Interactions**: Tap dimension on SVG to edit it; SVG re-renders live as inputs change
    - **Bottom bar**: "Calculate" CTA button → navigates to Result screen
    - **Empty state**: First-load with template not yet selected
  - Output: layout specification with annotated mockup description

  **Must NOT do**:
  - Do NOT implement code — design spec only
  - Do NOT design the Result screen — that's T34

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Complex screen design with SVG annotation UX — requires visual + interaction design expertise
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Screen layout and interaction design
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with T11-T19)
  - **Blocks**: T41
  - **Blocked By**: T9

  **References**:
  - `apps/mobile/src/screens/EditorScreen.tsx` — Current Editor implementation to understand existing UX
  - `apps/mobile/src/templates/BoxSashTemplate.ts` — Template inputs to design input groups for
  - `apps/mobile/src/utils/geometry.ts` — Understand what dimensions drive the SVG preview
  - `apps/mobile/package.json` — react-native-svg is already installed

  **Acceptance Criteria**:
  - [ ] Layout spec covers: template selector, inputs section, SVG preview, bottom bar
  - [ ] Mobile (stacked) and tablet (side-by-side) layouts described
  - [ ] SVG annotation behavior specified (dimension labels, tap-to-edit)
  - [ ] Empty state described (no template selected)
  - [ ] Transition from Editor → Result specified

  **QA Scenarios**:
  ```
  Scenario: Verify layout spec covers all required sections
    Tool: Bash
    Preconditions: Spec document exists
    Steps:
      1. Search spec for "template selector" or equivalent
      2. Search spec for "SVG preview" or "annotated"
      3. Search spec for "tablet" or "side-by-side"
      4. Assert: all 3 found
    Expected Result: Complete Editor layout coverage
    Evidence: .sisyphus/evidence/task-20-editor-spec.txt
  ```

  **Commit**: YES (groups with T19 in Wave 2)
  - Message: `design: specify Editor screen layout with annotated SVG preview`
  - Files: Editor screen spec document

- [ ] 21. BoxSashWindow geometry — RED tests

  **What to do**:
  - Create `packages/geometry-engine/src/templates/BoxSashWindow.spec.ts`
  - **RED phase**: Write comprehensive failing tests covering:
    - Standard window: H=1200, W=900, timberThickness=44 → cut list has expected number of parts
    - Glass dimensions: calculated correctly with rebate depth and clearance
    - Weight calculation: top/bottom sash weights derived from material density (pine=510 kg/m³)
    - Sash height = (H - cillHeight) / 2 + meetingRailOverlap / 2
    - Pulley stile width = weightPocketWidth + timberThickness
    - All dimensions are positive numbers
    - Cut list parts have correct categories (sheet, solid, glass, hardware)
    - Horn length added to stile heights
    - Cill has extra length beyond frame width (+50mm) and slope angle
    - Counterweight per side = total sash weight / 2
  - Use the existing `geometry.ts` as reference for expected values (don't change the math)
  - Create `TestFixtures.standardWindow` with known inputs and expected outputs

  **Must NOT do**:
  - Do NOT implement the Template class — only tests at this stage
  - Do NOT change any existing geometry calculations — tests encode current behavior

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Requires understanding box sash window joinery math — stiles, rails, rebates, glass sizing, weight distribution
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T22-T35)
  - **Blocks**: T22
  - **Blocked By**: T17

  **References**:
  - `apps/mobile/src/utils/geometry.ts:18-210` — Current calculateCutList for BoxSash — expected values
  - `apps/mobile/src/templates/BoxSashTemplate.ts` — Default values for stileWidth, railWidth, etc.
  - `apps/mobile/src/types/index.ts:6-13` — woodSpeciesOptions with density values
  - `apps/mobile/src/types/index.ts:46-51` — WeightResult interface

  **Acceptance Criteria**:
  - [ ] `BoxSashWindow.spec.ts` exists with ≥10 RED (failing) test cases
  - [ ] Tests cover: cut list parts count, glass dimensions, weight calculations, dimensional formulas
  - [ ] Test fixture `standardWindow` has known inputs and documented expected values
  - [ ] All tests FAIL (RED) — `pnpm test` shows failures (no implementation yet)
  - [ ] Test names clearly describe the expected behavior

  **QA Scenarios**:
  ```
  Scenario: Verify all tests are RED before implementation
    Tool: Bash
    Preconditions: Tests written, no BoxSashWindow implementation exists
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- BoxSashWindow
      2. Assert: exit code is NOT 0 (tests fail)
      3. Assert: output shows "N failed, 0 passed"
    Expected Result: All tests fail, confirming RED phase
    Evidence: .sisyphus/evidence/task-21-red-tests.txt
  ```

  **Commit**: YES (groups with T22 in Wave 3)
  - Message: `test(geometry): add RED tests for BoxSashWindow template`
  - Files: `packages/geometry-engine/src/templates/BoxSashWindow.spec.ts`

- [ ] 22. BoxSashWindow geometry — GREEN implementation

  **What to do**:
  - Create `packages/geometry-engine/src/templates/BoxSashWindow.ts`
  - Implement `BoxSashWindow` class implementing `Template` interface from T17
  - **GREEN phase**: Extract the Box Sash logic from `apps/mobile/src/utils/geometry.ts`:
    - Copy `calculateCutList` logic (lines ~18-210) into `build()` method
    - Preserve ALL formulas exactly: sashHeight, sashWidth, glassHeight, glassWidth, frameDepth
    - Preserve all `makePart()` calls — every part ID, name, category, quantity, dimension
    - Calculate `GlassResult` from sash dimensions with rebate depth and clearance
    - Calculate `WeightResult` using wood density × volume for each part
    - Use `woodSpeciesOptions` density values from shared types
  - Add dimension validation: throw if H ≤ 0, W ≤ 0, timberThickness ≤ 0
  - All T21 tests must now pass

  **Must NOT do**:
  - Do NOT change any geometry formulas — copy existing math verbatim
  - Do NOT add new part types or change part IDs

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Extracting 200+ lines of joinery math into a clean class implementation with weight calculations
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (must follow T21 — RED→GREEN pair)
  - **Parallel Group**: Wave 3 (with T21, T23-T35) — runs after T21
  - **Blocks**: T29
  - **Blocked By**: T21

  **References**:
  - `apps/mobile/src/utils/geometry.ts:1-210` — Full BoxSash calculateCutList logic to extract
  - `apps/mobile/src/templates/BoxSashTemplate.ts` — Template metadata (id: "box-sash", inputs, defaults)
  - T17 output: `packages/geometry-engine/src/Template.ts` — Template interface to implement
  - T21 output: `BoxSashWindow.spec.ts` — Tests to satisfy

  **Acceptance Criteria**:
  - [ ] `BoxSashWindow` class implements `Template` interface
  - [ ] `build()` returns `BuildResult` with cutList, glass, weights
  - [ ] All T21 tests pass (GREEN): `pnpm --filter @carpenters-mate/geometry-engine test -- BoxSashWindow`
  - [ ] Throws on invalid inputs (negative dimensions)
  - [ ] Weight calculations use correct density values from shared types
  - [ ] Glass dimensions account for rebate depth and clearance

  **QA Scenarios**:
  ```
  Scenario: Verify all BoxSash tests go GREEN
    Tool: Bash
    Preconditions: Implementation complete
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- BoxSashWindow 2>&1
      2. Assert: exit code 0
      3. Assert: output shows "N passed, 0 failed" where N >= 10
    Expected Result: All RED tests from T21 now pass
    Evidence: .sisyphus/evidence/task-22-green-tests.txt

  Scenario: Verify invalid input throws error
    Tool: Bash
    Preconditions: Implementation complete
    Steps:
      1. Create quick Node script importing BoxSashWindow
      2. Call build() with H = -100
      3. Assert: throws error
    Expected Result: Invalid dimensions rejected
    Evidence: .sisyphus/evidence/task-22-input-validation.txt
  ```

  **Commit**: YES (groups with T21 in Wave 3)
  - Message: `feat(geometry): implement BoxSashWindow template (TDD GREEN)`
  - Files: `packages/geometry-engine/src/templates/BoxSashWindow.ts`

- [ ] 23. Bookcase geometry — RED tests

  **What to do**:
  - Create `packages/geometry-engine/src/templates/Bookcase.spec.ts`
  - **RED phase**: Write failing tests for bookcase cut list:
    - Standard bookcase: H=1800, W=900, D=300, shelfCount=4 → expected shelf parts, side parts, back panel
    - Shelf widths account for side panel thickness
    - Back panel dimensions (height × width × thin sheet material)
    - All parts have positive dimensions
    - Shelf spacing is equidistant (H / (shelfCount + 1))
    - Material type detection: sides/shelves = solid, back = sheet
  - Use `BookcaseTemplate.ts` for default values and input definitions
  - Create `TestFixtures.standardBookcase`

  **Must NOT do**:
  - Do NOT implement — only tests

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Requires understanding bookcase joinery — shelf spacing, panel sizing, material assignment
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T21, T22, T24-T35)
  - **Blocks**: T24
  - **Blocked By**: T17

  **References**:
  - `apps/mobile/src/templates/BookcaseTemplate.ts` — Input definitions and defaults
  - `apps/mobile/src/utils/geometry.ts` — Bookcase section (search for "bookcase" in file)

  **Acceptance Criteria**:
  - [ ] `Bookcase.spec.ts` exists with ≥8 RED test cases
  - [ ] Tests cover: shelf count, side panels, back panel, spacing, material categories
  - [ ] Test fixture has known inputs and documented expected outputs
  - [ ] All tests FAIL (RED phase confirmed)

  **QA Scenarios**:
  ```
  Scenario: Verify RED phase for Bookcase tests
    Tool: Bash
    Preconditions: Tests written, no implementation
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- Bookcase
      2. Assert: exit code is NOT 0 (tests fail)
    Expected Result: RED phase confirmed
    Evidence: .sisyphus/evidence/task-23-red-tests.txt
  ```

  **Commit**: YES (groups with T24 in Wave 3)
  - Message: `test(geometry): add RED tests for Bookcase template`
  - Files: `packages/geometry-engine/src/templates/Bookcase.spec.ts`

- [ ] 24. Bookcase geometry — GREEN implementation

  **What to do**:
  - Create `packages/geometry-engine/src/templates/Bookcase.ts`
  - Implement `Bookcase` class implementing `Template` interface
  - **GREEN phase**: Extract bookcase logic from existing geometry.ts
  - Calculate: shelf dimensions (W - 2×sideThickness), side panels (H), back panel (H × W)
  - Apply material categories: sides/shelves → "solid", back → "sheet"
  - Glass and weights: Bookcase has no glass → GlassResult with zeros; weights optional or calculated by volume
  - All T23 tests must pass

  **Must NOT do**:
  - Do NOT change the bookcase dimension formulas

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Bookcase geometry extraction with material categorization
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (follows T23)
  - **Parallel Group**: Wave 3 (with T21-T23, T25-T35)
  - **Blocks**: T29
  - **Blocked By**: T23

  **References**:
  - `apps/mobile/src/templates/BookcaseTemplate.ts` — Template inputs
  - T23 output: `Bookcase.spec.ts` — Tests to satisfy

  **Acceptance Criteria**:
  - [ ] `Bookcase` class implements `Template` interface
  - [ ] All T23 tests pass: `pnpm --filter @carpenters-mate/geometry-engine test -- Bookcase`
  - [ ] Shelf dimensions account for side panel thickness
  - [ ] Back panel uses sheet material category
  - [ ] Throws on invalid inputs

  **QA Scenarios**:
  ```
  Scenario: Verify Bookcase tests go GREEN
    Tool: Bash
    Preconditions: Implementation complete
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- Bookcase 2>&1
      2. Assert: exit code 0, all tests pass
    Expected Result: GREEN phase complete
    Evidence: .sisyphus/evidence/task-24-green-tests.txt
  ```

  **Commit**: YES (groups with T23 in Wave 3)
  - Message: `feat(geometry): implement Bookcase template (TDD GREEN)`
  - Files: `packages/geometry-engine/src/templates/Bookcase.ts`

- [ ] 25. Cabinet geometry — RED tests

  **What to do**:
  - Create `packages/geometry-engine/src/templates/Cabinet.spec.ts`
  - **RED phase**: Write failing tests for cabinet cut list:
    - Standard cabinet: H=720, W=600, D=350, doorStyle="flat" → expected parts (sides, top, bottom, back, door, shelves)
    - Door dimensions account for overlay/reveal
    - Shelf pin holes noted (qty per shelf)
    - Back panel uses sheet material (thin)
    - Carcass parts (sides, top, bottom) use sheet category
    - Optional: drawer box parts if drawer specified
  - Use `CabinetTemplate.ts` for input definitions

  **Must NOT do**:
  - Do NOT implement — only tests

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Cabinet joinery with door overlay, shelf pins, drawer box — multi-component geometry
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T21-T24, T26-T35)
  - **Blocks**: T26
  - **Blocked By**: T17

  **References**:
  - `apps/mobile/src/templates/CabinetTemplate.ts` — Input definitions
  - `apps/mobile/src/utils/geometry.ts` — Cabinet section

  **Acceptance Criteria**:
  - [ ] `Cabinet.spec.ts` exists with ≥8 RED test cases
  - [ ] Tests cover: carcass parts, door dimensions, back panel, shelf count, material categories
  - [ ] All tests FAIL (RED phase)
  - [ ] Test fixture `standardCabinet` has documented inputs/outputs

  **QA Scenarios**:
  ```
  Scenario: Verify RED phase for Cabinet tests
    Tool: Bash
    Preconditions: Tests written, no implementation
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- Cabinet
      2. Assert: exit code is NOT 0
    Expected Result: RED phase confirmed
    Evidence: .sisyphus/evidence/task-25-red-tests.txt
  ```

  **Commit**: YES (groups with T26 in Wave 3)
  - Message: `test(geometry): add RED tests for Cabinet template`
  - Files: `packages/geometry-engine/src/templates/Cabinet.spec.ts`

- [ ] 26. Cabinet geometry — GREEN implementation

  **What to do**:
  - Create `packages/geometry-engine/src/templates/Cabinet.ts`
  - Implement `Cabinet` class implementing `Template` interface
  - **GREEN phase**: Extract cabinet logic from geometry.ts
  - Calculate carcass parts (sides, top, bottom), door (with overlay), back panel, shelves
  - Assign correct material categories
  - All T25 tests must pass

  **Must NOT do**:
  - Do NOT change formulas

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Cabinet geometry implementation
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (follows T25)
  - **Parallel Group**: Wave 3 (with T21-T25, T27-T35)
  - **Blocks**: T29
  - **Blocked By**: T25

  **References**:
  - `apps/mobile/src/templates/CabinetTemplate.ts` — Inputs
  - T25 output: `Cabinet.spec.ts`

  **Acceptance Criteria**:
  - [ ] `Cabinet` class implements `Template` interface
  - [ ] All T25 tests pass: `pnpm --filter @carpenters-mate/geometry-engine test -- Cabinet`
  - [ ] Door dimensions include overlay/reveal
  - [ ] Throws on invalid inputs

  **QA Scenarios**:
  ```
  Scenario: Verify Cabinet tests go GREEN
    Tool: Bash
    Preconditions: Implementation complete
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- Cabinet 2>&1
      2. Assert: exit code 0, all tests pass
    Expected Result: GREEN phase complete
    Evidence: .sisyphus/evidence/task-26-green-tests.txt
  ```

  **Commit**: YES (groups with T25 in Wave 3)
  - Message: `feat(geometry): implement Cabinet template (TDD GREEN)`
  - Files: `packages/geometry-engine/src/templates/Cabinet.ts`

- [ ] 27. PanelDoor geometry — RED tests

  **What to do**:
  - Create `packages/geometry-engine/src/templates/PanelDoor.spec.ts`
  - **RED phase**: Write failing tests for panel door cut list:
    - Standard door: H=1981, W=762, panelCount=4 → stiles, rails, panels
    - Stile length = door height
    - Rail width calculation with tenon allowance
    - Panel dimensions account for groove depth
    - Multiple panel doors: panels equally sized
  - Use `PanelDoorTemplate.ts` for input definitions

  **Must NOT do**:
  - Do NOT implement — only tests

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Panel door joinery — stile/rail construction, panel sizing with grooves
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T21-T26, T28-T35)
  - **Blocks**: T28
  - **Blocked By**: T17

  **References**:
  - `apps/mobile/src/templates/PanelDoorTemplate.ts` — Input definitions
  - `apps/mobile/src/utils/geometry.ts` — Panel Door section

  **Acceptance Criteria**:
  - [ ] `PanelDoor.spec.ts` exists with ≥7 RED test cases
  - [ ] Tests cover: stile dimensions, rail dimensions, panel sizing, material categories
  - [ ] All tests FAIL (RED phase)

  **QA Scenarios**:
  ```
  Scenario: Verify RED phase for PanelDoor tests
    Tool: Bash
    Preconditions: Tests written, no implementation
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- PanelDoor
      2. Assert: exit code is NOT 0
    Expected Result: RED phase confirmed
    Evidence: .sisyphus/evidence/task-27-red-tests.txt
  ```

  **Commit**: YES (groups with T28 in Wave 3)
  - Message: `test(geometry): add RED tests for PanelDoor template`
  - Files: `packages/geometry-engine/src/templates/PanelDoor.spec.ts`

- [ ] 28. PanelDoor geometry — GREEN implementation

  **What to do**:
  - Create `packages/geometry-engine/src/templates/PanelDoor.ts`
  - Implement `PanelDoor` class implementing `Template` interface
  - **GREEN phase**: Extract panel door logic from geometry.ts
  - Calculate stiles (2, full height), rails (top/mid/bottom), panels (groove depth accounted)
  - All T27 tests must pass

  **Must NOT do**:
  - Do NOT change formulas

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Panel door geometry implementation
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (follows T27)
  - **Parallel Group**: Wave 3 (with T21-T27, T29-T35)
  - **Blocks**: T29
  - **Blocked By**: T27

  **References**:
  - `apps/mobile/src/templates/PanelDoorTemplate.ts`
  - T27 output: `PanelDoor.spec.ts`

  **Acceptance Criteria**:
  - [ ] `PanelDoor` class implements `Template` interface
  - [ ] All T27 tests pass
  - [ ] Panel dimensions account for groove depth
  - [ ] Throws on invalid inputs

  **QA Scenarios**:
  ```
  Scenario: Verify PanelDoor tests go GREEN
    Tool: Bash
    Preconditions: Implementation complete
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- PanelDoor 2>&1
      2. Assert: exit code 0, all tests pass
    Expected Result: GREEN phase complete
    Evidence: .sisyphus/evidence/task-28-green-tests.txt
  ```

  **Commit**: YES (groups with T27 in Wave 3)
  - Message: `feat(geometry): implement PanelDoor template (TDD GREEN)`
  - Files: `packages/geometry-engine/src/templates/PanelDoor.ts`

- [ ] 29. Property-based tests for dimension invariants

  **What to do**:
  - Create `packages/geometry-engine/src/__tests__/invariants.spec.ts`
  - Write property-based tests using randomized inputs (not a property-testing library — just loops with random values):
    - **"All dimensions are positive"**: For any template × any random inputs (within valid ranges), all parts have `length > 0`, `width > 0`, `thickness > 0`
    - **"Glass never exceeds sash opening"**: glass height ≤ sash height, glass width ≤ sash width
    - **"Total weight is sum of part weights"**: computed totalWeight ≈ sum of individual part weight calculations
    - **"Cut list never empty"**: all 4 templates produce at least 3 parts for valid inputs
    - **"Stile width never negative"**: for any window width, stile width < sash width / 2
    - **"Deterministic result"**: same inputs always produce same cut list (no randomness, no external state)
  - Each invariant: run 100 randomized input sets, assert all pass
  - Seed the random generator for reproducibility in CI

  **Must NOT do**:
  - Do NOT add a property-testing library dependency — plain Jest loops are fine
  - Do NOT test templates individually — invariant tests should work across all templates

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Property-based testing design — identifying invariants that hold across all valid inputs, requires cross-template understanding
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (needs all 4 template GREEN implementations first)
  - **Parallel Group**: Wave 3 (with T21-T28, T30-T35) — runs after T22, T24, T26, T28
  - **Blocks**: T36
  - **Blocked By**: T22, T24, T26, T28

  **References**:
  - T22 output: `BoxSashWindow.ts` — Template to test
  - T24 output: `Bookcase.ts` — Template to test
  - T26 output: `Cabinet.ts` — Template to test
  - T28 output: `PanelDoor.ts` — Template to test
  - `apps/mobile/src/types/index.ts:29-38` — CutPart interface (length, width, thickness fields)

  **Acceptance Criteria**:
  - [ ] `invariants.spec.ts` exists with ≥5 invariant properties
  - [ ] Each invariant runs against all 4 template implementations
  - [ ] Each invariant: 100 random inputs, all pass
  - [ ] Random seed is logged so failures are reproducible
  - [ ] `pnpm --filter @carpenters-mate/geometry-engine test -- invariants` passes

  **QA Scenarios**:
  ```
  Scenario: Verify invariants pass across all templates
    Tool: Bash
    Preconditions: All 4 templates GREEN, invariant tests written
    Steps:
      1. Run: pnpm --filter @carpenters-mate/geometry-engine test -- invariants 2>&1
      2. Assert: exit code 0, all tests pass
      3. Assert: output shows 4 templates × 5+ invariants tested
    Expected Result: All invariants hold for all templates
    Evidence: .sisyphus/evidence/task-29-invariants-pass.txt

  Scenario: Verify invariants catch a regression
    Tool: Bash
    Preconditions: Invariant tests exist, all GREEN
    Steps:
      1. Temporarily modify BoxSashWindow to return negative thickness for one part
      2. Run invariants tests
      3. Assert: at least one test FAILS (detects negative dimension)
      4. Revert modification
    Expected Result: Invariant tests catch dimension violations
    Evidence: .sisyphus/evidence/task-29-regression-caught.txt
  ```

  **Commit**: YES (groups with T21-T28 in Wave 3)
  - Message: `test(geometry): add property-based invariant tests across all templates`
  - Files: `packages/geometry-engine/src/__tests__/invariants.spec.ts`

- [ ] 30. Implement Helmet + throttler in NestJS

  **What to do**:
  - Install `@nestjs/throttler` and `helmet` in `apps/api`
  - Add `ThrottlerModule.forRoot({ throttlers: [{ ttl: 60000, limit: 100 }] })` to `AppModule` imports
  - Apply `@UseGuards(ThrottlerGuard)` globally or on specific controllers
  - Install and configure `helmet` as Express middleware in `main.ts` (applies security headers)
  - Add CORS configuration: allow only the mobile app origin in production (wildcard for dev)
  - Verify: curl shows rate-limit headers (`X-RateLimit-*`) and security headers
  - Verify: 101st request within 60s window returns 429

  **Must NOT do**:
  - Do NOT apply rate limiting to health/status endpoints — exempt `/api/health/*`
  - Do NOT hardcode origins — use env var `ALLOWED_ORIGINS`

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: NestJS middleware configuration with security implications — CORS, rate limiting, security headers
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T21-T29, T31-T35)
  - **Blocks**: None
  - **Blocked By**: T2, T12

  **References**:
  - NestJS throttler docs: `https://docs.nestjs.com/security/rate-limiting` — ThrottlerModule setup
  - Helmet docs: `https://helmetjs.github.io/` — Security headers middleware
  - `apps/api/src/main.ts` — Express app bootstrap where helmet is applied
  - `apps/api/src/app.module.ts` — Module imports where throttler is registered

  **Acceptance Criteria**:
  - [ ] `@nestjs/throttler` and `helmet` installed
  - [ ] `ThrottlerModule` configured with 100 req/min limit
  - [ ] `helmet()` middleware applied in `main.ts`
  - [ ] CORS configured with `ALLOWED_ORIGINS` env var
  - [ ] Rate-limit headers present on responses: `X-RateLimit-Limit`, `X-RateLimit-Remaining`
  - [ ] 429 returned after exceeding limit
  - [ ] Health endpoints exempted from rate limiting

  **QA Scenarios**:
  ```
  Scenario: Verify rate limiting returns 429 after threshold
    Tool: Bash (curl)
    Preconditions: API running locally
    Steps:
      1. Run: for i in $(seq 1 101); do curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/timber/categories; echo; done
      2. Assert: first 100 responses are 200 (or 401 if no API key)
      3. Assert: 101st response is 429
    Expected Result: Rate limit enforced after 100 requests
    Evidence: .sisyphus/evidence/task-30-rate-limit-429.txt

  Scenario: Verify security headers present
    Tool: Bash (curl)
    Preconditions: API running
    Steps:
      1. Run: curl -I http://localhost:3000/api/health/scrape 2>&1
      2. Assert: output contains "X-Content-Type-Options: nosniff"
      3. Assert: output contains "X-Frame-Options"
      4. Assert: output contains "Content-Security-Policy"
    Expected Result: Helmet security headers applied
    Evidence: .sisyphus/evidence/task-30-security-headers.txt
  ```

  **Commit**: YES (groups with T31-T32 in Wave 3)
  - Message: `feat(api): add Helmet security headers, rate limiting, and CORS`
  - Files: `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/package.json`

- [ ] 31. Implement API key auth guard — TDD

  **What to do**:
  - **RED phase**: Write failing tests for `ApiKeyGuard`:
    - Request with valid `x-api-key` header → passes guard
    - Request without `x-api-key` → returns 401
    - Request with invalid `x-api-key` → returns 401
    - Health endpoints bypass auth (no key required)
  - **GREEN phase**: Create `apps/api/src/auth/api-key.guard.ts`:
    - Custom `CanActivate` guard reading `x-api-key` header
    - Compare against `API_KEY` env var
    - Skip auth for paths matching `/api/health/*`
    - Return 401 with JSON `{ statusCode: 401, message: "API key required" }`
  - Register guard globally in `AppModule`
  - Create `apps/api/src/auth/auth.module.ts`

  **Must NOT do**:
  - Do NOT implement JWT or OAuth — simple API key only
  - Do NOT hardcode the key — use `process.env.API_KEY`

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: NestJS guard implementation with TDD — auth is security-critical
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T21-T30, T32-T35)
  - **Blocks**: None
  - **Blocked By**: T2, T12

  **References**:
  - NestJS guards docs: `https://docs.nestjs.com/guards` — CanActivate interface
  - `apps/api/src/main.ts` — Global guard registration
  - `apps/api/src/app.module.ts` — Module structure

  **Acceptance Criteria**:
  - [ ] `api-key.guard.spec.ts` exists with tests for: valid key, missing key, invalid key, health bypass
  - [ ] `ApiKeyGuard` class implements `CanActivate`
  - [ ] Returns 401 with JSON body for unauthorized requests
  - [ ] Health endpoints (`/api/health/*`) bypass auth
  - [ ] `API_KEY` env var used (not hardcoded)
  - [ ] Guard registered globally in `AppModule`

  **QA Scenarios**:
  ```
  Scenario: Verify valid API key grants access
    Tool: Bash (curl)
    Preconditions: API running, API_KEY=test-key-secret
    Steps:
      1. Run: curl -s -H "x-api-key: test-key-secret" http://localhost:3000/api/timber/categories
      2. Assert: exit code 0, HTTP status 200
    Expected Result: Valid key grants access
    Evidence: .sisyphus/evidence/task-31-valid-key.txt

  Scenario: Verify missing API key returns 401
    Tool: Bash (curl)
    Preconditions: API running
    Steps:
      1. Run: curl -s -w "%{http_code}" http://localhost:3000/api/timber/categories
      2. Assert: output ends with "401"
    Expected Result: No key = 401
    Evidence: .sisyphus/evidence/task-31-missing-key.txt

  Scenario: Verify health endpoint bypasses auth
    Tool: Bash (curl)
    Preconditions: API running
    Steps:
      1. Run: curl -s -w "%{http_code}" http://localhost:3000/api/health/scrape
      2. Assert: output ends with "200" (no API key needed)
    Expected Result: Health endpoint is public
    Evidence: .sisyphus/evidence/task-31-health-bypass.txt
  ```

  **Commit**: YES (groups with T30, T32 in Wave 3)
  - Message: `feat(api): add API key authentication guard (TDD)`
  - Files: `apps/api/src/auth/`, `apps/api/src/app.module.ts`

- [ ] 32. Add Sentry error tracking to NestJS

  **What to do**:
  - Install `@sentry/node` and `@sentry/nestjs` in `apps/api`
  - Initialize Sentry in `main.ts`: `Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 0.1 })`
  - Add `SentryModule` to `AppModule` imports (global error filter)
  - Add a test endpoint `GET /api/debug/sentry` that throws an error to verify Sentry captures it
  - Configure environment: `SENTRY_DSN` in `.env` (empty in `.env.example`)
  - Sentry should NOT capture 401/429 errors (auth + rate limit are expected, not errors)

  **Must NOT do**:
  - Do NOT hardcode Sentry DSN
  - Do NOT capture auth/rate-limit errors in Sentry (these are normal)

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Standard Sentry integration with NestJS — well-documented setup
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T21-T31, T33-T35)
  - **Blocks**: None
  - **Blocked By**: T2, T12

  **References**:
  - Sentry NestJS docs: `https://docs.sentry.io/platforms/javascript/guides/nestjs/` — Setup instructions
  - `apps/api/src/main.ts` — Bootstrap where Sentry.init goes
  - `apps/api/src/app.module.ts` — Module imports

  **Acceptance Criteria**:
  - [ ] `@sentry/node` and `@sentry/nestjs` installed
  - [ ] `Sentry.init()` called in `main.ts` with DSN from env
  - [ ] `SentryModule` registered in `AppModule`
  - [ ] Debug endpoint triggers Sentry event (visible in Sentry dashboard or verified via log)
  - [ ] 401/429 errors NOT sent to Sentry
  - [ ] `SENTRY_DSN` in `.env.example` (placeholder only)

  **QA Scenarios**:
  ```
  Scenario: Verify Sentry is initialized without errors
    Tool: Bash
    Preconditions: API configured, SENTRY_DSN may be empty
    Steps:
      1. Run: pnpm --filter @carpenters-mate/api build
      2. Assert: build succeeds (Sentry imports resolved)
      3. Start API with no SENTRY_DSN — should start without crash
    Expected Result: API starts gracefully with or without Sentry DSN
    Evidence: .sisyphus/evidence/task-32-sentry-startup.txt

  Scenario: Verify Sentry debug endpoint works
    Tool: Bash (curl)
    Preconditions: API running
    Steps:
      1. Run: curl -s -w "%{http_code}" -H "x-api-key: test-key" http://localhost:3000/api/debug/sentry
      2. Assert: HTTP status 500 (error thrown as expected)
    Expected Result: Error triggers and Sentry captures it
    Evidence: .sisyphus/evidence/task-32-sentry-debug.txt
  ```

  **Commit**: YES (groups with T30-T31 in Wave 3)
  - Message: `feat(api): integrate Sentry error tracking`
  - Files: `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/package.json`

- [ ] 33. Add scrape-health endpoint

  **What to do**:
  - Add `GET /api/health/scrape` endpoint to `timber.controller.ts` (or a new `health.controller.ts`)
  - Endpoint is PUBLIC (no API key required — bypass auth guard)
  - Response shape: `{ status: "ok" | "stale" | "error", lastScrape: ISO date string, categoryCounts: { redwood: N, whitewood: N, mdf: N, plywood: N }, nextScheduled: ISO date string }`
  - Status logic:
    - `"ok"`: last scrape within 25 hours (1 day + 1 hour grace)
    - `"stale"`: last scrape older than 25 hours
    - `"error"`: no scrape data at all
  - Delegate to `TimberService.getScrapeHealth()` using existing `getLatestScrapeDate()` + `getCategories()`
  - Test: TDD — write `health.controller.spec.ts` with tests for each status case

  **Must NOT do**:
  - Do NOT require auth on this endpoint
  - Do NOT expose internal error details

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Simple health endpoint with status logic — well-bounded feature
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T21-T32, T34-T35)
  - **Blocks**: None
  - **Blocked By**: T13, T14

  **References**:
  - `apps/api/src/timber/timber.service.ts:167-180` — getLatestScrapeDate() and getCategories()
  - `apps/api/src/timber/timber.controller.ts` — Existing controller structure to extend

  **Acceptance Criteria**:
  - [ ] `GET /api/health/scrape` returns 200 (no auth required)
  - [ ] Response includes `status`, `lastScrape`, `categoryCounts`, `nextScheduled`
  - [ ] Status is `"ok"` when last scrape is recent
  - [ ] Status is `"stale"` when last scrape > 25 hours ago
  - [ ] Status is `"error"` when no scrape data exists
  - [ ] Jest tests pass for all 3 status cases

  **QA Scenarios**:
  ```
  Scenario: Verify health endpoint is public (no auth)
    Tool: Bash (curl)
    Preconditions: API running
    Steps:
      1. Run: curl -s -w "%{http_code}" http://localhost:3000/api/health/scrape
      2. Assert: status is 200 (not 401)
    Expected Result: Health endpoint accessible without API key
    Evidence: .sisyphus/evidence/task-33-health-public.txt

  Scenario: Verify health endpoint returns correct structure
    Tool: Bash (curl)
    Preconditions: API running, some scrape data exists
    Steps:
      1. Run: curl -s http://localhost:3000/api/health/scrape | python3 -m json.tool
      2. Assert: response.status is one of "ok", "stale", "error"
      3. Assert: response.categoryCounts is an object
      4. Assert: response.lastScrape is ISO date string or null
    Expected Result: Health response has correct JSON shape
    Evidence: .sisyphus/evidence/task-33-health-structure.txt
  ```

  **Commit**: YES (groups with T30-T32 in Wave 3)
  - Message: `feat(api): add public scrape-health endpoint with status logic`
  - Files: `apps/api/src/timber/timber.controller.ts`, `apps/api/src/timber/timber.service.ts`, test file

- [ ] 34. [DESIGNER] Design Result screen — tabs + progressive disclosure layout

  **What to do**:
  - Design the Result screen UX:
    - **Tab navigation**: 4 tabs — Cut List, Glass, Weights, Cost
    - **Cut List tab**: Scrollable list of parts. Each row: part name, dimensions (L×W×T mm), quantity, category icon. Group by category (sheet, solid, glass, hardware). Total parts count in header.
    - **Glass tab**: Shows only if template has glass. Glass pane dimensions (H×W×T), notes on rebate allowance.
    - **Weights tab**: Top sash weight, bottom sash weight, total weight, counterweight per side (kg). Visual weight distribution graphic.
    - **Cost tab**: Line items × price = totals. Per-part cost from pricing engine. Total project cost at bottom. "Last verified" timestamp + supplier name. Empty state if prices not loaded yet.
    - **Top bar**: Template name, "Edit" button (back to Editor with inputs preserved)
    - **Empty state**: For templates without glass/weights, show appropriate message instead of zero values
    - **Loading state**: Skeleton while pricing data loads
    - **Error state**: Pricing unavailable with retry button
  - Output: layout specification with tab structure described

  **Must NOT do**:
  - Do NOT implement code — design spec only

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Complex result screen with tab navigation, progressive disclosure, and multiple data states
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Screen layout and information hierarchy design
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T21-T33, T35)
  - **Blocks**: T42
  - **Blocked By**: T19

  **References**:
  - `apps/mobile/src/screens/ResultScreen.tsx` — Current Result implementation (436 LOC) to understand existing structure
  - T19 output: Component library catalog — Components to use in layout
  - `apps/mobile/src/types/index.ts:62-70` — BuildResult to understand data shape displayed

  **Acceptance Criteria**:
  - [ ] Layout spec covers all 4 tabs (Cut List, Glass, Weights, Cost)
  - [ ] Each tab layout described with data display format
  - [ ] Empty, loading, and error states specified for Cost tab
  - [ ] "Edit" back-navigation described (preserving inputs)
  - [ ] Mobile (stacked) layout specified

  **QA Scenarios**:
  ```
  Scenario: Verify spec covers all required states
    Tool: Bash
    Preconditions: Spec document exists
    Steps:
      1. Search spec for "empty state"
      2. Search spec for "loading"
      3. Search spec for "error"
      4. Assert: all 3 found
    Expected Result: Complete state coverage
    Evidence: .sisyphus/evidence/task-34-result-spec.txt
  ```

  **Commit**: YES (groups with T35 in Wave 3)
  - Message: `design: specify Result screen with tabs and progressive disclosure`
  - Files: Result screen spec document

- [ ] 35. [DESIGNER] Design tablet-responsive layout variant

  **What to do**:
  - Design the tablet layout adaptation (targeting iPad ~1024×768 and larger):
    - **Editor screen**: Template selector + Inputs on left (40%), SVG preview on right (60%) — side-by-side
    - **Result screen**: 4 tabs displayed as a grid or side-panel with details visible simultaneously
    - **Navigation**: Potentially persistent sidebar instead of bottom tabs (if applicable)
    - **Touch targets**: Minimum 44×44pt for all interactive elements
    - **Typography**: Scale up proportionally for reading distance (tablet held further than phone)
    - **SVG preview**: Larger canvas with interactive dimension editing via tap
  - Define breakpoint: ≥768px width = tablet layout
  - Output: layout spec with side-by-side component placement and spacing

  **Must NOT do**:
  - Do NOT design a desktop/web layout — tablet only
  - Do NOT implement code

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Responsive layout adaptation requiring understanding of touch targets, split-screen patterns, and tablet ergonomics
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Responsive layout and component adaptation
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with T21-T34)
  - **Blocks**: T43
  - **Blocked By**: T19

  **References**:
  - T20 output: Editor screen spec — To adapt for tablet
  - T34 output: Result screen spec — To adapt for tablet
  - React Native docs: `https://reactnative.dev/docs/usewindowdimensions` — useWindowDimensions for breakpoint detection

  **Acceptance Criteria**:
  - [ ] Tablet layout spec covers Editor (side-by-side) and Result (grid/side-panel)
  - [ ] Breakpoint defined (≥768px)
  - [ ] Touch target minimum (44pt) specified
  - [ ] Typography scaling described
  - [ ] SVG preview interactions described (tap-to-edit)
  - [ ] Navigation adaptation described (if different from phone)

  **QA Scenarios**:
  ```
  Scenario: Verify tablet spec covers both screens
    Tool: Bash
    Preconditions: Spec exists
    Steps:
      1. Search spec for "Editor"
      2. Search spec for "Result"
      3. Assert: both found and have side-by-side layout described
    Expected Result: Both screens adapted for tablet
    Evidence: .sisyphus/evidence/task-35-tablet-spec.txt
  ```

  **Commit**: YES (groups with T34 in Wave 3)
  - Message: `design: specify tablet-responsive layout for Editor and Result screens`
  - Files: Tablet layout spec document

- [ ] 36. Wire mobile app to geometry-engine package

  **What to do**:
  - Add `@carpenters-mate/geometry-engine` as dependency in `apps/mobile/package.json`
  - Replace imports from `../utils/geometry` → `@carpenters-mate/geometry-engine` in:
    - `EditorScreen.tsx` (where `calculateCutList` is called)
    - Any other screen/service referencing geometry
  - Replace template imports: `../templates/BoxSashTemplate` → `@carpenters-mate/geometry-engine` (templates now live in engine)
  - Instantiate correct template class based on selected template ID: `new BoxSashWindow()` etc.
  - Call `template.build(inputs, selects)` instead of `calculateCutList(inputs, defaults)`
  - Update `TimberApiService.ts` if it references geometry types → use shared types
  - Verify: `pnpm --filter @carpenters-mate/mobile exec tsc --noEmit` passes
  - Verify: app renders Editor screen without runtime errors

  **Must NOT do**:
  - Do NOT change the geometry calculations — the engine package has the same math
  - Do NOT delete `apps/mobile/src/utils/geometry.ts` until all tests pass and app verified

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Cross-package wiring — replacing local imports with workspace package imports, handling template instantiation
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (depends on geometry engine being complete)
  - **Parallel Group**: Wave 4 (with T37-T45) — runs after Wave 3
  - **Blocks**: T41, T51
  - **Blocked By**: T4, T29

  **References**:
  - `apps/mobile/src/screens/EditorScreen.tsx` — Where calculateCutList is called
  - `apps/mobile/src/screens/ResultScreen.tsx` — Where build results are displayed
  - `apps/mobile/src/services/TimberApiService.ts` — Where geometry types may be referenced
  - T17 output: `packages/geometry-engine/src/Template.ts` — Template interface
  - T22 output: `BoxSashWindow.ts` — One of the template classes

  **Acceptance Criteria**:
  - [ ] `apps/mobile` imports from `@carpenters-mate/geometry-engine` (not `../utils/geometry`)
  - [ ] Templates instantiated via class: `new BoxSashWindow()` pattern
  - [ ] `build()` called instead of `calculateCutList()`
  - [ ] `pnpm --filter @carpenters-mate/mobile exec tsc --noEmit` passes
  - [ ] App renders Editor screen without import errors
  - [ ] Old `geometry.ts` still in repo (keep as reference for Wave 4, remove in cleanup)

  **QA Scenarios**:
  ```
  Scenario: Verify no stale imports to old geometry.ts
    Tool: Bash
    Preconditions: Wiring complete
    Steps:
      1. Run: grep -r "utils/geometry" apps/mobile/src/ 2>&1
      2. Assert: no matches (except in comments or the old file itself)
      3. Run: grep -r "geometry-engine" apps/mobile/src/ | wc -l
      4. Assert: count > 0
    Expected Result: All imports point to workspace package
    Evidence: .sisyphus/evidence/task-36-imports-wired.txt

  Scenario: Verify TypeScript compiles
    Tool: Bash
    Preconditions: All imports updated
    Steps:
      1. Run: pnpm --filter @carpenters-mate/mobile exec tsc --noEmit 2>&1
      2. Assert: exit code 0, no type errors
    Expected Result: TypeScript compiles cleanly with new imports
    Evidence: .sisyphus/evidence/task-36-tsc-clean.txt
  ```

  **Commit**: YES (groups with T37-T38 in Wave 4)
  - Message: `refactor(mobile): wire app to geometry-engine workspace package`
  - Files: `apps/mobile/src/screens/EditorScreen.tsx`, `apps/mobile/src/screens/ResultScreen.tsx`, `apps/mobile/src/services/TimberApiService.ts`, `apps/mobile/package.json`

- [ ] 37. Wire API to shared-types package

  **What to do**:
  - Add `@carpenters-mate/shared-types` as dependency in `apps/api/package.json`
  - Replace local type imports with shared package imports:
    - `TimberCategory` enum → `@carpenters-mate/shared-types`
    - `ScrapedProduct` interface → `TimberPrice` from shared types (align naming)
    - Controller response types → shared types
  - Update `timber.entity.ts`: ensure entity maps to shared `TimberPrice` interface
  - Verify: `pnpm --filter @carpenters-mate/api build` compiles
  - Verify: `pnpm --filter @carpenters-mate/api test` passes (existing tests still work)

  **Must NOT do**:
  - Do NOT change API behavior — only import paths and type alignment
  - Do NOT remove the entity class — TypeORM needs it; just ensure it aligns with shared interface

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Import path replacement + type alignment — straightforward refactoring
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with T36, T38-T45)
  - **Blocks**: None
  - **Blocked By**: T3, T5

  **References**:
  - `apps/api/src/timber/timber.entity.ts` — Timber entity with category enum
  - `apps/api/src/timber/timber.service.ts` — ScrapedProduct interface
  - `apps/api/src/timber/timber.controller.ts` — Return types
  - T5 output: `packages/shared-types/src/index.ts` — Shared TimberPrice and TimberCategory

  **Acceptance Criteria**:
  - [ ] `apps/api` imports from `@carpenters-mate/shared-types`
  - [ ] `TimberCategory` uses shared enum (not local definition)
  - [ ] `ScrapedProduct` renamed/aligned to `TimberPrice`
  - [ ] `pnpm --filter @carpenters-mate/api build` compiles
  - [ ] `pnpm --filter @carpenters-mate/api test` passes

  **QA Scenarios**:
  ```
  Scenario: Verify no duplicate type definitions
    Tool: Bash
    Preconditions: API wired to shared types
    Steps:
      1. Run: grep -r "interface ScrapedProduct" apps/api/src/
      2. Assert: no matches (replaced by shared TimberPrice)
      3. Run: grep -r "enum TimberCategory" apps/api/src/
      4. Assert: only imports from shared-types, no local enum definition
    Expected Result: Single source of truth for shared types
    Evidence: .sisyphus/evidence/task-37-no-dupes.txt
  ```

  **Commit**: YES (groups with T36, T38 in Wave 4)
  - Message: `refactor(api): wire API to shared-types workspace package`
  - Files: `apps/api/src/timber/`, `apps/api/package.json`

- [ ] 38. Implement design tokens in app theme.ts

  **What to do**:
  - Rewrite `apps/mobile/src/theme.ts` using T10's theme interface spec and T9's token values
  - Import token values from `@carpenters-mate/shared-types/design-tokens`
  - Create `createTheme()` returning a frozen object: `{ colors, spacing, typography, radii, shadows }`
  - Implement `useTheme()` hook (simple import — no context overhead needed for static tokens)
  - Add a `ThemeProvider` component (light wrapper, even if just exporting the static theme)
  - Verify: `pnpm --filter @carpenters-mate/mobile exec tsc --noEmit` passes
  - Verify: theme object is importable from any screen/component

  **Must NOT do**:
  - Do NOT add dark mode — light mode only
  - Do NOT make theme dynamic/runtime-switchable — static object is fine for v2

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Implementing a pre-specified theme interface — straightforward coding
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with T36, T37, T39-T45)
  - **Blocks**: T39, T40, T41
  - **Blocked By**: T9, T10

  **References**:
  - T9 output: `packages/shared-types/src/design-tokens.ts` — Token values
  - T10 output: `apps/mobile/src/theme.ts` — Theme interface spec
  - React Native docs: `https://reactnative.dev/docs/stylesheet` — StyleSheet API

  **Acceptance Criteria**:
  - [ ] `theme.ts` imports from `@carpenters-mate/shared-types/design-tokens`
  - [ ] `createTheme()` returns object with colors, spacing, typography, radii, shadows
  - [ ] All spacing values are numbers (not strings)
  - [ ] All colors are hex strings
  - [ ] `useTheme()` hook returns the theme object
  - [ ] TypeScript compiles without errors

  **QA Scenarios**:
  ```
  Scenario: Verify theme values are concrete and usable
    Tool: Bash
    Preconditions: theme.ts implemented
    Steps:
      1. Run: pnpm --filter @carpenters-mate/mobile exec node -e "
        const { createTheme } = require('./src/theme');
        const t = createTheme();
        console.assert(typeof t.colors.primary === 'string', 'colors.primary should be string');
        console.assert(typeof t.spacing.md === 'number', 'spacing.md should be number');
        console.log('PASS');
      "
      2. Assert: output is "PASS"
    Expected Result: Theme values are correctly typed
    Evidence: .sisyphus/evidence/task-38-theme-values.txt
  ```

  **Commit**: YES (groups with T36-T37 in Wave 4)
  - Message: `feat(mobile): implement design token theme with createTheme and useTheme`
  - Files: `apps/mobile/src/theme.ts`

- [ ] 39. Build component library — Button, Card, InputField, DimensionInput, PriceBadge, SectionHeader

  **What to do**:
  - Create `apps/mobile/src/components/ui/` directory
  - Implement 6 components per T19's design spec, each consuming theme tokens:
    - **Button**: `variant` (primary/secondary/danger/ghost), `size` (sm/md/lg), `disabled`, `loading` props
    - **Card**: `variant` (default/elevated/bordered), `header`/`body`/`footer` render props
    - **InputField**: `label`, `value`, `onChangeText`, `keyboardType`, `error`, `helperText`, `disabled`
    - **DimensionInput**: `label`, `value` (mm), `onChange`, min/max validation, unit toggle (mm/inches)
    - **PriceBadge**: `price`, `supplier`, `lastVerified`, `variant` (verified/estimated/stale)
    - **SectionHeader**: `title`, `action` (optional link), `count` (optional badge)
  - Each component: StyleSheet using `useTheme()` hook (no inline styles)
  - Each component: TypeScript props interface exported
  - Create `apps/mobile/src/components/ui/index.ts` barrel export

  **Must NOT do**:
  - Do NOT use inline styles — all styling via theme tokens
  - Do NOT implement LoadingState/ErrorState/EmptyState — those are T40

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Building a polished, consistent component library from design specs — requires visual precision
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Production-grade React Native component implementation
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with T36-T38, T40-T45)
  - **Blocks**: T41, T42, T44, T49
  - **Blocked By**: T19, T38

  **References**:
  - T19 output: Component catalog spec — Design specifications for each component
  - T38 output: `apps/mobile/src/theme.ts` — Theme values to consume
  - `apps/mobile/src/components/TimberPriceCard.tsx` — Existing component pattern to follow or replace
  - React Native docs: `https://reactnative.dev/docs/components-and-apis` — Core component API

  **Acceptance Criteria**:
  - [ ] All 6 components implemented in `components/ui/`
  - [ ] All components use `useTheme()` for styling (no hardcoded values)
  - [ ] Props interfaces exported for each component
  - [ ] Button has all 3 sizes and all 4 variants
  - [ ] DimensionInput has unit toggle (mm/inches) with conversion
  - [ ] PriceBadge has verified/estimated/stale variants
  - [ ] `pnpm --filter @carpenters-mate/mobile exec tsc --noEmit` passes

  **QA Scenarios**:
  ```
  Scenario: Verify components consume theme tokens
    Tool: Bash
    Preconditions: Components implemented
    Steps:
      1. Run: grep -l "useTheme" apps/mobile/src/components/ui/*.tsx | wc -l
      2. Assert: count >= 6 (all components use theme hook)
    Expected Result: All components use theme tokens, not hardcoded styles
    Evidence: .sisyphus/evidence/task-39-theme-usage.txt

  Scenario: Verify TypeScript compiles for component library
    Tool: Bash
    Preconditions: All components implemented
    Steps:
      1. Run: pnpm --filter @carpenters-mate/mobile exec tsc --noEmit 2>&1
      2. Assert: exit code 0
    Expected Result: No type errors in component library
    Evidence: .sisyphus/evidence/task-39-tsc-clean.txt
  ```

  **Commit**: YES (groups with T40 in Wave 4)
  - Message: `feat(mobile): build component library - Button, Card, InputField, DimensionInput, PriceBadge, SectionHeader`
  - Files: `apps/mobile/src/components/ui/`

- [ ] 40. Build component library — LoadingState, ErrorState, EmptyState

  **What to do**:
  - Add 3 state components to `apps/mobile/src/components/ui/`:
    - **LoadingState**: `variant` (skeleton-card, skeleton-list, spinner-fullscreen). Renders animated placeholder matching content shape.
    - **ErrorState**: `icon`, `message`, `onRetry` callback. Shows error icon + message + retry button.
    - **EmptyState**: `icon`, `title`, `description`, `action` (optional CTA button). Shows friendly empty illustration/message.
  - Use theme tokens consistently
  - Export from barrel `index.ts`

  **Must NOT do**:
  - Do NOT use external animation libraries — simple opacity pulse for skeleton is sufficient
  - Do NOT hardcode error messages — all text passed via props

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: State components with visual polish — skeleton loading requires animation design
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Polished state UI components
  - **Skills Evaluated but Omitted**: None

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with T36-T39, T41-T45)
  - **Blocks**: T41, T42, T45
  - **Blocked By**: T19, T38

  **References**:
  - T19 output: Component catalog spec — State component specifications
  - T38 output: `theme.ts` — Theme values

  **Acceptance Criteria**:
  - [ ] LoadingState has 3 variants (skeleton-card, skeleton-list, spinner-fullscreen)
  - [ ] ErrorState shows icon, message, and retry button
  - [ ] EmptyState shows icon, title, description, and optional CTA
  - [ ] All use theme tokens
  - [ ] TypeScript compiles

  **QA Scenarios**:
  ```
  Scenario: Verify all 3 state components exist
    Tool: Bash
    Preconditions: Components implemented
    Steps:
      1. Run: ls apps/mobile/src/components/ui/LoadingState.tsx apps/mobile/src/components/ui/ErrorState.tsx apps/mobile/src/components/ui/EmptyState.tsx
      2. Assert: all 3 files exist
    Expected Result: All state components created
    Evidence: .sisyphus/evidence/task-40-state-components.txt
  ```

  **Commit**: YES (groups with T39 in Wave 4)
  - Message: `feat(mobile): add LoadingState, ErrorState, EmptyState components`
  - Files: `apps/mobile/src/components/ui/LoadingState.tsx`, `apps/mobile/src/components/ui/ErrorState.tsx`, `apps/mobile/src/components/ui/EmptyState.tsx`

- [ ] 41. Redesign EditorScreen with annotated SVG preview

  **What to do**:
  - Rewrite `apps/mobile/src/screens/EditorScreen.tsx` per T20's design spec:
    - **Template selector**: Segmented control or picker to choose active template
    - **Inputs section**: Grouped fields (Overall, Components, Defaults) using `InputField` and `DimensionInput` from T39
    - **SVG preview**: Use `react-native-svg` to render the joinery piece
      - Render using actual dimensions from current inputs
      - Annotate with dimension labels (text on lines with arrows)
      - Re-render live as inputs change (debounced 200ms)
      - Box Sash: show frame, sashes, meeting rail, glass area
    - **Bottom bar**: "Calculate" button (using T39 Button component)
    - **Empty state**: When no template selected, show EmptyState from T40
  - Remove old inline `StyleSheet.create` — use theme tokens via `useTheme()`
  - Navigation: pass `BuildResult` to Result screen via navigation params
  - Verify: app renders Editor without errors, inputs update SVG live

  **Must NOT do**:
  - Do NOT implement SVG for all 4 templates yet — Box Sash is the priority; others can show placeholder
  - Do NOT break the existing Calculate → Result navigation flow

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Complex screen with live SVG rendering, dimension annotations, and design spec adherence
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Polished screen design with SVG integration
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (depends on component library + geometry wiring)
  - **Parallel Group**: Wave 4 (with T36-T40, T42-T45) — runs after T36 + T38-T40
  - **Blocks**: None
  - **Blocked By**: T20, T36, T38, T39, T40

  **References**:
  - T20 output: Editor screen design spec
  - `apps/mobile/src/screens/EditorScreen.tsx` — Current Editor to rewrite (356 LOC)
  - T39 output: `components/ui/` — InputField, DimensionInput, Button
  - T40 output: `components/ui/ErrorState.tsx`, `EmptyState.tsx`
  - `react-native-svg` (already installed) — Line, Rect, Text, G components
  - React Native docs: `https://reactnative.dev/docs/animated` — For debounced SVG re-renders

  **Acceptance Criteria**:
  - [ ] EditorScreen uses theme tokens (no hardcoded styles)
  - [ ] Template selector switches between available templates
  - [ ] Inputs grouped by category (Overall, Components, Defaults)
  - [ ] SVG preview renders Box Sash with dimension annotations
  - [ ] SVG updates live as inputs change
  - [ ] "Calculate" button navigates to Result screen with build data
  - [ ] Empty state shown when no template selected
  - [ ] `pnpm --filter @carpenters-mate/mobile exec tsc --noEmit` passes

  **QA Scenarios**:
  ```
  Scenario: Verify SVG renders with actual dimensions
    Tool: Bash
    Preconditions: EditorScreen implemented, app can start
    Steps:
      1. Check SVG code in EditorScreen for Svg, Rect, Line, Text components
      2. Verify dimensions come from inputs, not hardcoded
      3. Run: grep -c "input\|inputs" apps/mobile/src/screens/EditorScreen.tsx
      4. Assert: count > 5 (SVG driven by input values)
    Expected Result: SVG preview is data-driven
    Evidence: .sisyphus/evidence/task-41-svg-data-driven.txt

  Scenario: Verify theme consumption
    Tool: Bash
    Preconditions: EditorScreen rewritten
    Steps:
      1. Run: grep "useTheme" apps/mobile/src/screens/EditorScreen.tsx
      2. Assert: match found
      3. Run: grep "StyleSheet.create" apps/mobile/src/screens/EditorScreen.tsx
      4. Assert: count <= 1 (minimal, ideally 0 — using theme tokens)
    Expected Result: EditorScreen consumes theme tokens
    Evidence: .sisyphus/evidence/task-41-theme-consumption.txt
  ```

  **Commit**: YES (groups with T42-T43 in Wave 4)
  - Message: `feat(mobile): redesign EditorScreen with annotated SVG preview and design system`
  - Files: `apps/mobile/src/screens/EditorScreen.tsx`

- [ ] 42. Restructure ResultScreen — tabs: Cut List, Glass, Weights, Cost

  **What to do**:
  - Rewrite `apps/mobile/src/screens/ResultScreen.tsx` per T34's design spec:
    - **Tab navigation**: 4 tabs using a custom `TabBar` (or built from pressable row)
    - **Cut List tab**: FlatList of parts grouped by category. Each row: name, dimensions, qty. Uses Card component.
    - **Glass tab**: Glass pane dimensions card. Hidden if template has no glass.
    - **Weights tab**: Weight breakdown with visual bar (top sash, bottom sash, total, counterweight). Hidden if no weight data.
    - **Cost tab**: Per-part pricing line items (from T50/T51 later). For now: empty state "Pricing not available yet".
    - **Top bar**: Template name label + "Edit" button (navigates back to Editor with current inputs)
  - Use T39 components: Card, SectionHeader, PriceBadge
  - Use T40 components: EmptyState for tabs with no data
  - Use theme tokens for all styling

  **Must NOT do**:
  - Do NOT implement the cost breakdown UI — that's T50/T51; use placeholder/empty state for now
  - Do NOT break navigation back to Editor

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Complex tab-based screen with categorized data display and progressive disclosure
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Polished result display with tab navigation
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (depends on component library)
  - **Parallel Group**: Wave 4 (with T36-T41, T43-T45)
  - **Blocks**: T51
  - **Blocked By**: T34, T39, T40

  **References**:
  - T34 output: Result screen design spec
  - `apps/mobile/src/screens/ResultScreen.tsx` — Current Result to rewrite (436 LOC)
  - T39 output: Card, SectionHeader components
  - T40 output: EmptyState component
  - `apps/mobile/src/types/index.ts:62-70` — BuildResult data shape

  **Acceptance Criteria**:
  - [ ] ResultScreen has 4 tabs: Cut List, Glass, Weights, Cost
  - [ ] Cut List groups parts by category with Card component
  - [ ] Glass tab hidden when no glass data
  - [ ] Weights tab shows weight breakdown
  - [ ] Cost tab shows empty state (not broken)
  - [ ] "Edit" button navigates back to Editor preserving inputs
  - [ ] Uses theme tokens (no hardcoded styles)
  - [ ] TypeScript compiles

  **QA Scenarios**:
  ```
  Scenario: Verify tabs hide when no data
    Tool: Bash
    Preconditions: ResultScreen implemented
    Steps:
      1. Check how Glass tab visibility is determined (should check glass.height > 0 or similar)
      2. Check how Weights tab visibility is determined
      3. Run: grep -E "glass\.|weights\." apps/mobile/src/screens/ResultScreen.tsx
      4. Assert: conditional rendering logic found
    Expected Result: Empty tabs are hidden, not shown with zeros
    Evidence: .sisyphus/evidence/task-42-conditional-tabs.txt
  ```

  **Commit**: YES (groups with T41, T43 in Wave 4)
  - Message: `feat(mobile): restructure ResultScreen with tabs and progressive disclosure`
  - Files: `apps/mobile/src/screens/ResultScreen.tsx`

- [ ] 43. Implement tablet-responsive layout

  **What to do**:
  - Create `apps/mobile/src/hooks/useLayout.ts`:
    - `useIsTablet()`: returns `true` when `useWindowDimensions().width >= 768`
    - `useLayout()`: returns `{ isTablet, width, height }`
  - Update `EditorScreen`: when `isTablet` → inputs on left (40%), SVG preview on right (60%)
  - Update `ResultScreen`: when `isTablet` → tabs displayed as side-panel + detail view
  - Enforce minimum touch target 44pt on all interactive elements (adjust Button, InputField sizes at tablet)
  - Scale typography: 1.2× base size on tablet
  - Verify: TypeScript compiles

  **Must NOT do**:
  - Do NOT install react-native-responsive or similar library — use built-in useWindowDimensions
  - Do NOT implement landscape-specific layout — portrait tablet only for v2

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Responsive layout implementation with breakpoint detection and adaptive component sizing
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Responsive layout adaptation
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with T36-T42, T44-T45)
  - **Blocks**: None
  - **Blocked By**: T35, T39

  **References**:
  - T35 output: Tablet layout spec
  - React Native docs: `https://reactnative.dev/docs/usewindowdimensions` — useWindowDimensions hook
  - T39 output: Component library — Components that need adaptive sizing

  **Acceptance Criteria**:
  - [ ] `useIsTablet()` hook returns true when width ≥ 768
  - [ ] EditorScreen shows side-by-side layout on tablet
  - [ ] Touch targets are ≥44pt on tablet
  - [ ] Typography scales appropriately on tablet
  - [ ] TypeScript compiles

  **QA Scenarios**:
  ```
  Scenario: Verify tablet hook detects width correctly
    Tool: Bash
    Preconditions: Hook implemented
    Steps:
      1. Run: grep "768" apps/mobile/src/hooks/useLayout.ts
      2. Assert: match found (breakpoint defined)
      3. Run: pnpm --filter @carpenters-mate/mobile exec tsc --noEmit
      4. Assert: exit code 0
    Expected Result: Breakpoint logic compiles cleanly
    Evidence: .sisyphus/evidence/task-43-tablet-hook.txt
  ```

  **Commit**: YES (groups with T41-T42 in Wave 4)
  - Message: `feat(mobile): implement tablet-responsive layout with adaptive sizing`
  - Files: `apps/mobile/src/hooks/useLayout.ts`, `apps/mobile/src/screens/EditorScreen.tsx`, `apps/mobile/src/screens/ResultScreen.tsx`

- [ ] 44. Implement project persistence — AsyncStorage with typed keys

  **What to do**:
  - Install `@react-native-async-storage/async-storage` in `apps/mobile`
  - Create `apps/mobile/src/services/ProjectStore.ts`:
    - `saveProject(project: SavedProject): Promise<void>` — serializes and stores
    - `loadProject(id: string): Promise<SavedProject | null>`
    - `listProjects(): Promise<SavedProjectSummary[]>` — returns id, name, templateId, savedAt
    - `deleteProject(id: string): Promise<void>`
    - Keys: `@carpentersmate/projects/{id}` for individual, `@carpentersmate/projects-index` for listing
  - Define `SavedProject` type: `{ id: string; name: string; templateId: string; inputs: Record<string, number>; selects: Record<string, string>; savedAt: string }`
  - Add "Save Project" button to EditorScreen (in bottom bar, next to Calculate)
  - Add project list to HomeScreen: show recent projects with name, template, date; tap to load
  - Loading state while AsyncStorage reads

  **Must NOT do**:
  - Do NOT implement cloud sync — local only
  - Do NOT store BuildResult — store inputs only; recalculate on load

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Cross-screen state management with AsyncStorage and typed key schema
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with T36-T43, T45)
  - **Blocks**: None
  - **Blocked By**: T39

  **References**:
  - AsyncStorage docs: `https://react-native-async-storage.github.io/async-storage/docs/usage` — API reference
  - `apps/mobile/src/screens/HomeScreen.tsx` — Where project list will be added
  - `apps/mobile/src/screens/EditorScreen.tsx` — Where "Save" button will be added

  **Acceptance Criteria**:
  - [ ] `ProjectStore.ts` with save/load/list/delete functions
  - [ ] Typed key schema: `@carpentersmate/projects/` prefix
  - [ ] "Save Project" button in EditorScreen
  - [ ] Project list on HomeScreen with tap-to-load
  - [ ] Loading state during AsyncStorage operations
  - [ ] TypeScript compiles

  **QA Scenarios**:
  ```
  Scenario: Verify save and load round-trip
    Tool: Bash
    Preconditions: ProjectStore implemented
    Steps:
      1. Run test: save a project with known inputs, load it, assert inputs match
      2. Verify via grep: "ProjectStore" in EditorScreen.tsx and HomeScreen.tsx
      3. Assert: both screens reference the store
    Expected Result: Save/load round-trip works
    Evidence: .sisyphus/evidence/task-44-persistence.txt
  ```

  **Commit**: YES (groups with T45 in Wave 4)
  - Message: `feat(mobile): add project persistence with AsyncStorage`
  - Files: `apps/mobile/src/services/ProjectStore.ts`, `apps/mobile/src/screens/HomeScreen.tsx`, `apps/mobile/src/screens/EditorScreen.tsx`, `apps/mobile/package.json`

- [ ] 45. Add empty/loading/error states to pricing data fetch

  **What to do**:
  - Update `TimberApiService.ts` to return typed result: `{ data: T | null; loading: boolean; error: string | null }`
  - Wrap the fetch in a try/catch with loading state management
  - Update `ResultScreen` Cost tab:
    - **Loading**: Show `LoadingState` (skeleton-card variant from T40) while prices load
    - **Error**: Show `ErrorState` with message + retry button
    - **Empty**: Show `EmptyState` when prices loaded but no matching products
    - **Success**: Show price data (placeholder for now, real data from T50/T51)
  - Add `usePricing` hook: `{ prices: PricedPart[] | null; isLoading: boolean; error: string | null; refetch: () => void }`

  **Must NOT do**:
  - Do NOT implement pricing logic — just the state management for the fetch

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: State management wrapper around existing API service — straightforward
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with T36-T44)
  - **Blocks**: None
  - **Blocked By**: T40

  **References**:
  - `apps/mobile/src/services/TimberApiService.ts` — Existing API service to wrap
  - T40 output: LoadingState, ErrorState, EmptyState components
  - React hooks docs: `https://react.dev/reference/react/useState` — useState for loading/error

  **Acceptance Criteria**:
  - [ ] `TimberApiService` returns loading/error/data tuple
  - [ ] `usePricing` hook manages fetch lifecycle
  - [ ] Cost tab shows LoadingState during fetch
  - [ ] Cost tab shows ErrorState on fetch failure
  - [ ] Cost tab shows EmptyState when no matching products
  - [ ] TypeScript compiles

  **QA Scenarios**:
  ```
  Scenario: Verify error state shows retry option
    Tool: Bash
    Preconditions: usePricing hook implemented
    Steps:
      1. Check usePricing hook for error state handling
      2. Verify ErrorState component has onRetry prop
      3. Run: grep "onRetry\|refetch" apps/mobile/src/hooks/usePricing.ts
      4. Assert: retry/refetch mechanism found
    Expected Result: Error state includes retry functionality
    Evidence: .sisyphus/evidence/task-45-error-retry.txt
  ```

  **Commit**: YES (groups with T44 in Wave 4)
  - Message: `feat(mobile): add loading, error, and empty states to pricing data fetch`
  - Files: `apps/mobile/src/services/TimberApiService.ts`, `apps/mobile/src/hooks/usePricing.ts`, `apps/mobile/src/screens/ResultScreen.tsx`

- [ ] 46. Implement SKU matcher — dimensions → nearest product lookup

  **What to do**:
  - Create `packages/pricing-engine/src/matcher.ts`
  - Implement `findNearestProduct(parts: CutPart[], products: TimberPrice[]): PricedPart[]`
  - For each `CutPart`: find the `TimberPrice` with the closest matching dimensions (width, thickness)
  - Matching strategy: exact match first → nearest by Euclidean distance in (width, thickness) space → fallback to same category
  - Handle dimension tolerance: ±5mm considered close enough for "near match"
  - Handle no match: return `{ ...pricedPart, sku: "N/A", unitPrice: 0, totalPrice: 0 }` with warning
  - **TDD**: Write tests first (RED):
    - Exact match: product with same width/thickness → selected
    - Near match: product within 5mm tolerance → selected over exact-category product further away
    - No match: no product in same category → returns N/A with zero price
    - Multiple matches: closest Euclidean distance wins
    - Empty product list: returns all N/A
  - **GREEN**: Implement to pass tests

  **Must NOT do**:
  - Do NOT call external APIs — matcher is pure function: inputs → outputs
  - Do NOT round prices — return exact values from product data

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Matching algorithm with Euclidean distance, tolerance, and fallback logic — moderate algorithmic complexity
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 5 (with T47-T51)
  - **Blocks**: T50, T51
  - **Blocked By**: T5, T18

  **References**:
  - T18 output: `packages/pricing-engine/src/types.ts` — PricedPart, Supplier, PricedBuildResult types
  - `packages/shared-types/src/index.ts` — CutPart (width, thickness, category fields), TimberPrice (size field)
  - `apps/api/src/timber/timber.entity.ts` — Timber entity to understand price data shape

  **Acceptance Criteria**:
  - [ ] `findNearestProduct()` function exported from matcher.ts
  - [ ] Tests cover: exact match, near match, no match, multiple candidates, empty product list
  - [ ] Dimension tolerance is 5mm
  - [ ] Fallback N/A partner has zero price and "N/A" SKU
  - [ ] All tests pass: `pnpm --filter @carpenters-mate/pricing-engine test -- matcher`

  **QA Scenarios**:
  ```
  Scenario: Verify exact match is preferred
    Tool: Bash
    Preconditions: Matcher implemented, tests written
    Steps:
      1. Run: pnpm --filter @carpenters-mate/pricing-engine test -- matcher 2>&1
      2. Assert: exit code 0
      3. Assert: test output includes test for exact match scenario
    Expected Result: Exact match takes priority over near matches
    Evidence: .sisyphus/evidence/task-46-exact-match.txt

  Scenario: Verify no-match fallback
    Tool: Bash
    Preconditions: Matcher tests exist
    Steps:
      1. Check test for empty product list
      2. Run: pnpm --filter @carpenters-mate/pricing-engine test -- matcher 2>&1
      3. Assert: test for "no match" scenario passes
    Expected Result: Graceful handling of unmatched parts
    Evidence: .sisyphus/evidence/task-46-no-match.txt
  ```

  **Commit**: YES (groups with T47 in Wave 5)
  - Message: `feat(pricing): implement SKU matcher with dimension-based nearest product lookup`
  - Files: `packages/pricing-engine/src/matcher.ts`, `packages/pricing-engine/src/__tests__/matcher.spec.ts`

- [ ] 47. Implement multi-supplier abstraction — interface + Savoy implementation

  **What to do**:
  - Create `packages/pricing-engine/src/suppliers/Supplier.ts`:
    - `Supplier` interface: `{ id: string; name: string; fetchPrices(category: string): Promise<TimberPrice[]> }`
  - Create `packages/pricing-engine/src/suppliers/SavoySupplier.ts`:
    - Implements `Supplier` with `id: "savoy"`, `name: "Savoy Timber"`
    - `fetchPrices()` calls `apps/api` endpoint: `GET /api/timber?category=X` (with API key)
    - Transforms API response to `TimberPrice[]`
  - Create `packages/pricing-engine/src/PricingEngine.ts`:
    - `PricingEngine` class: takes array of `Supplier`, calls `fetchPrices` for each, runs `findNearestProduct`, merges results
    - Returns `PricedBuildResult` with `totalCost` and per-supplier breakdown
  - **TDD**: Write tests with mock suppliers (no real API calls)

  **Must NOT do**:
  - Do NOT implement additional suppliers (Travis Perkins etc.) — only Savoy for v2
  - Do NOT make real HTTP calls in tests — use mock suppliers

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Multi-supplier abstraction with orchestrator pattern and TDD
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 5 (with T46, T48-T51)
  - **Blocks**: T50
  - **Blocked By**: T18

  **References**:
  - T18 output: `packages/pricing-engine/src/types.ts` — Supplier interface to implement
  - `apps/api/src/timber/timber.controller.ts` — API endpoints to call from SavoySupplier
  - T46 output: `matcher.ts` — findNearestProduct to use in PricingEngine

  **Acceptance Criteria**:
  - [ ] `Supplier` interface defined with id, name, fetchPrices
  - [ ] `SavoySupplier` implements Supplier, calls API endpoint
  - [ ] `PricingEngine` orchestrates multiple suppliers
  - [ ] Tests use mock suppliers, all pass
  - [ ] `PricedBuildResult` includes `totalCost` and per-part pricing
  - [ ] `pnpm --filter @carpenters-mate/pricing-engine test` passes

  **QA Scenarios**:
  ```
  Scenario: Verify PricingEngine merges results from multiple suppliers
    Tool: Bash
    Preconditions: PricingEngine implemented, tests exist
    Steps:
      1. Run: pnpm --filter @carpenters-mate/pricing-engine test 2>&1
      2. Assert: exit code 0
      3. Assert: test with 2 mock suppliers passes
    Expected Result: Multi-supplier orchestration works
    Evidence: .sisyphus/evidence/task-47-multi-supplier.txt

  Scenario: Verify SavoySupplier transforms API response correctly
    Tool: Bash
    Preconditions: SavoySupplier implemented
    Steps:
      1. Run: grep "api/timber" packages/pricing-engine/src/suppliers/SavoySupplier.ts
      2. Assert: match found (calls correct endpoint)
    Expected Result: Supplier targets correct API endpoint
    Evidence: .sisyphus/evidence/task-47-savoy-endpoint.txt
  ```

  **Commit**: YES (groups with T46 in Wave 5)
  - Message: `feat(pricing): implement multi-supplier abstraction with Savoy integration`
  - Files: `packages/pricing-engine/src/suppliers/`, `packages/pricing-engine/src/PricingEngine.ts`

- [ ] 48. Add price history tracking — price_snapshots table + API endpoint

  **What to do**:
  - Create `apps/api/src/timber/price-snapshot.entity.ts`:
    - `PriceSnapshot` entity: `id`, `timberId` (FK to timber), `price`, `scrapedAt`, `wasAvailable`
    - Relationship: many-to-one with Timber entity
  - Update scraper to insert a `PriceSnapshot` row on each scrape (after upsert)
  - Add `GET /api/timber/:id/history` endpoint: returns price history for a specific product
    - Response: `{ productId: number, history: { price: number, date: string }[] }`
  - Add `GET /api/timber/prices/latest` endpoint: returns latest prices with `lastVerified` timestamps
  - **TDD**: Write tests for new endpoints + snapshot creation during scrape
  - Update `shared-types` with `PriceSnapshot` interface

  **Must NOT do**:
  - Do NOT delete old snapshots — keep all history
  - Do NOT change the existing scrape flow significantly — just add the snapshot INSERT

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Database entity creation, relationship mapping, new API endpoints, TDD
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 5 (with T46, T47, T49-T51)
  - **Blocks**: T49
  - **Blocked By**: T12

  **References**:
  - `apps/api/src/timber/timber.entity.ts` — Parent entity to reference
  - `apps/api/src/timber/timber.service.ts:106-123` — Scraper save method to extend with snapshot insert
  - `apps/api/src/timber/timber.controller.ts` — Controller to add new endpoints

  **Acceptance Criteria**:
  - [ ] `PriceSnapshot` entity with FK to Timber
  - [ ] Scraper inserts snapshot on each scrape run
  - [ ] `GET /api/timber/:id/history` returns price history array
  - [ ] `GET /api/timber/prices/latest` returns latest prices with timestamps
  - [ ] Tests pass for new endpoints
  - [ ] TypeScript compiles

  **QA Scenarios**:
  ```
  Scenario: Verify snapshot is created during scrape
    Tool: Bash
    Preconditions: Scraper updated, Postgres running
    Steps:
      1. Trigger a scrape
      2. Query: SELECT COUNT(*) FROM price_snapshot
      3. Assert: count > 0 (snapshots created)
    Expected Result: Each scraped product gets a price snapshot
    Evidence: .sisyphus/evidence/task-48-snapshot-created.txt

  Scenario: Verify history endpoint returns data
    Tool: Bash (curl)
    Preconditions: API running, snapshots exist
    Steps:
      1. Run: curl -s -H "x-api-key: test-key" http://localhost:3000/api/timber/1/history
      2. Assert: HTTP 200, JSON array with price and date fields
    Expected Result: History endpoint works
    Evidence: .sisyphus/evidence/task-48-history-endpoint.txt
  ```

  **Commit**: YES (groups with T49 in Wave 5)
  - Message: `feat(api): add price history tracking with snapshots and history endpoint`
  - Files: `apps/api/src/timber/price-snapshot.entity.ts`, `apps/api/src/timber/timber.service.ts`, `apps/api/src/timber/timber.controller.ts`

- [ ] 49. Add "last verified" badge component

  **What to do**:
  - Implement `PriceBadge` component in `apps/mobile/src/components/ui/` per T19 design spec:
    - Shows last-verified timestamp from pricing data
    - Variants:
      - `"verified"` (green): price verified within 25 hours
      - `"estimated"` (amber): price > 25 hours old
      - `"stale"` (red): price > 7 days old
      - `"unavailable"` (gray): no pricing data
    - Shows supplier name + "Last verified: X hours/days ago"
    - Tappable: shows tooltip/info about the data source
  - Use theme tokens for variant colors
  - Write unit test: each variant renders correct color and text

  **Must NOT do**:
  - Do NOT hardcode the 25-hour/7-day thresholds — use named constants

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Visual badge component with time-based variant logic and design spec fidelity
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Polished badge UI with variant states
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 5 (with T46-T48, T50-T51)
  - **Blocks**: T50
  - **Blocked By**: T39, T48

  **References**:
  - T19 output: Component catalog — PriceBadge specification
  - T39 output: Existing UI component patterns
  - T48 output: API endpoint returning lastVerified timestamps

  **Acceptance Criteria**:
  - [ ] PriceBadge renders all 4 variants (verified, estimated, stale, unavailable)
  - [ ] Variant colors from theme tokens (green, amber, red, gray)
  - [ ] Shows "Last verified: X ago" relative time
  - [ ] Thresholds: 25h for verified/stale boundary, 7d for stale/unavailable boundary
  - [ ] TypeScript compiles

  **QA Scenarios**:
  ```
  Scenario: Verify badge shows correct variant for date
    Tool: Bash
    Preconditions: PriceBadge implemented
    Steps:
      1. Check component for variant calculation logic
      2. Verify: date within 25h → "verified"
      3. Verify: date > 25h, < 7d → "estimated" (or whatever naming)
      4. Assert: all threshold variants implemented
    Expected Result: Badge reflects data freshness accurately
    Evidence: .sisyphus/evidence/task-49-badge-variants.txt
  ```

  **Commit**: YES (groups with T48 in Wave 5)
  - Message: `feat(mobile): add last-verified price badge with time-based variants`
  - Files: `apps/mobile/src/components/ui/PriceBadge.tsx`

- [ ] 50. Build cost breakdown UI — line items × price with total

  **What to do**:
  - Create `apps/mobile/src/components/ui/CostBreakdown.tsx`:
    - Receives `PricedBuildResult` as prop
    - Renders a scrollable list of line items: each row = part name + dimensions + unit price + quantity + subtotal
    - Line items grouped by supplier (for future multi-supplier, but currently just Savoy)
    - Shows per-supplier subtotal if multiple suppliers
    - Bottom: **Total Project Cost** in prominent text
    - For parts with `sku: "N/A"`: show "Price unavailable" in muted text
  - Use T39 components: Card, SectionHeader
  - Use T49: PriceBadge for supplier freshness
  - Use theme tokens for all styling
  - Handle empty state: "Pricing data not yet loaded" + "Refresh" button

  **Must NOT do**:
  - Do NOT fetch pricing data — component receives data as prop
  - Do NOT format currency as anything other than GBP (£)

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Data-dense cost breakdown UI — line items, grouped by supplier, with totals
  - **Skills**: [`frontend-design`]
    - `frontend-design`: Clean, readable financial data display
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (depends on matcher and badge)
  - **Parallel Group**: Wave 5 (with T46-T49, T51)
  - **Blocks**: T51
  - **Blocked By**: T46, T47, T49

  **References**:
  - T46 output: `findNearestProduct` — Produces PricedPart[] data
  - T47 output: `PricingEngine` — Produces PricedBuildResult
  - T49 output: PriceBadge component
  - T18 output: `PricedBuildResult` type — Data shape
  - T39 output: Card, SectionHeader components

  **Acceptance Criteria**:
  - [ ] CostBreakdown component renders line items for each part
  - [ ] Each row: part name, dimensions, unit price, qty, subtotal
  - [ ] Total at bottom in prominent styling
  - [ ] N/A parts shown with "Price unavailable"
  - [ ] Empty state when no pricing data
  - [ ] All styling from theme tokens
  - [ ] TypeScript compiles

  **QA Scenarios**:
  ```
  Scenario: Verify total is sum of subtotals
    Tool: Bash
    Preconditions: CostBreakdown implemented
    Steps:
      1. Check total calculation logic (should be sum of all pricedPart.totalPrice)
      2. Run: grep "totalCost\|reduce" apps/mobile/src/components/ui/CostBreakdown.tsx
      3. Assert: total is computed from line items, not separate data
    Expected Result: Total equals sum of all line items
    Evidence: .sisyphus/evidence/task-50-total-calculation.txt
  ```

  **Commit**: YES (groups with T51 in Wave 5)
  - Message: `feat(mobile): add cost breakdown UI with line items and total`
  - Files: `apps/mobile/src/components/ui/CostBreakdown.tsx`

- [ ] 51. Wire pricing engine to ResultScreen cost tab

  **What to do**:
  - Update `apps/mobile/src/services/TimberApiService.ts`:
    - Add `getPricing(buildResult: BuildResult): Promise<PricedBuildResult>` method
    - Calls API: `GET /api/timber?category=X` for each needed category
    - Creates `SavoySupplier` → `PricingEngine` → calls `engine.price(buildResult)`
  - Update `apps/mobile/src/hooks/usePricing.ts` (from T45):
    - Use `TimberApiService.getPricing()` to fetch + match
    - Return `PricedBuildResult | null`
  - Update ResultScreen Cost tab:
    - Replace EmptyState placeholder with `CostBreakdown` component (T50)
    - Pass `pricedBuildResult` from hook
    - Add `PriceBadge` (T49) showing data freshness
  - Full flow test: Edit inputs → Calculate → Result shows Cost tab with real prices

  **Must NOT do**:
  - Do NOT call pricing engine directly in the component — go through service + hook

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Cross-package integration — wiring pricing engine to API service to UI components
  - **Skills**: []
  - **Skills Evaluated but Omitted**: None needed

  **Parallelization**:
  - **Can Run In Parallel**: NO (depends on all pricing + UI components)
  - **Parallel Group**: Wave 5 (with T46-T50)
  - **Blocks**: None (last implementation task before verification)
  - **Blocked By**: T36, T42, T46, T50

  **References**:
  - `apps/mobile/src/services/TimberApiService.ts` — API service to extend
  - `apps/mobile/src/hooks/usePricing.ts` — Hook from T45 to update
  - `apps/mobile/src/screens/ResultScreen.tsx` — Cost tab from T42
  - T50 output: CostBreakdown component
  - T47 output: PricingEngine, SavoySupplier
  - `apps/api/src/timber/timber.controller.ts` — API endpoint to call

  **Acceptance Criteria**:
  - [ ] `TimberApiService.getPricing()` returns `PricedBuildResult`
  - [ ] `usePricing` hook returns pricing data + loading/error states
  - [ ] ResultScreen Cost tab shows CostBreakdown with real data
  - [ ] PriceBadge shows supplier freshness
  - [ ] Full flow: Editor → Calculate → Result → Cost tab shows prices
  - [ ] TypeScript compiles

  **QA Scenarios**:
  ```
  Scenario: Verify end-to-end pricing flow
    Tool: Bash (curl to API)
    Preconditions: API running, pricing data in DB, mobile app wired
    Steps:
      1. Start API
      2. Call: curl -s -H "x-api-key: test-key" http://localhost:3000/api/timber?category=redwood
      3. Assert: response has products with prices
      4. Check that mobile app can consume this data via TimberApiService
    Expected Result: API returns pricing data that feeds into UI
    Evidence: .sisyphus/evidence/task-51-e2e-pricing.txt

  Scenario: Verify Cost tab integration
    Tool: Bash
    Preconditions: All components wired
    Steps:
      1. Run: grep "CostBreakdown" apps/mobile/src/screens/ResultScreen.tsx
      2. Assert: match found
      3. Run: grep "usePricing" apps/mobile/src/screens/ResultScreen.tsx
      4. Assert: match found
    Expected Result: Cost tab is fully wired to pricing engine
    Evidence: .sisyphus/evidence/task-51-cost-tab-wired.txt
  ```

  **Commit**: YES (groups with T50 in Wave 5)
  - Message: `feat: wire pricing engine to ResultScreen cost tab end-to-end`
  - Files: `apps/mobile/src/services/TimberApiService.ts`, `apps/mobile/src/hooks/usePricing.ts`, `apps/mobile/src/screens/ResultScreen.tsx`

---

## Final Verification Wave (MANDATORY — after ALL implementation tasks)

> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
>
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback → fix → re-run → present again → wait for okay.

- [ ] F1. **Plan Compliance Audit** — `oracle`
  Read the plan end-to-end. For each "Must Have": verify implementation exists (read file, curl endpoint, run command). For each "Must NOT Have": search codebase for forbidden patterns — reject with file:line if found. Check evidence files exist in `.sisyphus/evidence/`. Compare deliverables against plan.
  Output: `Must Have [N/N] | Must NOT Have [N/N] | Tasks [N/N] | VERDICT: APPROVE/REJECT`

- [ ] F2. **Code Quality Review** — `unspecified-high`
  Run `pnpm type-check` + `pnpm lint` + `pnpm test`. Review all changed files for: `as any`/`@ts-ignore`, empty catches, `console.log` in prod, commented-out code, unused imports. Check AI slop: excessive comments, over-abstraction, generic names (`data`/`result`/`item`/`temp`). Verify no circular deps between packages.
  Output: `Build [PASS/FAIL] | Lint [PASS/FAIL] | Tests [N pass/N fail] | Files [N clean/N issues] | VERDICT`

- [ ] F3. **Real Manual QA** — `unspecified-high` (+ `playwright` skill if web render needed)
  Start from clean state. Execute EVERY QA scenario from EVERY task — follow exact steps, capture evidence. Test cross-task integration: geometry → cut-list → pricing → UI. Test edge cases: zero dimensions, negative values, missing API key, rate limit response, stale price data badge.
  Output: `Scenarios [N/N pass] | Integration [N/N] | Edge Cases [N tested] | VERDICT`

- [ ] F4. **Scope Fidelity Check** — `deep`
  For each task: read "What to do", read actual diff (git log/diff). Verify 1:1 — everything in spec was built (no missing), nothing beyond spec was built (no creep). Check "Must NOT do" compliance. Detect cross-task contamination: Task N touching Task M's files unaccounted. Flag unaccounted changes.
  Output: `Tasks [N/N compliant] | Contamination [CLEAN/N issues] | Unaccounted [CLEAN/N files] | VERDICT`

---

## Commit Strategy

- **Wave 1**: `chore: set up monorepo foundations and clean repo` — `.gitignore`, workspace configs, moved dirs
- **Wave 2**: `feat: migrate to Postgres, refactor scraper, add contract tests` — TypeORM config, scraper module
- **Wave 3**: `feat: geometry engine v2 with full TDD coverage` — `packages/geometry-engine/`
- **Wave 4**: `feat: design system, component library, redesigned screens` — `apps/mobile/src/theme.ts`, components
- **Wave 5**: `feat: pricing engine with multi-supplier support and cost UI` — `packages/pricing-engine/`
- **FINAL**: `chore: verification fixes and polish` — any fixes from F1-F4 review
- Pre-commit: `pnpm lint && pnpm type-check && pnpm test`

---

## Success Criteria

### Verification Commands
```bash
pnpm lint                        # Expected: zero errors
pnpm type-check                  # Expected: zero errors
pnpm test                        # Expected: all pass, geometry ≥95% coverage
pnpm build                       # Expected: all packages + apps build
curl http://localhost:3000/api/health/scrape  # Expected: { status: "ok", lastScrape: "ISO date" }
curl -H "x-api-key: test" http://localhost:3000/api/timber/categories  # Expected: 200 with categories array
curl http://localhost:3000/api/timber/categories                        # Expected: 401
cd apps/mobile && npx expo export --platform web                        # Expected: builds without error
```

### Final Checklist
- [ ] All 9 debug-scrape files deleted
- [ ] No `*.db`, `*.log` files tracked by git
- [ ] All "Must Have" items present
- [ ] All "Must NOT Have" items absent
- [ ] All 4 geometry templates pass property-based tests
- [ ] CI passes on `main` branch
- [ ] API returns correct rate-limit headers
- [ ] Scraper contract test verifies data integrity
- [ ] Design tokens consumed by all new UI components
- [ ] Editor screen shows annotated SVG preview
- [ ] Result screen shows tabs: Cut List, Glass, Weights, Cost
- [ ] Tablet layout renders side-by-side Editor + Preview
- [ ] Projects persist across app restarts (AsyncStorage)
- [ ] Price badges show "last verified" date
