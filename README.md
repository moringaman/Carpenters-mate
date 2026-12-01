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
  site/              Marketing site (Astro): free sample plans, 3D viewer, printable plans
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
- Docker, only if you run the API (it runs Postgres for you; see [Database](#database))
- Android Studio with the Android SDK and emulator, for the tablet preview (or a real Android tablet with USB debugging)

### Install

```bash
pnpm install
```

### Environment

Copy the examples and set the same API key in both:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/mobile/.env.example apps/mobile/.env
```

The API loads `apps/api/.env` itself when it starts (variables already set in your shell win).

| Variable | Where | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | API | Postgres connection string. The example matches the Docker database below |
| `PORT` | API | Port the API listens on. Defaults to 3003, because 3000 to 3002 are often taken |
| `API_KEY` | API | Key every request must send in `x-api-key` (`/health` is open) |
| `SENTRY_DSN` | API | Optional error reporting |
| `NODE_ENV` | API | `development` or `production` |
| `EXPO_PUBLIC_API_KEY` | App | Same value as the API's `API_KEY`, or prices won't load |
| `EXPO_PUBLIC_API_URL` | App | Optional. Overrides the API address, for example your LAN IP for a real tablet |

### Database

The API needs Postgres. `docker-compose.yml` runs Postgres 16 on host port **5437** (5432 is often taken by other projects), with data kept in a named volume.

```bash
pnpm db:up      # start Postgres and wait until it's ready
pnpm db:seed    # load the stub timber price list (safe to run again)
pnpm db:down    # stop it; the data stays in the volume
```

TypeORM creates the tables when the API starts.

### Timber prices

The Cost tab prices a design from real supplier stock:

```bash
pnpm prices:refresh   # fetch current Savoy Timber prices into the database (a minute or two)
```

It reads the MDF, plywood, redwood PAR and whitewood PAR category pages, then each product page, because the category pages only show a "From" price for the smallest piece. Each product page lists every length (PAR) or sheet size with its own price, plus the finished (planed) size. Requests go one at a time with a pause between, and only to pages `robots.txt` allows. The API runs the same job every night at 1am.

How the estimate works (`packages/pricing-engine`):

- **Solid parts** in the chosen species: the smallest finished PAR section at least as big as the part, either way round. Parts are packed into stock lengths, first-fit decreasing, allowing 3 mm saw kerf and 25 mm end trim per length, and each length bought is the cheapest one the cuts fit in.
- **Sheet parts** in the chosen sheet material: parts are nested onto sheets (shelf packing, rotation allowed, 5 mm edge trim), using whichever sheet size works out cheapest.
- **Glass and hardware** are listed but not priced.
- Every line shows what to buy, unit price, line total, source and fetch date. Anything without a match (oak, sapele and accoya aren't sold as PAR by Savoy, or a section bigger than any stock) is shown as not priced with a note, never guessed.

`pnpm db:seed` loads sample prices marked `stub`. They have no sizes, so the estimate ignores them, and a refresh marks them unavailable. Set `CM_DB_PORT` to use another host port, and change `DATABASE_URL` to match.

Check the API and database with `curl localhost:3003/health`.

## Scripts

Run these from the repository root.

| Command | What it does |
| :--- | :--- |
| `pnpm dev` | Builds the shared packages, then starts the API (watch mode) and the Expo dev server together |
| `pnpm dev:api` | Builds the shared packages, then runs the API only, restarting on change, on port 3003 (or `PORT`) |
| `pnpm dev:mobile` | Expo dev server (Metro) only |
| `pnpm db:up` / `db:down` / `db:seed` | Start, stop and seed the local Postgres (see [Database](#database)) |
| `pnpm prices:refresh` | Fetch current timber and sheet prices from Savoy Timber (see [Timber prices](#timber-prices)) |
| `pnpm emulator:tablet` | Boots the `Pixel_Tablet` Android emulator (software rendering: the host-GPU renderer crashes on this machine's NVIDIA driver) |
| `pnpm android` | Builds the Android dev app, installs it on the running emulator or device, and starts Metro |
| `pnpm web` | Runs the app in a browser (mouse wheel zooms the 3D view) |
| `pnpm test` | Runs every package's Jest tests |
| `pnpm type-check` | TypeScript check across the workspace |
| `pnpm lint` | Lints every package |
| `pnpm build` | Builds every package: the shared packages to `dist/` and the API |

Inside a package you can use its own scripts, for example:

```bash
pnpm --filter @carpenters-mate/geometry-engine test       # engine tests only
pnpm --filter @carpenters-mate/api start:prod              # run the built API
pnpm --filter @carpenters-mate/api test:e2e                # API end-to-end tests
```

### Metro port

Metro normally uses port 8081. The mobile scripts (`dev:mobile`, `android`, `web` and `pnpm dev`) pick the first free port from 8081 upward and print it, for example `Metro port: 8082 (8081 is busy)`. To use a set port, pass it yourself (`pnpm dev:mobile -- --port 8090`) or set `RCT_METRO_PORT`.

Once Metro is up, the script also opens the app on every running emulator or USB device that has it installed. It points the app at this Metro (the same setting as Dev Menu, then Change bundle location), forwards the port with `adb reverse`, and relaunches the app. Without this, the debug app would load from port 8081, which may be another project's Metro. Set `CM_NO_AUTO_OPEN=1` to turn it off.

### How the shared packages are consumed

`shared-types`, `geometry-engine` and `pricing-engine` are written in TypeScript and used in two ways:

- **Node (the API, in dev and production)** loads compiled CommonJS from each package's `dist/`. `pnpm build` makes it, and `pnpm dev` / `pnpm dev:api` build it first. After changing `shared-types` while the API is running, run `pnpm build` so the API picks up the change.
- **The app (Metro), TypeScript and Jest** read the `.ts` sources directly (the `react-native`, `browser` and `types` export conditions, plus path mappings in the Jest and tsconfig files), so they never need a build.

Don't commit compiled `.js` or `.d.ts` files next to the sources; `.gitignore` blocks them.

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

   The first build takes a few minutes. You only need to do this again after changing native code or dependencies.

   After that, day to day:

   ```bash
   pnpm db:up            # if the database isn't running
   pnpm emulator:tablet  # if the emulator isn't running
   pnpm dev              # API + Metro; opens the app on the emulator when Metro is ready
   ```

4. **Open a 3D plan.** On the home screen, tap a **3D Build Plan** card, or configure a design and tap **View in 3D** on its result.

Notes:

- **Use a dev build, not Expo Go.** The app uses native modules (expo-gl), and recent Expo Go releases don't run SDK 54. `pnpm android` makes the dev build. The Android package id is `com.webnostix.TimberScale`.
- **Port already in use:** handled for you; see [Metro port](#metro-port).
- **`ENOSPC: System limit for number of file watchers reached`, or edits not reloading:** on Linux, Metro watches the whole monorepo and editors such as VS Code use the same file-watch limit. Raise the limit, then restart Metro:

  ```bash
  echo fs.inotify.max_user_watches=524288 | sudo tee /etc/sysctl.d/60-inotify.conf && sudo sysctl --system
  ```

- **`SDK location not found`:** the scripts fall back to `~/Android/Sdk` when `ANDROID_HOME` isn't set. If your SDK is elsewhere, export `ANDROID_HOME`.

- **Screenshots:**

  ```bash
  adb exec-out screencap -p > docs/previews/my-screen.png
  ```

- **Talking to the API from the emulator:** in dev the app calls `http://10.0.2.2:3003` on Android (the emulator's address for your computer) and `http://localhost:3003` elsewhere. For a real tablet, set `EXPO_PUBLIC_API_URL` to your computer's LAN IP. If prices don't load, check `EXPO_PUBLIC_API_KEY` matches the API's `API_KEY`.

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
