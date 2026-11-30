import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

const pkg = (p) => fileURLToPath(new URL(`../../packages/${p}`, import.meta.url));

// Static site: `astro build` writes plain HTML/JS/CSS to dist/, so it can go on
// any static host (Netlify, Cloudflare Pages, GitHub Pages, S3...). Set SITE_URL
// to the production origin for canonical links and the sitemap.
export default defineConfig({
  site: process.env.SITE_URL ?? 'https://carpentersmate.example',
  output: 'static',
  trailingSlash: 'always',
  vite: {
    resolve: {
      // Use the engine's TypeScript source directly, so the site never needs
      // the packages to be built first (their "default" export points at dist/).
      alias: [
        { find: /^@carpenters-mate\/geometry-engine$/, replacement: pkg('geometry-engine/src/index.ts') },
        { find: /^@carpenters-mate\/shared-types$/, replacement: pkg('shared-types/src/index.ts') },
        { find: /^@carpenters-mate\/shared-types\/(.*)$/, replacement: pkg('shared-types/src/$1.ts') },
      ],
    },
  },
});
