# position-xero-assignment

From-scratch rebuild of the Position Xero `/experience` page (Vite, TypeScript, three.js, GSAP,
Lenis), deployed on Vercel and kept out of search engines (`noindex`).

See [`docs/PLAN.md`](docs/PLAN.md) for the implementation plan and review gate.

## Getting started

```bash
nvm use            # Node 22
npm ci
npm run dev        # http://localhost:5173
```

| Script                      | What it does                                      |
| --------------------------- | ------------------------------------------------- |
| `npm run build`             | Type-check and build to `dist/`                   |
| `npm run preview`           | Serve the production build on port 4173           |
| `npm run lint` / `format`   | ESLint / Prettier                                 |
| `npm run test:e2e`          | Playwright tests (desktop + phone)                |
| `npm run capture:reference` | Screenshot + motion-probe capture of a page       |
| `npm run compare:reference` | Compare two captures and write a PASS/FAIL report |

## Fidelity tooling

The page is a stack of fixed layers driven by empty `section.runway--<name>` scroll spacers. The
rebuild keeps the original's runway and layer class names so the same scripts can probe both:

```bash
# 1. Capture the original (needs network access to positionxero.com)
npm run capture:reference -- --url https://www.positionxero.com/experience --out reference-out/original
# 2. Capture the build
npm run build && npm run preview &
npm run capture:reference -- --url "http://localhost:4173/experience?capture" --out reference-out/build
# 3. Compare (SSIM ≥ 0.97, opacity/transform within ±2 % scroll progress, runway heights ±1 px per vh, snap ±2 %)
npm run compare:reference -- --ref reference-out/original --build reference-out/build --out reference-out/report
```

Captures go to `reference-out/`, which is git-ignored. Each run clears its own viewport folders, and
anything missing on the build side counts as a failure. `--hide-canvas` hides WebGL/2D canvases for
DOM-only screenshot comparisons, since the original's shaders can't be frozen.

## Deploy

Vercel builds with `npm run build` and serves `dist/` (`vercel.json`). `/experience` rewrites to the
page, and every response carries `X-Robots-Tag: noindex, nofollow` in addition to the meta tag.
