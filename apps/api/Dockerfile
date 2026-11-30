# API image for Railway (built from the repo root; see railway.json).
#   docker build -f apps/api/Dockerfile -t carpenters-mate-api .
FROM node:22-slim AS build
WORKDIR /repo
# Pin pnpm to the version in package.json's packageManager.
RUN npm install -g pnpm@10.26.0
# Puppeteer is only a scraper fallback; don't pull Chrome into the image.
ENV PUPPETEER_SKIP_DOWNLOAD=true CI=true

COPY . .
RUN pnpm install --frozen-lockfile --filter "@carpenters-mate/api..."
RUN pnpm --filter "@carpenters-mate/api..." build
# Self-contained copy of the API with production dependencies only
# (deploy packs like npm, which skips the git-ignored dist/, so copy it in).
RUN pnpm --filter @carpenters-mate/api deploy --prod --legacy /out \
 && rm -rf /out/dist && cp -r apps/api/dist /out/dist \
 && test -f /out/dist/main.js \
 && test -f /out/node_modules/@carpenters-mate/shared-types/dist/index.js \
 && test -f /out/node_modules/@carpenters-mate/pricing-engine/dist/index.js

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3003
# railway.json sets the same start command, so a Start Command saved in the
# Railway dashboard (e.g. an auto-detected `pnpm ...`) cannot override it.
CMD ["node", "/app/dist/main.js"]
