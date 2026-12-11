# Position Xero `/experience` rebuild: implementation plan

Status: **draft, awaiting approval** · Target: https://www.positionxero.com/experience · Host: Vercel

## 1. What the original is (teardown, 8 Dec 2026)

### 1.1 Technology fingerprint

| Area           | Original uses                                                                                                  | Evidence                       |
| -------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Build          | Vite multi-page app (hashed `/assets/*.js`, modulepreload polyfill)                                            | network list                   |
| 3D             | three.js **r177**, single renderer in a sticky `#gl-canvas` stage                                              | `window.__THREE__`             |
| Scroll         | **Lenis 1.3.26** smooth scroll + **GSAP 3.15** (ScrollTrigger)                                                 | `lenisVersion`, `gsapVersions` |
| Extra canvases | 2D loader canvas, full-screen `binary-trail` canvas, outro glow canvas, outro build canvas                     | DOM                            |
| Models         | **none**: all 3D is procedural geometry + shaders + JPG textures (9 work/service screenshots, ~40–170 KB each) | resource timing                |
| Fonts          | Inter 200/300/500/600, Archivo 600/700, IBM Plex Mono 300/400 (self-hosted woff2)                              | `document.fonts`               |
| Other          | `currency.js` (shows R or $ prices by visitor locale), Clarity + GA (we drop analytics)                        | scripts                        |

### 1.2 Page architecture

The page is one long scroll (~28,400 px at 1024×768, ~36,600 px at 375×812). Empty `section.runway--*` blocks
inside `main` set the scroll length (all sized in `vh`), while the visible content lives in **fixed layers**
whose opacity/transform are driven by scroll progress through each runway. Scroll **snaps** to runway starts
in the middle of the page (e.g. mission, calc, vision).

| #   | Runway (height in vh)               | Fixed layer(s) / scene                                                                                                                                                                   |
| --- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Loader (overlay)                    | `#loading`: 2D canvas X-grid / circle line drawing, mono text revealed char by char: "Web development & SEO for service businesses."                                                     |
| 1   | `kv` (100)                          | 3D glitch/displaced **XERO** logotype, X mark, grid tunnel; `kv-intro` ("Specialists in / Web design and SEO."), **news HUD** (3 latest posts), `scroll-hint`, header                    |
| 2   | `works-intro` (260)                 | `hero-layer` (H1 claim, sub, services, definition, CTA) → `stakes-layer` (3 lines + kicker); glass/refractive **X** in a cylinder of repeating "WORKS" text                              |
| 3   | `works` (630)                       | `works-layer`: 7 projects (Cognexa, Tiny Homes SA, Otaku Kulture, Cajee Botes, Vital Socks, Austek, Peak Leads) on curved 3D panels; synced title/result/desc/tags; "SELECTED WORK" link |
| 4   | `works-outro` (140)                 | X splits into teal glass tiles, diagonal wipe into light theme                                                                                                                           |
| 5   | `mission-in` (100), `mission` (210) | `mv--mission` light theme, SVG "POSITION ZERO" heading, 3 numbered lines                                                                                                                 |
| 6   | `calc` (260)                        | Revenue calculator: 3 sliders → R/yr total, notes, CTA                                                                                                                                   |
| 7   | `vision` (180), `vision-out` (150)  | `mv--vision` "THE FIRST 90 DAYS", 3 columns                                                                                                                                              |
| 8   | `service-in` (100), `service` (450) | `service-layer`: 01 Web development / 02 AI + traditional SEO, each with 3D UI mock panels                                                                                               |
| 9   | `cognexa` (190)                     | `cognexa` framed panel, shade, binary trail canvas                                                                                                                                       |
| 10  | `ledger` (normal flow)              | 8 content sections: founders, problem, what we do, why us, process, industries, markets, latest posts                                                                                    |
| 11  | `outro` (sticky)                    | Canvas-2D XERO construction + glow canvas, offer, phones, reply note                                                                                                                     |
| 12  | `footer`                            | 4 link columns, contact buttons, privacy, copyright                                                                                                                                      |

Persistent chrome: header (logo, nav, WhatsApp CTA), **rail** (bottom section progress: Demand · Proof · Position Zero · Calculator · Method · Services), side menu (mobile), skip link.

### 1.3 Responsive behaviour (observed)

- ≥ ~1024 px: full nav, rail, news HUD visible.
- Phone (375 px): hamburger + side menu, rail and news HUD hidden, **3D is kept** (lower DPR), runways keep the same vh ratios.
- Exact breakpoints, tablet layout and `prefers-reduced-motion` handling are captured in Milestone 0's reference spec.

