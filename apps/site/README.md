# Marketing site

Static marketing site for Carpenter's Mate: free fixed-size sample plans of
popular designs, each with an interactive 3D model, the full cut list and a
printable A4 plan behind an email form, plus calls to action to get the app or
buy a custom-size plan.

Built with [Astro](https://astro.build) (static output) and plain three.js.

```bash
pnpm --filter @carpenters-mate/site dev        # http://localhost:4321
pnpm --filter @carpenters-mate/site build      # writes dist/
pnpm --filter @carpenters-mate/site type-check # astro check
```

## How it works

- **One engine.** `src/lib/samples.ts` lists the samples (template, sizes and
  options). Pages call the geometry engine at build time, so every cut list,
  step and 3D model matches what the app produces for the same sizes. Adding a
  sample is one entry in `SAMPLES`; a size outside the template's range fails
  the build.
- **3D viewer.** `src/viewer/viewer.ts` draws an `AssemblyModel` with three.js.
  Part geometry, colours, explode and camera presets follow the app's
  `AssemblyViewer`, with OrbitControls for mouse and touch. The model is
  embedded as JSON in the page, and three.js loads only when the viewer
  scrolls into view.
- **Printable plan.** `/plans/<slug>/print/` is an A4 print layout (cover with
  3D, exploded and front views rendered in the browser, cut list, tools,
  before-you-start and every build step). People print it or save it as a PDF.
  It asks for an email once; `?unlocked` skips that, for links in emails.
- **Thumbnails.** `public/thumbs/*.png` are rendered from the same models.
  After changing a sample, run `build`, then `preview`, then `thumbnails` (needs
  Playwright with Chromium).

## Placeholders to fill in before launch

All set through environment variables (see `.env.example`); empty values show
"Coming soon" and a waitlist instead of a broken link.

| What | Where |
| :--- | :--- |
| Email list endpoint (Formspree, Buttondown, ConvertKit, your API) | `PUBLIC_SIGNUP_ENDPOINT` |
| Google Play and App Store links | `PUBLIC_PLAY_STORE_URL`, `PUBLIC_APP_STORE_URL` |
| Checkout for a custom-size plan and for Pro (e.g. Stripe Payment Links) | `PUBLIC_CHECKOUT_PLAN_URL`, `PUBLIC_CHECKOUT_PRO_URL` |
| Prices shown on the site | `PRICING` in `src/lib/config.ts` |
| Production URL | `SITE_URL` |
| Privacy notice wording | `src/pages/privacy.astro` |

## Hosting

`dist/` is plain static files, so any static host works (Netlify, Cloudflare
Pages, Vercel, GitHub Pages, S3). Build command `pnpm --filter
@carpenters-mate/site build`, output directory `apps/site/dist`.
