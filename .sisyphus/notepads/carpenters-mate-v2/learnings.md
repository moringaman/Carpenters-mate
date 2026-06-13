# Learnings — carpenters-mate-v2

## Project Structure
- `timber-api/` → NestJS 11 API with TypeORM SQLite, Puppeteer scraper, daily cron
- `TimberScale/` → Expo 54 / RN 0.81 mobile app with geometry engine (geometry.ts 983 lines)
- No monorepo tooling yet — two independent package.jsons
- 9 debug-scrape*.js files committed at timber-api root (to be deleted in T1)
- `server.log` and `timber.db` also committed — gitignored in T1

## Key Files
- `TimberScale/src/utils/geometry.ts` — 983 lines, core IP, zero tests
- `TimberScale/src/types/index.ts` — All shared types (currently mobile-only)
- `timber-api/src/timber/timber.service.ts` — Scraper + CRUD, delete-then-save pattern (data-loss risk)
- `timber-api/src/timber/timber.entity.ts` — Timber entity with TimberCategory enum
- `TimberScale/src/theme.ts` — 47-line theme (needs expansion)
- `TimberScale/App.tsx` — Root navigation (react-navigation native-stack)

## Packages Already Installed
- cheerio: already in timber-api package.json (scraper refactor doesn't need new deps)
- react-native-svg: already in TimberScale (SVG preview ready to use)
- puppeteer: in timber-api (keep as fallback, not primary)

## Technology Decisions
- Monorepo: pnpm workspaces + Turborepo
- DB: PostgreSQL via Railway managed service
- Auth: Simple API key guard (x-api-key header)
- Tests: Jest + ts-jest across all packages
- Tab navigation in Result screen: custom tab bar (pressable row) — no new nav lib
- Theme: static frozen object, no context overhead
- Storage: @react-native-async-storage/async-storage (Expo compatible)

## Wave 1 Tasks (All Parallel)
T1: Clean repo (delete debug scrapers, logs, DBs, update gitignore)
T2: Create pnpm workspace root
T3: Move timber-api → apps/api
T4: Move TimberScale → apps/mobile
T5: Extract shared types → packages/shared-types
T6: Set up GitHub Actions CI
T7: Write project README
T8: Write apps/api README
T9: [DESIGNER] Design tokens
T10: [DESIGNER] Theme architecture

## T1 Cleanup Completed (2026-06-13)
- Deleted all 9 debug-scrape*.js files from timber-api/
- Deleted timber-api/server.log and timber-api/timber.db
- Created root .gitignore with: node_modules/, dist/, build/, .env, *.log, *.db, debug-*, .DS_Store, .pnpm-store/, .turbo/
- Created timber-api/.gitignore with NestJS defaults + *.log, *.db, debug-*
- Verified: `git ls-files | grep -E '(debug-scrape|\.log$|\.db$)'` returns 0 results
- Tested gitignore: created test.log, test.db, debug-test.js — all properly ignored
- Evidence saved to .sisyphus/evidence/task-1-clean-status.txt

## T5 Shared Types Package Completed (2026-06-13)
- Created packages/shared-types/ as a pnpm workspace package
- Package: @carpenters-mate/shared-types v0.0.1
- Source files: materials.ts, template.ts, geometry.ts, pricing.ts, health.ts, index.ts
- Types moved from apps/mobile/src/types/index.ts (originals kept in place, not deleted)
- TimberPrice matches apps/api/src/timber/timber.entity.ts columns
- pnpm workspace already configured (pnpm-workspace.yaml had packages/* glob)
- Note: design-tokens.ts was present in src/ (placed by T10 parallel task) — tsc still passes
- Evidence: .sisyphus/evidence/task-5-importable.txt

## T4 Move TimberScale → apps/mobile (2026-06-13)
- Successfully moved TimberScale/ to apps/mobile/
- Updated package.json name to "@carpenters-mate/mobile"
- Configured tsconfig.json with Expo base + path mappings for @carpenters-mate/shared-types
- pnpm install succeeded, node_modules populated
- TypeScript compilation has 12 pre-existing type errors in UI code:
  - UI components pass color objects (e.g., colors.primary) to React Native components expecting string colors
  - These are bugs in the original TimberScale code, not structural issues with the move
  - Fixing requires updating UI code (blocked by "DO NOT change source files" constraint)
  - Recommend: Create separate task to fix color usage in UI components (T11)
- Move itself is complete and functional
- The relative path from apps/mobile/src/theme.ts to packages/shared-types/src/design-tokens.ts is ../../../packages/shared-types/src/design-tokens, not ../../packages/shared-types/src/design-tokens.

## T3 Move timber-api → apps/api (2026-06-13)
- Successfully moved timber-api/ to apps/api/
- Updated package.json name to "@carpenters-mate/api"
- Configured tsconfig.json with proper compilerOptions:
  - rootDir: "./src", outDir: "./dist"
  - experimentalDecorators: true, emitDecoratorMetadata: true
  - lib: ["ES2023", "dom"] (needed for DOM types in scraper code)
  - Relaxed strict settings to match original timber-api behavior
- pnpm install succeeded, node_modules populated (667 packages)
- `pnpm --filter @carpenters-mate/api build` succeeds, dist/ created with compiled JS
- timber-api/ directory no longer exists
- Evidence saved to .sisyphus/evidence/task-3-nest-build.txt

## T13/T14 Scraper Refactor + Transactional Upsert (2026-06-13)
- Created apps/api/src/scraper/ module: scraper.types.ts, cheerio.scraper.ts, puppeteer.scraper.ts, scraper.orchestrator.ts, scraper.module.ts
- ScraperOrchestrator: cheerio-first → if 0 products → warn + fall back to Puppeteer
- CheerioScraper: axios (30s timeout) + cheerio load() — same selectors as puppeteer page.evaluate
- PuppeteerScraper: verbatim extraction from old timber.service.ts (60s timeout)
- timber.service.ts: removed direct puppeteer, injected ScraperOrchestrator via DI
- saveTimberProducts: replaced delete-then-save with entityManager.transaction() upsert on quickCode
- Soft-delete: products absent from scrape → isAvailable = false (never deleted)
- @InjectEntityManager() from @nestjs/typeorm to inject TypeORM EntityManager
- timber.module.ts imports ScraperModule to provide ScraperOrchestrator
- Build: pnpm --filter @carpenters-mate/api build → exit 0
- Evidence: .sisyphus/evidence/task-13-cheerio-extraction.txt, task-14-rollback-safety.txt

## T15 Scraper Contract Tests (2026-06-13)
- Created apps/api/src/scraper/scraper.contract.spec.ts with 6 tests
- T13 partial: dot-notation files already existed (cheerio.scraper.ts, puppeteer.scraper.ts, scraper.orchestrator.ts, scraper.types.ts, scraper.module.ts)
- Added scraper.service.ts with upsertProducts() method (replaces delete-then-save pattern)
- DB tests use better-sqlite3 in-memory via TypeOrmModule.forRoot({ type: 'better-sqlite3', database: ':memory:', synchronize: true })
- GOTCHA: better-sqlite3 native bindings need manual build. Python 3.14 removed distutils — must install node-gyp globally (npm install -g node-gyp) then run node-gyp rebuild in the pnpm virtual store: node_modules/.pnpm/better-sqlite3@12.10.0/node_modules/better-sqlite3/
- jest.mocked(axios.get).mockResolvedValue() pattern works cleanly with Jest 29 + jest.mock('axios')
- Orchestrator fallback tests: spy on class instance methods directly (not the module)
- Evidence: .sisyphus/evidence/task-15-contract-tests-pass.txt
