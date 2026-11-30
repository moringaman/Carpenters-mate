// Renders public/thumbs/<slug>.png (plan cards, social previews) from each
// sample's printable page, so thumbnails always match the current engine.
//
//   pnpm --filter @carpenters-mate/site build
//   pnpm --filter @carpenters-mate/site preview   # in another terminal
//   pnpm --filter @carpenters-mate/site thumbnails
//
// Needs Playwright with Chromium installed (not a dependency of the site).
import { writeFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const base = process.env.SITE_PREVIEW ?? 'http://localhost:4321';
const slugs = readdirSync(new URL('../dist/plans/', import.meta.url), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
for (const slug of slugs) {
  await page.goto(`${base}/plans/${slug}/print/?unlocked`);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  const src = await page.$eval('[data-shot="iso"]', (img) => img.src);
  writeFileSync(new URL(`../public/thumbs/${slug}.png`, import.meta.url), Buffer.from(src.split(',')[1], 'base64'));
  console.log('thumbs/' + slug + '.png');
}
await browser.close();