## 2. Stack decision

**Vite + TypeScript + vanilla three.js (r177) + GSAP ScrollTrigger + Lenis + canvas 2D outro (no Lottie), static output on Vercel.**

Why not Next.js / React Three Fiber: the original is a static page whose whole experience is one imperative
scroll timeline over fixed layers and one WebGL scene. Matching the original's architecture gives the closest
timing and performance, the smallest bundle, and no hydration jank. Version-matching three/GSAP/Lenis also
keeps easing and rendering identical.

Originality rules (per your brief): we never copy their JS/CSS bundles or markup. All code, shaders, and the
outro construction are written from scratch, from observed behaviour. Page text is reproduced as content data
(it's what makes it a replica). Fonts come from `@fontsource` (OFL). Work screenshots are recaptured by us
from the public client sites, or stand-ins where that isn't possible. Logos/marks are redrawn as SVG.

Repository layout:

```
index.html            # /experience is served via vercel rewrite
src/
  main.ts             # boot: loader → scroll → scene
  scroll/             # lenis + ScrollTrigger setup, runway registry, snapping, rail
  layers/             # one module per fixed DOM layer (hero, stakes, works, mv, calc, service, cognexa)
  gl/                 # renderer, camera rig, post-fx, scenes/ (kv, works, outro-tiles, service), shaders/
  canvas/             # loader, binary-trail, outro glow
  content/            # typed text/data for every section
  styles/             # tokens, layout, per-layer css
tests/                # playwright: fidelity, motion probes, responsive, a11y
tools/reference/      # capture scripts for the original (outputs kept out of git)
vercel.json           # rewrites, X-Robots-Tag: noindex header, caching
```

Indexing: `<meta name="robots" content="noindex, nofollow">` on every page, plus a `X-Robots-Tag: noindex`
header in `vercel.json` as a belt-and-braces measure. No `robots.txt` disallow (that would stop crawlers seeing the noindex).

## 3. Milestones (one PR each, merged in order)

Each milestone starts with a **spec step**: capture the original section at every checkpoint/viewport (§4.2)
and write `docs/spec/<section>.md` (timing curves, sizes, colours, easing). Then build, then the review gate.

| M   | PR                               | Scope                                                                                                                                                          | Acceptance criteria (in addition to the review gate)                                                                                                         |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0   | Bootstrap                        | Vite+TS, ESLint/Prettier, Playwright, CI (typecheck, lint, build, tests), Vercel config, noindex, reference-capture tooling + baseline capture of the original | `npm run build` green in CI; preview deploy shows blank page with noindex meta + header; reference set stored in project files                               |
| 1   | Design system + static shell     | Tokens (colours, type scale, spacing, grid), fonts, header, side menu, rail (static), skip link, ledger sections, footer, all content data                     | Static parts match original screenshots at 4 viewports within thresholds; all copy matches original text 1:1 (text diff)                                     |
| 2   | Scroll engine                    | Lenis + ScrollTrigger, runway registry sized in vh, fixed-layer orchestration API, snapping, rail progress + labels, resize handling                           | Runway heights equal original at 1440/1024/768/390 widths (±1 px per vh); snap points land on same scrollY; rail highlights same section at every checkpoint |
| 3   | Loader                           | 2D canvas line drawing, character reveal, exit transition, handoff to KV                                                                                       | Motion probe of loader timeline within ±80 ms of original; no layout shift on exit                                                                           |
| 4   | WebGL core                       | Renderer, sticky stage, DPR/perf tiers, camera rig on scroll, post-processing (grain, scanlines, chromatic/glitch), context-loss handling                      | 60 fps on desktop, ≥ 45 fps on mid phone; zero console errors; tier switch on low-end                                                                        |
| 5   | KV hero                          | XERO glitch logotype, X mark, grid tunnel, kv-intro, news HUD, scroll hint                                                                                     | Side-by-side frames at KV checkpoints pass visual review; hover/idle animation behaviour matches                                                             |
| 6   | Hero + stakes + glass X          | Hero claim layer, stakes lines, refractive glass X in "WORKS" text cylinder                                                                                    | Layer opacity/transform curves match original probes (§4.3)                                                                                                  |
| 7   | Works gallery                    | 7 curved 3D project panels, synced works-item text, tags, "SELECTED WORK"                                                                                      | Active project index matches original at every 5 % of the runway                                                                                             |
| 8   | Works outro + mission            | X → teal tile split, diagonal wipe to light theme, mission layer with SVG heading                                                                              | Theme switch occurs at same scrollY (±1 %)                                                                                                                   |
| 9   | Calculator                       | Sliders, R/$ currency by locale, result maths, notes, CTA                                                                                                      | Same output for 20 sampled slider combinations; keyboard operable                                                                                            |
| 10  | Vision + services                | 90-days layer, two service items with 3D UI mock panels                                                                                                        | Visual + motion gates pass                                                                                                                                   |
| 11  | Cognexa + binary trail           | Framed panel, shade, binary-trail canvas                                                                                                                       | Visual + motion gates pass                                                                                                                                   |
| 12  | Outro + footer                   | Sticky outro, canvas-2D XERO construction (no Lottie), glow canvas, offer, footer                                                                              | Outro animation keyframes match original timing                                                                                                              |
| 13  | Responsive, a11y, perf hardening | Tablet + phone polish, reduced motion, focus order, Lighthouse                                                                                                 | Lighthouse perf ≥ 85 mobile / ≥ 95 desktop, a11y ≥ 95; no horizontal scroll at any width 320–2560                                                            |
| 14  | Final audit + production deploy  | Full-page fidelity sweep, cross-browser (Chromium, WebKit, Firefox), Vercel production                                                                         | All reviewers sign off on the whole page; production URL live with noindex verified                                                                          |

## 4. Reviewer-agent workflow (the conformance gate)

### 4.1 Loop per milestone

1. **Spec**: capture original → write `docs/spec/<section>.md`.
2. **Build** on a feature branch; small, conventional commits (`feat(works): …`).
3. **Self-check**: CI green, local Playwright fidelity run.
4. **Review gate**: three independent reviewer subagents run in parallel. Each gets only the spec, the reference captures, the build's preview URL and the diff, never the builder's own conclusions, so the review is not anchored.
5. **Fix and re-review** until every reviewer returns `PASS`. Max 3 rounds, then the open gaps come to you.
6. Reviews are written to `docs/reviews/M<n>.md` and summarised in the PR; then the PR is marked ready for your merge.

### 4.2 Reviewers

| Reviewer                       | Checks                                                           | Method                                                                                                                                                                                                                                                                                                        | Pass rule                                                                       |
| ------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Visual fidelity**            | Layout, typography, colour, spacing, 3D framing                  | Playwright screenshots of original vs build at **1440×900, 1024×768, 768×1024 (iPad UA), 390×844 and 375×812 (iPhone UA)** and at runway progress 0/25/50/75/100 %; DOM-only layers compared with pixel diff (SSIM), WebGL frames compared side by side by a vision-capable reviewer with a written checklist | SSIM ≥ 0.97 on DOM layers; no checklist item marked "different" on WebGL frames |
| **Motion & interaction**       | Scroll choreography, easing, snapping, loader, hover, calculator | **Motion probes**: a script scrolls both sites in fixed steps and records each layer's computed opacity/transform, active rail item, scrollY after snap; curves are diffed. Short screen recordings for qualitative feel                                                                                      | Curves within ±2 % scroll progress / ±0.05 opacity; same snap points            |
| **Code quality & originality** | Structure, types, perf, a11y, no copied code                     | `tsc --strict`, ESLint, bundle size budget, Lighthouse, axe; similarity check of our bundle against theirs (no shared non-library code)                                                                                                                                                                       | Zero errors; budget met; similarity check clean                                 |

### 4.3 Determinism

The build has a `?capture` flag that freezes time-based animation (noise, idle glitches) so screenshots are
stable. The original can't be frozen, so WebGL comparisons use multiple frames and the vision checklist rather than strict pixel equality.

## 5. Git, PR and deploy practice

- `main` is protected by review; every milestone is one PR from the session's working branch (named by the build environment), squash-merged.
- Commits are authored **in your name** (`PasangoDev <233333634+PasangoDev@users.noreply.github.com>`) with Conventional Commit messages. No Claude co-author trailer.
- Vercel: link the repo for preview deploys on every PR; production deploy at M14.

## 6. Prerequisites and risks

- **Access to the original from the build environment**: the cloud sandbox currently can't reach positionxero.com (proxy 403). Either allow `positionxero.com` in the environment's network policy (best: reviewers run fully automated), or reference captures are taken through your linked computer's browser.
- **Vercel**: link the GitHub repo to a Vercel project (needs your account), or provide a deploy token as a project secret.
- **Exactness limits**: shader effects are reproduced by eye and by probe data, not by reading their code, so tiny noise patterns will differ. Third-party client screenshots may be stand-ins.
- **Scale**: ~15 PRs; the WebGL milestones (5–8, 10) are the bulk of the work.
