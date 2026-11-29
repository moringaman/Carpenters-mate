# Deploying the API to Railway

The API (`apps/api`, NestJS + TypeORM) runs on Railway with Railway's Postgres.
The repo holds everything the build needs:

- `railway.json` (repo root): build with `apps/api/Dockerfile`, health check on
  `/health` (it pings the database), restart on failure, and only redeploy when
  the API, `packages/shared-types` or the lockfile change.
- `apps/api/Dockerfile`: pnpm workspace install for the API only, builds
  `shared-types` then the API, and ships a production-only copy
  (`node dist/main.js`). Puppeteer's Chrome is not downloaded; it is only a
  scraper fallback.
- Tables are created from the entities on start (`synchronize`, there are no
  migrations yet).

## One-time setup (Railway dashboard)

1. **New project → Deploy from GitHub repo** → `moringaman/carpenters-mate`,
   branch `main`. Leave the root directory empty (the build needs the whole
   workspace); Railway picks up `railway.json` on its own. In the service's
   **Settings**, the builder should read *Dockerfile* and the Start Command
   should be empty or `node /app/dist/main.js`. The image has no pnpm at run
   time, so a `pnpm ...` start command fails with "executable pnpm not found"
   (`railway.json` sets the start command to stop that happening).
2. **+ New → Database → PostgreSQL** in the same project.
3. On the API service → **Variables**, add:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference, private network) |
   | `API_KEY` | a long random string, e.g. `openssl rand -hex 32` |
   | `NODE_ENV` | `production` (the image sets it too) |
   | `SENTRY_DSN` | optional |

   Don't set `PORT`; Railway provides it. The API refuses to start in
   production without `DATABASE_URL` and `API_KEY`.
4. API service → **Settings → Networking → Generate Domain**. That
   `https://<name>.up.railway.app` is the URL for the mobile build.
5. Check `https://<name>.up.railway.app/health` returns
   `{"status":"ok","database":"up"}`.

## Load prices into the Railway database

Run from your machine against the database's **public** URL (Postgres service
→ Variables → `DATABASE_PUBLIC_URL`):

```sh
DATABASE_URL='<DATABASE_PUBLIC_URL>' pnpm db:seed          # sample rows
DATABASE_URL='<DATABASE_PUBLIC_URL>' pnpm prices:refresh   # real Savoy prices
```

Add `DATABASE_SSL=true` if the connection is refused for lack of TLS.

## Point the mobile build at it

`apps/mobile/eas.json` has `preview` (internal APK) and `production` profiles,
each reading the EAS environment of the same name. Run every `eas` command
from `apps/mobile`, never the repo root: at the root there is no app entry, so
Metro falls back to `expo/AppEntry.js` and fails with "Unable to resolve
module ../../App". The app is already linked to its EAS project
(`extra.eas.projectId` in `apps/mobile/app.json`), so skip `eas init`:

```sh
cd apps/mobile
eas env:create --environment preview --name EXPO_PUBLIC_API_URL \
  --value https://<name>.up.railway.app --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_API_KEY \
  --value <same API_KEY as Railway> --visibility sensitive
eas build -p android --profile preview
```

The key is baked into the app bundle, so it only keeps casual traffic out; it
is not a secret from anyone holding the APK.

## Optional variables

- `ALLOWED_ORIGINS`: CORS origins, `*` (default) or a comma-separated list.
  The native app does not need CORS.
- `DATABASE_SSL`: `true`/`false`. Default: TLS in production except over
  `*.railway.internal`.
- `DB_SYNCHRONIZE`: set `false` once migrations exist.
