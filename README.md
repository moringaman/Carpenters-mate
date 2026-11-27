# Carpenter's Mate

> Joinery build plans for tablets: enter the size you're building to and get a 3D model, an exploded view, a cut list, costs and a step-by-step build guide.

[![CI](https://github.com/leonduffus/carpenters-mate/actions/workflows/ci.yml/badge.svg)](https://github.com/leonduffus/carpenters-mate/actions)

## What it does

| Design | Options | 3D build plan |
| :--- | :--- | :--- |
| Face-frame cabinet | doors: double, single or none; shelves | Yes |
| Box sash window | timber species | Yes |
| Plantation shutters | single, double or bi-fold; louvre 63/76/89/114 mm; L-frame, Z-frame or none; front or hidden tilt; species | Yes |
| Bookcase | | Cut list only |
| Panel door | | Cut list only |

For each design with a 3D plan, the app:

- **Builds one model** from your sizes. The 3D view, cut list, cost, glass sizes, sash weights and build steps all come from it, so they always agree.
- **Lets you change sizes:** main sizes on Configure, plus an **Advanced** section for joinery sizes (stile and rail widths, horns, tenons, rebates, beads, gaps and so on). Out-of-range values show a plain message instead of breaking the model.
- **Has a 3D screen** made for landscape tablets, with the 3D view on the left and a side panel on the right with these tabs:
  - **Parts:** tap a part to see its size, cut length, joints and features. Zoom to part, and close-ups of each tenon, horn and mortise.
  - **Steps:** step through the build. Each step moves the camera, highlights the new parts and fades earlier ones.
  - **Sizes:** edit sizes and watch the model and cut list rebuild live.
  - **Cut list:** the parts grouped for cutting.
- **Controls:** drag to orbit, pinch to zoom, two fingers to pan, double-tap to zoom in, plus **+ / − / Fit** buttons and Front, Back, Top and Iso views. The **Explode** slider pulls the model apart. On shutters, the **Louvres** slider tilts the blades.

Screenshots from a Pixel Tablet are in [`docs/previews/`](docs/previews).

## Repository layout

```text
apps/
  mobile/            Expo app (React Native, three.js via @react-three/fiber)
  api/               NestJS API: timber prices (Postgres), Savoy scraper
packages/
  geometry-engine/   Pure TypeScript templates: inputs -> AssemblyModel -> cut list
  pricing-engine/    Matches cut-list parts to timber prices
  shared-types/      Types shared by the app, API and engine
docs/previews/       Tablet screenshots
```

The geometry engine has no UI or 3D code, so it runs the same way in the app, the API and Jest. Each template's `model()` returns an `AssemblyModel` (parts with position, rotation, features and explode direction, plus joints and build steps). `build()` derives the cut list from that model with `cutListFromModel()`.

## Tech stack

| Part | Technology |
| :--- | :--- |
| Mobile and tablet | Expo 54, React Native 0.81, React 19, Hermes |
| 3D | three 0.187, @react-three/fiber 9, expo-gl |
| API | NestJS 11, PostgreSQL, TypeORM, Puppeteer and Cheerio scrapers |
| Monorepo | pnpm workspaces, Turborepo |
| Tests | Jest |
| Hosting | Railway (API) |

## Getting started

### Prerequisites

- Node.js 20 or newer
- pnpm 10 (`corepack enable` picks up the version pinned in `package.json`)
- PostgreSQL, only if you run the API
- Android Studio with the Android SDK and emulator, for the tablet preview (or a real Android tablet with USB debugging)

### Install

```bash
pnpm install
```

### Environment

Only the API needs environment variables. Copy the example and fill it in:

```bash
cp apps/api/.env.example apps/api/.env
```

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | Postgres connection string |
| `API_KEY` | Key the app sends to the API (`/health` is open) |
| `SENTRY_DSN` | Optional error reporting |
| `NODE_ENV` | `development` or `production` |

## Scripts

Run these from the repository root.

| Command | What it does |
| :--- | :--- |
| `pnpm dev` | Starts the API (watch mode) and the Expo dev server together |
| `pnpm dev:api` | API only, restarts on change, on port 3000 (or `PORT`) |
| `pnpm dev:mobile` | Expo dev server (Metro) only |
| `pnpm emulator:tablet` | Boots the `Pixel_Tablet` Android emulator |
| `pnpm android` | Builds the Android dev app, installs it on the running emulator or device, and starts Metro |
| `pnpm web` | Runs the app in a browser (mouse wheel zooms the 3D view) |
| `pnpm test` | Runs every package's Jest tests |
| `pnpm type-check` | TypeScript check across the workspace |
| `pnpm lint` | Lints every package |
| `pnpm build` | Builds packages that have a build step (the API) |

Inside a package you can use its own scripts, for example:

```bash
pnpm --filter @carpenters-mate/geometry-engine test       # engine tests only
pnpm --filter @carpenters-mate/api start:prod              # run the built API
pnpm --filter @carpenters-mate/api test:e2e                # API end-to-end tests
```

## Running on a tablet emulator

The app is designed for landscape tablets first. To preview it:

1. **Create a tablet emulator once.** In Android Studio, go to Device Manager, then Create device, Tablet, **Pixel Tablet**, and pick an API 34 or 35 image. Name it `Pixel_Tablet`. From the command line:

   ```bash
   sdkmanager "system-images;android-35;google_apis;x86_64"
   avdmanager create avd -n Pixel_Tablet -d pixel_tablet -k "system-images;android-35;google_apis;x86_64"
   ```

2. **Boot it:**

   ```bash
   pnpm emulator:tablet
   ```

   Rotate it to landscape with the rotate button in the emulator toolbar.

3. **Build and launch the app:**

   ```bash
   pnpm android
   ```

   The first build takes a few minutes. After that, `pnpm dev:mobile` is enough. Press `a` in the Metro terminal to open the app on the emulator.

4. **Open a 3D plan.** On the home screen, tap a **3D Build Plan** card, or configure a design and tap **View in 3D** on its result.

Notes:

- **Use a dev build, not Expo Go.** The app uses native modules (expo-gl), and recent Expo Go releases don't run SDK 54. `pnpm android` makes the dev build. The Android package id is `com.webnostix.TimberScale`.
- **Port already in use:** if 8081 is taken, run `pnpm dev:mobile -- --port 8082`.
- **Edits not reloading:** if Metro doesn't notice code changes on Linux, the file-watch limit is probably used up. Raise it, then restart Metro:

  ```bash
  echo fs.inotify.max_user_watches=524288 | sudo tee -a /etc/sysctl.conf && sudo sysctl -p
  ```

- **Screenshots:**

  ```bash
  adb exec-out screencap -p > docs/previews/my-screen.png
  ```

- **Talking to the API from the emulator:** the emulator reaches your computer at `10.0.2.2`, not `localhost`. Update `API_BASE_URL` in `apps/mobile/src/services/TimberApiService.ts` if prices don't load.

## Adding a design

1. Add a template in `packages/geometry-engine/src/templates/` that implements `Template`, with `inputs` (main and Advanced), `selects`, `build()` and `model()`.
2. In `model()`, add one `PartInstance` per physical part, the `Joint`s between them, and the `BuildStep`s in build order.
3. Get the cut list from the model with `cutListFromModel(model)` so the two can't drift apart.
4. Copy the model tests from `Cabinet.model.spec.ts`. They check that parts sit inside the overall size, don't overlap except at designed joints, match the cut list, and that each part and joint is added exactly once.
5. Export the template from `src/index.ts`. The home screen and the 3D screen pick it up automatically.

## Hermes and three.js

Two small shims let three.js run on Hermes:

- `apps/mobile/metro.config.js` resolves `three` to its ES module build.
- `apps/mobile/src/polyfills.ts` adds `FinalizationRegistry` and `performance.clearMeasures`. It's imported first in `index.ts`.

## License

MIT
