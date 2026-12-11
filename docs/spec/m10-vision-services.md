# M10 spec: vision ("THE FIRST 90 DAYS"), the X dive, and services

Read from the original's running page, its served HTML, its CSS rules (`document.styleSheets`)
and its shipped bundle (`/assets/experience-Dig7yGHz.js`), browser pane, 11 Dec 2026, at
1024×768 and 375×812 (mobile emulation, Android UA). Numbers and strings are the original's;
the code that implements them is ours. Builds on M2 (runways, sections, snap, rail), M4
(stage, lerper, mix pass), M5 (glass X), M7 (works media, generated art), M8 (light scene,
outline group, `MvLayer`) and M9 (`visionProgress`, calc exit). Nothing there is redefined
except where this spec says so (§2.3 light theme, §2.1 service runway, §6 glass X).

## 1. What M10 is

| Piece                                        | Kind                                                                  | Driven by                                   |
| -------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------- |
| `vision` (180vh), `vision-out` (150lvh) runways | empty spacers (already present)                                    | `vision`, `visionOut` progress (§2)         |
| `.mv--vision` layer                          | fixed HTML: SVG "THE FIRST 90 DAYS", 3 columns, one sentence          | `MvLayer.update(vision, visionOut)` (§4)    |
| **Vision tilt**                              | glass/mask/screen vertex tilt `uVisionRotate`                         | lerp(`vision`, 0.5) (§6.1)                  |
| `service-in` (100lvh), `service` (450lvh) runways | spacers; `service` gets 3 × 150lvh `.service-scroll__item` children | `serviceIn`, `serviceProgress` (§2)         |
| **X dive**                                   | dive camera zoom ×8; outline halves part; a light "screen" plane between them unfolds and covers the screen; cross-fade to the service scene | lerp(`serviceIn`, 1) = `serviceRot` (§6) |
| **Service scene** (WebGL)                    | own scene + camera: black, white cylinder grid, "SERVICES" ghost wall, 3 sine-bent 16:9 panels (WEB, SEARCH, Cognexa reel) | `serviceIn`, `serviceProgress`, time (§7) |
| Service media                                | 3 more canvases in the media loader (seeds 100–102), animated generated art | time (§7.5)                          |
| `.service-layer`                             | fixed HTML: 2 `.service-item`s (01 Web development, 02 AI + traditional SEO) | layer opacity = `serviceIn`; item tweens on index change (§5) |

Headline findings:

1. **The "3D UI mock panels" are not UI drawn in WebGL.** Each service panel is a textured
   16:9 quad: the original loads a 1600×900 screenshot (`/img/works/service-web.jpg`,
   `service-search.jpg`, `cognexa-reel.jpg`) and, until/unless it loads, paints the same
   seeded generated art as the works (M7 §4.3), **re-painted every 0.12 s** with time so it
   animates. Our build has no client screenshots (as in M7), so our panels show the animated
   generated art (titles `WEB` / `SEARCH`). The panels sit on a **sine wave** in depth
   (§7.3), not on a cylinder.
2. **The dive is a camera zoom plus a light plane, all in the light (mission) scene.** The
   main scene and the glass X are hidden under the wipe the whole time. What the visitor sees:
   the X outline (white on near-white, invisible) splits along its diagonal, a thin
   shimmering sliver of light appears along the cut, the camera zooms ×8 into it, the sliver
   unfolds to face the camera and widens until it covers the screen in bright noise
   ("shimmer"), then the noise dissolves through a lens-warp into the service scene.
3. **The cover is effectively `smoothstep(0.65, 0.85, serviceRot)`** at every aspect (the
   geometric "plane wider than the view" term saturates by `serviceRot` ≈ 0.55; §6.5 table).
4. **`serviceIn` runs over 2 viewport heights and starts at vision-out top − 1 vh**, the
   same scroll position as `visionOut` starts (trigger "service-in top at bottom + 150 %" →
   "top at centre").
5. **On a downward scroll the original goes `vision` → `service_in` at vision-out top − 1 vh
   (dark theme from there); `vision_out` only exists on the way back up.** M2's table
   ("vision_out: light, SERVICES") is the upward reading. See §2.3 for what we build.
6. **The vision columns are not animated.** Only the SVG title (dash + fill), the sentence
   (opacity) and the whole layer (exit blur) move; the three columns appear with the layer
   at `vision` 0.02, at full opacity, with no smoothing.
7. **Our `GlassX.splitOffset` is only half the job**: the original also offsets the glass
   halves, and owns the screen plane, its unfold and its stretch (§6.3). Our stage already
   has the `serviceRot` lerp and the dive camera maths; it lacks `visionRot`, the service
   lerps, the cover, and the render conditions (§6.6).

## 2. Scroll: runways, progress, sections, snap

### 2.1 Runways (served HTML and CSS)

```html
<section class="runway runway--vision" data-top-section="vision"></section>
<section class="runway runway--vision-out" data-top-section="vision_out"></section>
<section class="runway runway--service-in" data-top-section="service_in"></section>
<section class="runway runway--service" data-top-section="service">
  <div class="service-scroll">
    <div class="service-scroll__item" data-service="0"></div>
    <div class="service-scroll__item" data-service="1"></div>
    <div class="service-scroll__item" data-service="2"></div>
  </div>
</section>
```

CSS: `.runway--vision { height: 180vh; min-height: 0 }`, `.runway--vision-out { height:
150lvh; min-height: 0 }`, `.runway--service-in { height: 100lvh }` (min-height 100lvh from
`.runway`), `.runway--service { min-height: 0 }` with **no height**: its height is its three
`.service-scroll__item { height: 150lvh }` children = 450lvh. Our `runways.css` uses
`calc(var(--service-count, 2) * 225vh)` (same at fixed toolbars, differs on phones where
lvh ≠ vh): replace with the three items (§10). No-3D hides `.service-scroll` (§8.3).

Measured (document scrollY of each runway top / height):

| Viewport | vision `VT` | vision-out `VO` | service-in `SI` | service `S` | service h | cognexa top | vh  |
| -------- | ----------- | --------------- | --------------- | ----------- | --------- | ----------- | --- |
| 1024×768 | 13155.9 / 1382.4 | 14538.3 / 1152 | 15690.3 / 768 | 16458.3 | 3456 (items at 16458.3 / 17610.3 / 18762.3, 1152 each) | 19914.3 | 768 |
| 375×812  | 13904.0 / 1461.6 | 15365.6 / 1218 | 16583.6 / 812 | 17395.6 | 3654      | 21049.6     | 812 |

Identities: `VO = VT + 1.8vh`, `SI = VO + 1.5vh`, `S = SI + vh`, service height 4.5vh.

### 2.2 Progress values (ScrollTrigger, raw, clamped 0…1, `y` = Lenis scroll)

| Name              | Trigger        | start → end                         | Formula                                  | Used by |
| ----------------- | -------------- | ----------------------------------- | ---------------------------------------- | ------- |
| `vision`          | vision         | "top bottom" → "top top"            | `(y − (VT − vh)) / vh`                    | mv--vision in (§4); calc out (M9); `visionRot` (§6.1) |
| `visionOut`       | vision-out     | "top bottom" → "top top"            | `(y − (VO − vh)) / vh`                    | mv--vision out (§4) |
| `serviceIn`       | service-in     | "top bottom+=150%" → "top center"   | `(y − (SI − 2.5vh)) / (2vh)` = `(y − (VO − vh)) / (2vh)` | `serviceRot`, `serviceListIn` (§6, §7); `.service-layer` opacity (§5) |
| `serviceProgress` | service        | "top bottom" → "bottom top"         | `(y − (S − vh)) / (5.5vh)`                | panel scroll `thumbScroll` (§7.2); text index (§5.3) |

New helpers next to `visionProgress` in `src/ui/mission.ts` (or a new `src/ui/service.ts`):
`visionOutProgress`, `serviceInProgress`, `serviceProgress`, same clamp pattern.

### 2.3 Sections, theme, rail

Original sections are ScrollTrigger `onEnter` / `onEnterBack` callbacks, so they depend on
direction. Observed with wheel scrolling on the phone (MutationObserver on `body`), agreeing
with the trigger definitions:

| Direction | Section changes (position)                                                          |
| --------- | ----------------------------------------------------------------------------------- |
| down      | `vision` at `VT − vh` · **`service_in` at `VO − vh`** (both the vision-out and the service-in triggers start here; service-in is created later, so it wins) · `service` at `S − vh` |
| up        | `service_in` at `SI − 0.5vh` (service-in trigger end) · `vision_out` at `VO` · `vision` at `VT` |

`data-light="true"` for `mission_in, mission, calc, vision, vision_out`; false for
`service_in`, `service`. So downward the theme turns dark **as soon as the page moves past the
vision-bottom snap stop** (`VO − vh`), while the light scene is still on screen (cover 0
until `serviceIn` ≈ 0.65): header logo/nav turn white over the near-white scene for ≈ 0.3 vh
of scroll, until the shimmer covers. At rest exactly on the stop, the trigger has not fired
(progress 0), so the theme is still light there.

**What we build** (our chrome is position-based, M2): change `RUNWAY_ROLES['vision-out']` to
`{ rail: 'service', light: false }` so the downward path matches (light until `VO − vh`
+ 2 px, dark after). Deviation kept: on the way up the original stays dark only until `VO`
and is light from `VO` back to `VT − vh`'s range; ours is dark from `SI − vh` down to
`VO − vh`. (Optional, if reviewers flag it: give `readState` a one-runway hysteresis for
`vision-out` when scrolling up.) Our section name for that stretch remains `vision_out`;
everything that keys on `service_in` must also accept `vision_out` (§5.2). The glass row is
`vision` for both names anyway.

Rail: METHOD through `vision`; SERVICES from `VO − vh` (M2: rail group `vision-out` →
`service`). Ticks 9–12 at `VT − 0.5vh`, `VT`, `VO`, `SI − 0.5vh` (M2, unchanged). Header never
hides here (M2).

Stage `changeSection`: `vision`, `vision_out`, `service_in` → glass row `vision`
(intensity 0, returnForce 1.5, hoverMult 0); `service`, `cognexa` → row `service`
(returnForce 1.8, **hoverMult 1**: pointer flicks rotate the outline halves and the screen
plane again). `kvZoom` → 0, `wordmark2D` → 0 (no change).

### 2.4 Snap (M2, restated; our `snap.ts` already has these)

- `mv_snapper` (works-outro … vision) stop at `VT` (vision top).
- `vision_service_wrap` (vision-out "top bottom" → service-in "bottom top", snap `[0, 1]`):
  stops `VO − vh` (vision bottom − 1 vh) and `S` (service top). **The whole dive lies between
  these two stops**: released anywhere in it, the page glides (duration 1 s) to one end.
- `service_snap` (service "top top" → "bottom bottom", snap `[0, 0.4]`): `S` and `S + 1.4vh`.

### 2.5 Scroll map

`g` = `serviceRot` (lerped; equals `serviceIn` on a slow scroll, lags ≈ 0.1 s otherwise).

1024×768 (`vh` 768):

| Event                                                                         | scrollY  |
| ----------------------------------------------------------------------------- | -------- |
| section `vision`, rail METHOD, tick 9 at 12771.9; `vision` 0                   | 12387.9  |
| `.mv--vision` visible (`vision` 0.02): layer opacity 1 at once, title starts   | 12403.3  |
| `vision` 0.3: stage starts rendering the service scene (`visionRot` > 0.3 once lerped) | 12618.3 |
| calc gone (`vision` 0.5)                                                      | 12771.9  |
| **snap stop** vision top, `vision` 1, tick 10                                 | 13155.9  |
| **snap stop** vision bottom − 1 vh; `visionOut` 0, `serviceIn` 0              | 13770.3  |
| (down) section `service_in`, `data-light` false, rail SERVICES; vision copy starts to blur out, X starts to split | 13770.3 + ε |
| vision copy gone (`visionOut` 0.5); `serviceIn` 0.25                           | 14154.3  |
| vision `data-visible` false (`visionOut` 0.98)                                 | 14522.9  |
| tick 11 (vision-out top); `serviceIn` 0.5                                      | 14538.3  |
| cover starts (`serviceIn` 0.65)                                                | 14768.7  |
| `serviceIn` 0.75 (`SI − vh`, service-in top at viewport bottom); cover 0.5      | 14922.3  |
| cover 1 (`serviceIn` 0.85)                                                    | 15075.9  |
| text item 0 may show (`serviceIn` > 0.9 and cover > 0.97)                     | 15152.7  |
| `serviceIn` 1; tick 12 (`SI − 0.5vh`)                                          | 15306.3  |
| section `service` (service top at viewport bottom)                            | 15690.3  |
| **snap stop** service top; `serviceProgress` 0.182; panel 0 centred            | 16458.3  |
| text switches to item 1 (`serviceProgress` 2/7)                               | 16897.2  |
| **snap stop** service top + 1.4 vh; panel 1 centred                            | 17533.5  |
| text hidden (`serviceProgress` 4/7; index 2 = Cognexa, M11)                    | 18104.1  |

375×812 (`vh` 812): `vision` 0 at 13092.0, 0.02 at 13108.2, 0.3 at 13335.6; snap `VT`
13904.0; snap `VO − vh` 14553.6 (= `serviceIn` 0, `visionOut` 0); vision copy gone 14959.6;
`serviceIn` 0.75 / cover 0.5 at 15771.6; cover 1 at 15934.4; text may show 16015.2;
`serviceIn` 1 and tick 12 at 16177.6; section `service` 16583.6; snap `S` 17395.6; item 1 at 17859.6; snap `S + 1.4vh`
18532.4; text hidden 19135.7.

General: `vision` v at `VT − vh + v·vh`; `visionOut` w at `VO − vh + w·vh`; `serviceIn` s at
`VO − vh + 2s·vh`; `serviceProgress` p at `S − vh + 5.5p·vh`.

## 3. Markup and copy (served HTML; copy is content)

Body order on the original: … `.mv--mission`, `.calc`, **`.mv--vision`**, **`.service-layer`**,
`.cognexa`, ledger … Ours: insert both after the `.calc` block, before `<main>`. Note the
curly `’` nowhere here; `&amp;` in "Search &amp; AI visibility"; "No twelve-month lock-in."
uses a plain hyphen-minus; "optimisation" (British).

```html
<div class="mv mv--vision" data-visible="false">
  <div class="mv__inner">
    <h2 class="mv__heading">
      <span class="visually-hidden">The first 90 days</span>
      <svg class="mv__ttl" viewBox="0 0 1180 98" aria-hidden="true">
        <text x="0" y="78" class="mv__ttl-text">THE FIRST 90 DAYS</text>
      </svg>
    </h2>
    <div class="mv__cols">
      <div class="mv__col">
        <i>01 / AUDIT</i>
        <p>We pull your search visibility, your ad accounts and the places your enquiries leak. You keep the findings whether you hire us or not.</p>
      </div>
      <div class="mv__col">
        <i>02 / BUILD</i>
        <p>Tracking, landing pages and campaigns live by week four. You approve every rand before it spends.</p>
      </div>
      <div class="mv__col">
        <i>03 / COMPOUND</i>
        <p>Search and AI visibility build behind the site and keep adding up. Ads can bring leads in sooner while they do.</p>
      </div>
    </div>
    <p class="mv__en">Written down before you sign. No twelve-month lock-in.</p>
  </div>
</div>

<div class="service-layer" data-visible="false">
  <div class="service-item" data-service-item="0">
    <div class="service-item__icon service-item__icon--sm" aria-hidden="true">01 / WEB DEVELOPMENT</div>
    <h2 class="service-item__title">Websites built for leads</h2>
    <p class="service-item__desc">Websites and landing pages we design and build in code: quick to load, clear in the first screen, and set up so every call and form fill is tracked. No WordPress, and no plugin stack to keep patched.</p>
    <p class="service-item__en">The page every lead lands on, and you own it.</p>
  </div>
  <div class="service-item" data-service-item="1">
    <div class="service-item__icon service-item__icon--lg" aria-hidden="true">02 / AI + TRADITIONAL SEO</div>
    <h2 class="service-item__title">Search &amp; AI visibility</h2>
    <p class="service-item__desc">Search work for Google results, AI Overviews and the answers ChatGPT and Perplexity give, so the people already searching for what you do can find your site. Technical, on-page and content SEO plus AI-answer optimisation, because a growing share of your buyers ask a model before they ever open a search box.</p>
    <p class="service-item__en">Position zero on Google. Named source in AI answers.</p>
  </div>
</div>
```

The script writes inline `stroke-dasharray: 500; stroke-dashoffset: 500` on the title text,
`opacity: 0` on `.mv__en` (`MvLayer` constructor) and `opacity: 0` on each `.service-item`
(service controller constructor); the served HTML has none of these.

The `.service-item__icon` text is `aria-hidden`; the `<h2>` titles are read. The service
items stay in the accessibility tree while invisible (no `inert`, no `aria-hidden`; the layer
is `pointer-events: none` throughout and has no links). We keep that (no focusable content).

## 4. Vision layer (`.mv--vision`)

### 4.1 Controller

The same class as the mission copy (our `MvLayer`, M8 §9), on `.mv--vision`, called every
frame **after** the calc layer: `vision.update(vision, visionOut, dt)` with raw progress
values and `dt = min(0.05, rAF delta s)`.

```
inn += (vision − inn)·min(1, 8dt);  mag += (magnet(inn) − mag)·min(1, 8dt);  o = mag
title: stroke-dashoffset = 500·(1 − o);  --fill = max(0, (o − 0.55)/0.45)
.mv__line elements: none in vision (the columns are NOT .mv__line) → nothing staggered
.mv__marker elements: none (the original's class handles them; vision has none)
.mv__en opacity = o
fade = max(0, 1 − 2·visionOut);  visible = vision > 0.02 && visionOut < 0.98
root.filter = blur((1 − fade)·10 px);  root.opacity = visible ? fade : 0;  data-visible = visible
```

- No mask (unlike `.mv--mission`): the light scene is already fully wiped in.
- The columns appear with the root: at `vision` 0.02 the root goes straight to opacity 1
  (fade is 1 until `visionOut` > 0), so the three columns pop in over the still-fading
  calculator. The title draws over ≈ 0.3 s (smoothing) and fills after the magnet passes
  0.55; the sentence fades in with `o`.
- Exit: blur 0 → 10 px and opacity 1 → 0 over `visionOut` 0 → 0.5 (linear, unsmoothed).
- Observed: at vision top after settling, title `stroke-dashoffset` → ≈ 0, `--fill` ≈ 1,
  `.mv__en` opacity ≈ 1, root `opacity: 1; filter: blur(0px)`; at `visionOut` 0.299
  (y 14000) root opacity 0.401, blur 5.99 px (= formula).

### 4.2 CSS (new rules; `.mv`, `.mv__inner`, `.mv__heading`, `.mv__ttl`, `.mv__ttl-text`, `.mv__en` exist from M8)

```
.mv--vision .mv__ttl   width: 74%                              (mission: 62%)
.mv__cols              display: grid; grid-template-columns: repeat(3, 1fr); gap: 40px;
                       margin-top: 70px; max-width: 1100px
.mv__col i             display: block; font-family: var(--mono); font-size: 10px; letter-spacing: .22em;
                       font-style: normal; color: var(--heat); margin-bottom: 14px; padding-bottom: 10px;
                       border-bottom: 1px solid rgba(5,7,10,.2)
.mv__col p             font-family: var(--text); font-weight: 400; font-size: 15px; line-height: 1.75;
                       letter-spacing: .005em; color: var(--bg)
@media (max-width: 900px)  .mv__cols { grid-template-columns: 1fr; gap: 24px }
@media (max-width: 768px)  .mv__col i { font-size: 13px; letter-spacing: .16em }
```

`.mv__col i` inherits `font-weight: 600` from `.mv`; IBM Plex Mono ships 300/400 only, so the
browser synthesises bold (computed 600 on the original too; same fonts in ours, so it matches
by itself). `.mv__en` uses the M8 rule (`max(1.5vmin, 12px)`, 14 px on phones, `--ink-50`).

### 4.3 Computed values and boxes (settled at vision top, fonts loaded)

| Element            | 1024×768 (layout width 1009)                      | 375×812                                      |
| ------------------ | ------------------------------------------------- | -------------------------------------------- |
| `.mv__inner`       | 50.4 / 0 / 908.1 / 768, padding-top 115.2 (15vh)  | 18.8 / 0 / 337.5 / 812                       |
| heading / `.mv__ttl` | 50.4 / 115.2 / 672 × 55.8 (74 % of 908.1; 98/1180 aspect) | 18.8 / 121.8 / 249.8 × 20.7         |
| title text         | Archivo 600 92 px in viewBox units (≈ 52 px on screen), fill/stroke `rgb(26,33,41)` | ≈ 19.5 px on screen |
| `.mv__cols`        | 50.4 / 241 / 908.1 / 143; 3 × 276.03 px, gap 40   | 18.8 / 212.5 / 337.5 / 436.5; 1 column, gap 24 |
| col 1 / 2 / 3      | x 50.4 / 366.5 / 682.5, y 241, h 143              | y 212.5 / 383.5 / 528.3, h 147 / 120.8 / 120.8 |
| `.mv__col i`       | h 24 (10 px Plex Mono, ls 2.2 px, pb 10, border 1, mb 14) | h 28 (13 px, ls 2.08 px)             |
| `.mv__col p`       | y 279; 4 / 3 / 3 lines (h 105 / 78.8 / 78.8); Inter 15/26.25, ls 0.075, `rgb(5,7,10)` | y 254.5 / 425.5 / 570.3; same lines |
| `.mv__en`          | 50.4 / 424 / 340.8 / 19.2; Inter 12/19.2, `rgb(58,69,79)` | 18.8 / 689 / 337.5 / 44.8; Inter 14/22.4 |

Phone reference frame (vision top): small dark "THE FIRST 90 DAYS" under the header, three
stacked blocks each with an orange mono label over a thin grey rule and dark 15 px body,
the grey sentence near the bottom, light scene behind with faint `+` crosses.

## 5. Service layer (`.service-layer`)

### 5.1 CSS

```
.service-layer                 position: fixed; inset: 0; z-index: 20; pointer-events: none; opacity: 0
.service-layer[data-visible="true"]   pointer-events: none            (sic: stays none)
.service-item                  position: absolute; left: 5vw; bottom: 16vh; width: min(64ch, 54vw);
                               display: flex; flex-direction: column; align-items: flex-start;
                               text-align: left; opacity: 0
.service-item::before          content: ""; position: absolute; inset: -40px -60px -40px -5vw; z-index: -1;
                               background: radial-gradient(115% 110% at 0% 50%, rgba(5,7,10,.94),
                                           rgba(5,7,10,.86) 46%, rgba(5,7,10,0) 80%)
.service-item__icon            font-family: var(--mono); font-weight: 400; font-size: 10px; letter-spacing: .22em;
                               line-height: 1.5; text-align: left; border: 0; border-left: 2px solid var(--heat);
                               border-radius: 0; padding: 2px 0 2px 12px; color: var(--ink-05); margin-bottom: 22px
.service-item__icon--lg        border-left-color: var(--signal)
.service-item__title           font-family: var(--display); font-weight: 700; font-size: max(40px, 3vw);
                               line-height: 1.05; letter-spacing: -.02em            (colour inherits --fg)
.service-item__desc            font-family: var(--text); font-size: max(15px, .91vw); line-height: 1.75;
                               letter-spacing: .005em; margin-top: 1.4vw; align-self: flex-start; width: 100%;
                               color: var(--ink-05)
.service-item__en              margin-top: 26px; font-family: var(--mono); font-weight: 400; font-size: 10px;
                               line-height: 1.9em; letter-spacing: .22em; color: var(--ink-30); width: 34em;
                               white-space: pre-wrap
@media (max-width: 768px)
  .service-item          { left: 6vw; bottom: 12vh; width: 88vw }
  .service-item::before  { inset: -52px -12vw -46px;
                           background: linear-gradient(rgba(5,7,10,0), rgba(5,7,10,.88) 16%, rgba(5,7,10,.93) 42%,
                                       rgba(5,7,10,.93) 62%, rgba(5,7,10,.88) 84%, rgba(5,7,10,0)) }
                           (shared rule with .stakes__inner::before / .works-item::before / .outro__offer::before)
  .service-item__en      { max-width: 94vw; font-size: 13px; letter-spacing: .08em; line-height: 1.7em; width: auto }
  .service-item__icon    { font-size: 13px; letter-spacing: .14em }
```

(The original's file has an earlier `@media (max-width: 768px) .service-item::before { inset:
-30px -30px -30px -6vw }` that the shared rule overrides; computed phone inset is
`-52px -45px -46px` = −12vw.)

### 5.2 Controller

Created with the stage (3D path only).

```
constructor: every .service-item → inline opacity 0;  current = −1
setVisible(on):  layer.data-visible = on               — on section change:
                 on = section ∈ {service_in, service, cognexa}   (ours: also vision_out, §2.3)
per frame:       layer.style.opacity = visible ? String(min(1, serviceIn)) : "0"   (raw, unsmoothed)
                 A = (serviceProgress·7 + 1)/2;  b = clamp(round(A) − 1, 0, 2)          (raw progress)
                 if section ∈ {service_in, service, cognexa} and serviceIn > 0.9 and stage.cover > 0.97:
                     b == 2 ? hideAll() : show(b)
show(i):         if i == current: nothing. current = i; for each item n:
                   n == i → tween opacity → 1, 0.5 s, delay 0.15 s, power2.out
                   else   → tween opacity → 0, 0.5 s, power2.inOut         (overwrite auto)
hideAll():       if current < 0: nothing. current = −1; all items → 0, 0.4 s, power2.inOut
```

Consequences:

- Text never shows before the light has covered the screen (cover > 0.97 ⇔ `serviceRot`
  ≳ 0.83) and `serviceIn` > 0.9.
- Index: item 0 while `serviceProgress` < 2/7, item 1 while < 4/7, then hidden (Cognexa).
  The switch is a cross-fade: the old item fades out at once over 0.5 s, the new one starts
  0.15 s later.
- Leaving upward into `vision`/`vision_out` sets the layer opacity to "0" instantly, but the
  item keeps its opacity and `current`; coming back down shows the same item immediately as
  the layer opacity follows `serviceIn` (from 0.75 at `SI − vh`). Reproduce that (do not
  reset items on hide).
- Our build: `ServiceCopy.update(section, serviceIn, serviceProgress, cover)` from the same
  per-frame ticker as mission/calc/vision; use gsap tweens (already a dependency).

### 5.3 Measured boxes (item shown, settled)

1024×768 (`vw` 10.24, `vh` 7.68; text block bottoms at 645.1 = 768 − 16vh):

| Element              | item 0                       | item 1                        |
| -------------------- | ---------------------------- | ----------------------------- |
| `.service-item`      | 51.2 / 405 / 553 / 240.1     | 51.2 / 352.5 / 553 / 292.6    |
| icon                 | 51.2 / 405 / 178 / 19        | 51.2 / 352.5 / 219 / 19       |
| title (1 line)       | 51.2 / 446 / 419.6 / 42      | 51.2 / 393.5 / 370.4 / 42     |
| desc                 | 51.2 / 502.4 / 553 / 78.8 (3 lines) | 51.2 / 449.9 / 553 / 131.3 (5 lines) |
| en                   | 51.2 / 607.1 / 340 / 38 (2 lines) | same                      |

Computed: icon Plex Mono 10/15, ls 2.2, colour `rgb(214,221,227)`, border-left 2 px
`rgb(255,106,31)` (item 1: `--signal`); title Archivo 700 40/42, ls −0.8, `rgb(242,245,247)`;
desc Inter 15/26.25, ls 0.075, mt 14.336 (1.4vw), `rgb(214,221,227)`; en Plex Mono 10/19,
ls 2.2, `rgb(116,129,140)`, width 340 (34em).

375×812 (`bottom` 12vh = 97.4; width 330):

| Element              | item 0                       | item 1                        |
| -------------------- | ---------------------------- | ----------------------------- |
| `.service-item`      | 22.5 / 378.4 / 330 / 336.2   | 22.5 / 299.6 / 330 / 414.9    |
| icon                 | 22.5 / 378.4 / 206.4 / 23.5 (13/19.5, ls 1.82) | 22.5 / 299.6 / 254.5 / 23.5 |
| title (2 lines)      | 22.5 / 423.9 / 330 / 84      | 22.5 / 345.1 / 330 / 84       |
| desc                 | 22.5 / 513.1 / 330 / 131.3 (5 lines), mt 5.25 | 22.5 / 434.4 / 330 / 210 (8 lines) |
| en                   | 22.5 / 670.4 / 330 / 44.2 (13/22.1, ls 1.04) | same           |

## 6. The X: vision tilt and service dive

### 6.1 Lerps (stage frame, in the original's order; all rates per M4 lerper)

```
visionRot     = lerp('visionRot',     scroll.vision,          0.5)
serviceRot    = lerp('serviceRot',    scroll.serviceIn,       1)      // exists in our stage
serviceListIn = lerp('serviceListIn', scroll.serviceIn,       0.6)
thumbScroll   = (lerp('thumbScroll',  scroll.serviceProgress, 1)·7 + 1)/2        // 0.5 … 4
thumbIndex    = min(4, lerp('thumbIndex', magnet(thumbScroll), 0.5))
                magnet(x) = round(x) − (round(x) − x)·0.4        (JS Math.round: .5 rounds up)
cognexaIn, cognexaView, cognexaFade                                               // M11; 0 in M10
```

(`cognexaView = lerp(clamp(min(3, thumbIndex) − 2.5, 0, 1), 0.7) + 0.5·cognexaIn` already
reacts to `thumbIndex` > 2.5 inside the service runway: build the lerp now so panel 2's peel
can be added in M11 without touching the order.)

### 6.2 Tilt (vertex shader, unchanged from M5 §6.4)

`uVisionRotate = visionRot`, `uServiceRotate = serviceRot` on the glass uniforms, which the
glass halves, the outline **depth-mask bases** and the **screen plane** share (the white lines
use a plain line material and do not tilt). At `visionRot` 1, `serviceRot` 0: turn about Y
0.12·π/2 = 0.188 rad (10.8°), about X −0.08 rad (−4.6°); at both 1: 0.346 rad (19.8°) and
−0.13 rad. On screen in vision: nothing visible (glass under the wipe; mask writes depth only;
lines don't tilt), except that it sets the angle at which the screen plane is first seen.

### 6.3 Glass X `update` additions (after the existing spin/slerp, every frame)

`dive` is the value given by `setDive(serviceRot)` **on the previous frame** (the original
calls `update` before `setDive`); clamp 0…1. `ss(a, b, x)` = smoothstep.

```
splitMesh  = ss(0, 0.45, dive)·0.085 + ss(0.4, 1, dive)^1.5 · 1.15      // mark units
uSplit     = ss(0, 0.45, dive)                                           // → screen uniform
glass halves (inside the ×3 mesh): upper.position = +perp·splitMesh, lower = −perp·splitMesh
c          = ss(0.35, 1, dive)
zScale     = 3·(1 + 40c);   xyScale = 3·(1 + 1.5c)
screenMesh.scale = (xyScale, xyScale, zScale)
planeUnfold = ss(0.45, 0.85, dive)
unfoldQ    = rotation of planeUnfold·π/2 about diagAxis = (perp.y, −perp.x, 0) normalised   // along the cut
planeHalfWidthWorld = 0.0716 · zScale · objectScale(4)
outlineGroup.position/scale = glass object's;  outline halves' quaternion = mesh quaternion
screenMesh.quaternion = mesh.quaternion × unfoldQ
outline halves position = ±perp · splitMesh · 3    (in the unrotated outline group; = our splitOffset·3)
```

`perp = (hh, hw)/|(hh, hw)|` = (0.6558, 0.7549). World offset of each half = `splitMesh · 12`
(mesh ×3 inside object ×4): 0.035 at dive 0.05, 0.43 at 0.2, 0.99 at 0.4, 1.30 at 0.5, 4.2 at
0.65, 11.7 at 0.85, **14.8 at 1** (off screen from ≈ 0.5 on, given the dive zoom).

Our `GlassX` changes: replace the public `splitOffset` with `setDive(v)` + the maths above
(keep `splitOffset` as a read-only getter of `splitMesh` if tests use it); offset the glass
halves too (currently only the outline moves); add the screen mesh to `outlineGroup`; expose
`planeHalfWidthWorld`, `planeUnfold`, `uSplit`, and the screen uniforms (§6.4).

### 6.4 Screen plane ("the light inside the cut")

Geometry (mark units, before scale): one quad **along the cut diagonal, standing in z**:
corners `B = (hw·1.15, −hh·1.15)` and `T = (−hw·1.15, hh·1.15)` (the diagonal extended 15 %
past both corners), each at `z = ±zh` with `zh = D/2·1.35 = 0.07155`. Vertices
`(B, −zh) (B, +zh) (T, −zh) (T, +zh)`, uv `(0,0) (1,0) (0,1) (1,1)` (u across z, v along the
diagonal), indices `0 1 2, 2 1 3`, normal = `(perp.x, perp.y, 0)` on all four. Length along
the diagonal 0.660 units, depth 0.143.

Mesh: in `outlineGroup` (so in the mission scene), `renderOrder 12`, `ShaderMaterial` with
the **glass vertex shader** (tilt), uniforms = glass uniforms + screen uniforms,
`transparent: true, side: DoubleSide, depthWrite: false, depthTest: false`.

Screen uniforms: `uSceneTex` = the stage's **service render target texture** (read before the
service scene is redrawn this frame, so it shows the previous frame), `uNoiseTex` = shared
noise field texture, `uScreenResolution` = canvas pixel size, `uServiceIn` = `serviceListIn`
(declared, unused), `uVisionRotate` = `visionRot`, `uSplit` (§6.3), `uCover` (§6.5),
`uScreenNoiseScale` = 1.

Fragment:

```
geoUv  = vUv;  fullUv = gl_FragCoord.xy / uScreenResolution
uv     = mix(geoUv, fullUv, pow(uCover, 0.2))
h1     = noise(geoUv · noiseScale)
h2     = noise(geoUv · 0.3 · noiseScale + h1.xy · (2.3 + hash21(fullUv)·0.2))
shimmer = pow(h2.rgb, 0.8) · (1.25 + uSplit·1.1) + 0.08            // bright, colourful noise
col    = shimmer
if uCover > 0.001:
    inv = 1 − uCover
    scene = 0
    for i in 0..4:  fi = i/5
        wuv   = uv + (h2.xy − 0.5)·inv
        power = inv·5 + fi·0.2·inv
        scene.r += tex(uSceneTex, lens(wuv − 0.5, 1.00·power) + 0.5).r
        scene.g += tex(uSceneTex, lens(wuv − 0.5, 1.05·power) + 0.5).g
        scene.b += tex(uSceneTex, lens(wuv − 0.5, 1.10·power) + 0.5).b
    scene /= 5;  scene *= 1 + 3·inv;  scene *= mix(0.5 + shimmer, 1, uCover)
    w   = smoothstep(0, smoothstep(0, 1, h2.b), −h2.g + 2·uCover)
    col = mix(shimmer, scene, w)
alpha = smoothstep(0.05, 0.35, uSplit)
out (col, alpha)
lens(r, a) = r · (1 − a·dot(r, r))          hash21 = the usual fract(sin(dot(p, (12.9898, 78.233)))·43758.5453)
```

Look: edge-on at first (it stands in z along the cut), so with the tilt it reads as a thin
bright sliver along the diagonal, fading in over `uSplit` 0.05 → 0.35 (`serviceRot` ≈ 0.075
→ 0.2). From `serviceRot` 0.35 it stretches (z ×41 by 1, x/y ×2.5), from 0.45 it turns face-on
(unfold 90° about the cut by 0.85), filling the view with the shimmer; then (cover > 0) the
shimmer dissolves in noisy blotches (`w`) into a lens-warped, RGB-split, over-bright copy of
the service scene that relaxes to the plain service frame as cover → 1. In the mid-dive phone
frame we captured, the screen was a full-bleed bright white-yellow noise field.

### 6.5 Cover (stage, after the glass update)

```
L = 1 + serviceRot^1.2 · 7                      // dive zoom
B = (4·aspect/L)·|perp.x| + (4/L)·|perp.y|      // half-extent of the view measured across the cut
k = planeHalfWidthWorld · max(0.2, sin(planeUnfold·π/2))
H = ss(1.05, 1.35, k/B)
cover = min(H, ss(0.65, 0.85, serviceRot))
stage.serviceVisible = cover;  screen.uCover = cover;  mix.uVisibleService = cover
```

| `serviceRot` | zoom | half offset (world) | uSplit | z-scale | unfold | k/B 1024×768 | k/B 375×812 | cover |
| ------------ | ---- | ------------------- | ------ | ------- | ------ | ------------ | ----------- | ----- |
| 0.10 | 1.44 | 0.13 | 0.13 | 3.0  | 0    | 0.04  | 0.06  | 0     |
| 0.20 | 2.01 | 0.43 | 0.42 | 3.0  | 0    | 0.05  | 0.08  | 0     |
| 0.40 | 3.33 | 0.99 | 0.97 | 5.0  | 0    | 0.15  | 0.23  | 0     |
| 0.50 | 4.05 | 1.30 | 1    | 19.2 | 0.04 | 0.69  | 1.05  | 0     |
| 0.55 | 4.42 | 1.87 | 1    | 30.1 | 0.16 | 1.43  | 2.19  | 0     |
| 0.65 | 5.17 | 4.20 | 1    | 56.1 | 0.50 | 9.1   | 13.9  | 0     |
| 0.70 | 5.56 | 5.90 | 1    | 69.9 | 0.68 | 15.1  | 23.1  | 0.156 |
| 0.75 | 5.96 | 7.82 | 1    | 83.4 | 0.84 | 21.3  | 32.6  | 0.500 |
| 0.80 | 6.36 | 9.82 | 1    | 95.9 | 0.96 | 26.9  | 41.2  | 0.844 |
| 0.85 | 6.76 | 11.7 | 1    | 107  | 1    | 32.0  | 48.9  | 1     |
| 1.00 | 8.00 | 14.8 | 1    | 123  | 1    | 43.6  | 66.6  | 1     |

So the geometric term is saturated well before the time term: cover = ss(0.65, 0.85, g) in
practice. Keep the full formula anyway (it guards against a very wide aspect).

### 6.6 Stage changes (render order and conditions)

```
… lerps (§6.1) … camera rig (unchanged; ortho, no pointer follow)
glass.hover, glass.update(dt, lenisVel)            // uses last frame's dive
glass uniforms: uVisionRotate = visionRot; uServiceRotate = serviceRot
screen uniforms: uServiceIn = serviceListIn; uVisionRotate = visionRot
glass.setDive(serviceRot)
cover (§6.5)
… wall, grids, thumbs; service.update(time, thumbIndex, serviceListIn, cognexaIn, cognexaView, cognexaFade)
wipe smoothing; mix.uVisibleMission = wipe; mix.uMissionBlur; mix.uVisibleService = cover
render main (+ glass pass)
if wipe > 0.002 or visionRot > 0.002:                          // NEW: "or visionRot"
    dive camera: copy ortho; zoom = 1 + serviceRot^1.2·7; position.y = −0.15·serviceRot
    render missionScene (contains outline + screen plane) with hOrtho > 0.5 ? dive : main camera
if cover > 0.002 or serviceRot > 0.002 or visionRot > 0.3:     // NEW (ours: `serviceVisible > 0.002` only)
    render service scene with the service camera into rtService
thumbs, mix, bloom, final (unchanged)
```

- The **dive camera** (exists in ours) zooms toward (0, −0.15), the X centre: at zoom 8 the
  view is ±0.5 units tall; the mission grid's cells grow ×8 (crosses every ≈ 1264 px at
  1024×768, lines every ≈ 177 px), so the grid swells past the screen during the dive.
- `uVisibleService = cover` is a straight cross-fade in the mix (exists in our shader).
- The service scene is drawn from `visionRot` > 0.3 on (during vision) even though invisible:
  a warm-up. Ours should do the same (it also keeps the screen plane's previous-frame
  texture valid).
- Lerp lag: everything above follows `serviceRot` (≈ 0.1 s behind scroll at 60 fps, `rate 1`).

## 7. Service scene

### 7.1 Scene and camera

- `Scene`, background `#000000`. `PerspectiveCamera(50°, aspect, 0.1, 100)` at (0, 0, 10),
  looking down −z. Resize: aspect = CSS width/height; `s = max(visH, visH·aspect)` with
  `visH = 2·10·tan(25°) = 9.326` → **s = 12.25 at 1024×768 (aspect 1.314), 9.326 at 375×812**.
  `uScale = (s, s, 1)` shared by panels and the ghost wall; the grid gets the same `s`.
- Contents, in add order: panel 0, 1, 2; ghost wall; grid group.

### 7.2 Shared uniforms (per frame)

`uThumbnailScroll = min(3, thumbIndex)`, `uServiceIn = serviceListIn`, `uCognexaIn`,
`uCognexaView`, `uCognexaFade` (0 in M10), `uScale` (resize), `uTime = time` (wall only).

`thumbIndex` at rest: service top `p` = 1/5.5 → thumbScroll 1.136 → magnet 1.055 (panel 0
almost centred, shifted 0.055·0.95·s left, §7.3); `S + 1.4vh` → p 0.436 → 2.027 →
2.011 (panel 1 centred). Before the service runway (`p` = 0): 0.5 → magnet 0.8.

### 7.3 Panels (3 meshes)

`PlaneGeometry(1, 1, 16, 8)`; `ShaderMaterial`, `transparent`, `DoubleSide`,
`depthWrite: false`, `frustumCulled = false`; renderOrder 2 (panel 2: 5, define
`IS_COGNEXA`). Uniforms: `uInstanceId` = n, `uTex` = service texture n, `uCanvasAspect` =
width/height, `uVideoAspect` = 16/9, + shared.

Vertex:

```
x      = instanceId − (thumbScroll − 1)                  // 0 when this panel is current
local  = position.xy · 0.3;  local.x *= (16/9)·0.85      // 0.4533 × 0.3 of s
local.x += x·0.95 − 0.05·(1 − cognexaIn)
(not Cognexa) local.x −= cognexaView·0.5
θ      = local.x·π + (1 − serviceIn)·8 − cognexaIn·2
wave   = 4·serviceIn·(1 − cognexaIn)
pos    = (local.x·s, local.y·s, −sin θ · wave)
vUv = uv; vLocal = uv − 0.5
(Cognexa only: per-vertex peel to a full-screen quad by cognexaView — M11)
```

Fragment: `col = tex(uTex, vUv).rgb`; non-Cognexa `col *= smoothstep(1.0, 0.3, |vLocal|)`
(centre 1, edge midpoints 0.84, corners 0.38); Cognexa `col *= 1 − cognexaFade`; `col *= 0.7`;
alpha = `smoothstep(0.5, 1, serviceIn)`.

Geometry on screen (serviceIn = 1): a panel is 0.4533·s × 0.3·s = **5.55 × 3.68 world at
1024×768** (≈ 457 × 303 px at z = 0; 82.35 px/unit), **4.23 × 2.80 at 375×812** (≈ 368 × 244 px,
nearly the full width; 87.07 px/unit). Neighbours sit 0.95·s apart (11.6 / 8.9 world): off
screen. The current panel spans `local.x` −0.277 … 0.177, i.e. θ −0.87 … 0.56 rad, so its
**left edge is pulled ≈ 3.05 units toward the camera and its right edge pushed ≈ 2.1 back**:
a strongly foreshortened, gently S-curved screen, bigger on the left (≈ 1.4× at the left
edge), centred ≈ 0.05·s left of centre (−50 px desktop, −41 px phone) plus the magnet offset.
As `serviceIn` rises, `(1 − serviceIn)·8` rolls the wave through the panels (they swing and
"un-curl" into place) while they fade in over `serviceIn` 0.5 → 1. Scrolling the service
runway slides the row left by 0.95·s per panel, the wave phase following each panel's x.
The `.service-item` text block and its dark radial backdrop sit bottom-left over it.

### 7.4 Ghost wall ("SERVICES" band) and grid

Wall: `PlaneGeometry(1, 1, 64, 1)`, opaque `ShaderMaterial` (`depthWrite: false`),
renderOrder 0, `frustumCulled = false`.

```
vertex: local = (position.x·1.4, position.y)
        θ = local.x·π + (1 − serviceIn)·8 − cognexaIn·2;  wave = 4·serviceIn·(1 − cognexaIn)
        pos = (local.x·s, local.y·s·1.7, −sin θ · wave)
fragment:
        t = vUv;  t.y *= 4.5;  t.x = t.x·1.1 + thumbScroll·0.2 + time·0.015
        t.x = fract(t.x)·1.1;  t.y = fract(t.y)
        glyph = titleTex(t).a · mix(0.8, 0, serviceIn)          // gone once services are in
        texUv = ((vUv.x − 0.5)·0.7 + 0.5, vUv.y)
        col = blurTex(active)(texUv).rgb · (1 − vUv.x) · 0.4 + glyph
        col *= 1 − cognexaIn·0.92
        out (col, 1)
```

`active` = `serviceBlurTexture(clamp(round(thumbIndex − 1), 0, 2))` (the 64×36 copy), so the
wall carries a blurred glow of the current panel, strongest on the left, black to the right.
Title texture: blocky lettering "SERVICES" on a **1074×192** canvas, letter height 148,
stroke 0.24, gap 0.12 (same drawer as the XERO texture; sRGB, anisotropy 4, RepeatWrapping).
Our `lettering.ts` lacks **V, I and C**: V = two strokes from the top corners (width `a`) meeting
in a `a`-wide foot at the bottom centre; I = one centred vertical bar `a` wide; C = top bar,
left bar, bottom bar. Widths are already in `LETTER_WIDTH`.

Grid: a `GridTunnel({ dark: false, cylinder: true })` (white, alpha 0.5), **`uGrid` (75, 50)**
(crosses stay 9 × 9), scale `s` (same formula as the hero grid's camera-based resize),
`setScroll(time·0.01 + thumbIndex·0.3)` — it drifts slowly with time and steps with each panel.
Our `GridTunnel` needs a `setGrid(x, y)` (or constructor option).

Reference (phone, service top, settled): black, the white cylinder grid bowing toward the
viewer, faint `+` marks, the WEB panel's screenshot as a skewed screen in the upper middle,
partly under the text backdrop; at `S + 1.4vh` the SEARCH panel, darker.

### 7.5 Service media (in our `WorksMedia`)

Three more items after the works, seeds **100, 101, 102**:

| # | title    | sub                     | pal                               | flag     | original image (1600×900)               |
| - | -------- | ----------------------- | --------------------------------- | -------- | --------------------------------------- |
| 0 | `WEB`    | `SITES + LANDING PAGES` | `#FF6A1F`, `#7A2E0C`, `#05070A`   |          | `/img/works/service-web.jpg?v=20261030` (48 KB; a dark site hero "Welds that hold.") |
| 1 | `SEARCH` | `AI + TRADITIONAL`      | `#2EE6FF`, `#0E5C77`, `#05070A`   |          | `/img/works/service-search.jpg` (37 KB) |
| 2 | (empty)  | (empty)                 | `#EAF2F5`, `#BFE9F5`, `#8FD8EE`   | `bright` | `/img/works/cognexa-reel.jpg` (57 KB)   |

- Canvas **1024×576** without an image (ours), 1600×900 when an image is configured; the
  64×36 blur copy as for works; MirroredRepeat until a photo loads, then ClampToEdge.
- `media.update(time)`: at most every **0.12 s**, repaint each service item **without** a
  photo with `drawWorkArt(…, seed, time)` and flag both textures for upload. Works items are
  never repainted.
- `bright` changes `drawWorkArt`: stripe alpha `0.08 + r·0.1` (instead of `0.1 + r·0.18`) and
  every stripe white (instead of alternating black/white). The random call order is
  unchanged. Add `bright?: boolean` to the record type.
- Accessors `serviceTexture(i)`, `serviceBlurTexture(i)`.

## 8. Reduced motion, no 3D, no JS

### 8.1 Reduced motion

`prefers-reduced-motion: reduce` → the original never boots WebGL: `body.no-3d`, loader done,
static layout (§8.3). Ours does the same in `main.ts` already. No vision tilt, no dive, no
service scene, no service controller.

### 8.2 WebGL failure

Same fallback (the service and vision controllers are only created after a successful stage
init).

### 8.3 Static layout (`body.no-3d` or not `js-enabled`)

Shared fallback list (same as M8/M9): `.service-layer`, `.mv` → `position: relative; inset:
auto; opacity: 1; pointer-events: auto; overflow: visible; padding: 9vh 5vw`; `.service-item`,
`.mv__inner` → `position: static; inset: auto; transform: none; opacity: 1; width: auto;
max-width: 68ch`; `.service-item { margin-bottom: 7vh }`; `.service-item::before { display:
none }`; `.service-scroll { display: none }`; `.mv__ttl-text { fill: currentColor; stroke: none }`.

On the original's dark fallback page the vision copy keeps its light-theme colours: the
columns' body text is `--bg` (near-black) on near-black, i.e. unreadable, and the label rules
are dark. **Deliberate fix (as M8 did for mission)**: under `body.no-3d` / `html:not(.js)`
set `.mv--vision .mv__col p { color: var(--fg) }`, `.mv--vision .mv__col i { border-bottom-
color: var(--rule) }`, `.mv--vision .mv__en { color: var(--ink-15) }`; the title already
takes `currentColor` (= `--fg`). Service items need no colour fix (already light on dark).
The runways collapse under `html:not(.js)` (existing rule); under `body.no-3d` add
`.service-scroll { display: none }` next to the works rule.

## 9. Rail, header, `data-light` summary

| Range (downward)                  | `data-section` (orig / ours) | `data-light` | rail      | glass row |
| --------------------------------- | ---------------------------- | ------------ | --------- | --------- |
| `VT − vh` … `VO − vh`             | vision / vision              | true         | METHOD    | vision    |
| `VO − vh` … `SI − vh`             | service_in / vision_out      | **false** (ours: change) | SERVICES | vision |
| `SI − vh` … `S − vh`              | service_in / service_in      | false        | SERVICES  | vision    |
| `S − vh` … (Cognexa, M11)         | service / service            | false        | SERVICES  | service   |

Light-theme CSS (header, rail) exists from M8; nothing new.

## 10. Build map (our code)

| File | Change |
| ---- | ------ |
| `index.html` | Add `.mv--vision` and `.service-layer` markup (§3) after `.calc`; add `.service-scroll` with three `.service-scroll__item[data-service]` inside the service runway (`data-runway="service"`). |
| `src/styles/runways.css` | `.runway--service`: drop the `calc(… 225vh)` height (keep `min-height: 0`); add `.service-scroll__item { height: 150lvh }`; no-3D hide `.service-scroll`. |
| `src/styles/mission.css` | Vision rules (§4.2) + no-3D colour fix (§8.3). |
| `src/styles/service.css` (new) + import in `main.ts` | §5.1 and the no-3D rules for the service layer/items. |
| `src/scroll/sections.ts` | `vision-out` → `light: false` (§2.3). |
| `src/ui/mission.ts` | Export `visionOutProgress`; `initMission` (or a new `initVision`) runs `new MvLayer('.mv--vision').update(vision, visionOut, dt)` after the calc layer each frame. |
| `src/ui/service.ts` (new) | `serviceInProgress`, `serviceProgress`; `ServiceCopy` (§5.2) fed with section, `serviceIn`, `serviceProgress`, `stage.serviceVisible`. |
| `src/main.ts` | Feed `vision`, `serviceIn`, `serviceProgress` into `stage.setScrollState`; create the vision and service controllers (3D path only); add `ServiceScene` layer after the hero (needs `hero.glass`). |
| `src/gl/stage.ts` | Lerps §6.1 (`visionRot`, `serviceListIn`, `thumbScroll`/`thumbIndex`, Cognexa lerps at 0); expose `visionRot`, `serviceRot`, `thumbIndex`, `serviceListIn`, `serviceTexture` (target texture); mission render condition `|| visionRot > 0.002`; service render condition §6.6 (also on the warm-up frame). |
| `src/gl/hero/glass-x.ts` | `setDive`, half offsets on the glass, screen plane geometry/material/uniforms, unfold, stretch, `planeHalfWidthWorld`, `planeUnfold` (§6.3–§6.4). |
| `src/gl/hero/hero.ts` | Set `uVisionRotate`/`uServiceRotate` each frame; call `glass.setDive(stage serviceRot)` after `glass.update`. |
| `src/gl/service/service.ts` (new) | `ServiceScene` (StageLayer): scene, camera, panels, ghost wall, grid (§7); computes cover (§6.5), sets `stage.serviceVisible`, screen `uCover`, `uSceneTex`; registers `stage.serviceView`. Shaders in the same file or `src/gl/shaders/service.ts`. |
| `src/gl/works/media.ts`, `src/content/works.ts` | Service records (§7.5), `bright`, `serviceTexture/BlurTexture`, the 0.12 s repaint in `update(time)` (layer `update` gets `ctx.time`). |
| `src/gl/textures/lettering.ts` | Letters V, I, C; `createServicesTexture()` (1074×192, 148, 0.24/0.12). |
| `src/gl/hero/grid.ts` | `setGrid(x, y)` for the service grid's (75, 50). |
| `tests/vision-services.spec.ts` (new) | §11. |

Layer order in `stage.add`: media → hero → works panels → mission scene → **service scene**
(after the hero so the glass update has run; the cover uses this frame's plane values).

## 11. Test checklist

1. Markup/text diff of `.mv--vision` and `.service-layer` vs §3 (`&amp;`, "optimisation",
   aria-hidden icons, `visually-hidden` heading, viewBox `0 0 1180 98`).
2. Runway tops/heights vs §2.1 at 1024×768 and 375×812 (±1 px); service = 3 × 150lvh.
3. Progress maths: at the §2.5 scrollY values (snap held off), `vision`, `visionOut`,
   `serviceIn`, `serviceProgress` within ±0.005.
4. Vision fade: `data-visible` flips at `vision` 0.02 / `visionOut` 0.98; root opacity 1
   immediately on entry; at `visionOut` 0.25 opacity 0.5 / blur 5 px; 0.5 → 0 / 10 px;
   title dashoffset → 0 and `--fill` → 1 at vision top after ≥ 1 s; `.mv__en` opacity ≈ 1.
5. Vision boxes and computed styles vs §4.3 (both sizes; 3 columns at 1024, 1 at 375).
6. Sections/theme (down-scroll with the wheel): `data-light` true at `VO − vh` (at rest),
   false 3 px below it; rail METHOD → SERVICES there; `data-section` `service` from `S − vh`.
7. Service layer: opacity equals `serviceIn` (raw) whenever visible; no item visible before
   `stage.serviceVisible` > 0.97 and `serviceIn` > 0.9; at `S` item 0 opacity → 1 within
   0.65 s; at `S + 1.4vh` item 1 = 1, item 0 = 0; past `S + 2.143vh` both 0.
8. Service boxes and computed styles vs §5.3 (both sizes, both items).
9. Stage probes (expose via `window.__px.stage`): `serviceVisible` ≈ ss(0.65, 0.85,
   `serviceRot`) (±0.01); glass half world offset = 12·splitMesh(dive); screen
   `uSplit`, scale and unfold per §6.3 for dive 0.2 / 0.5 / 0.75 / 1; dive camera zoom
   1 + g^1.2·7.
10. Render conditions: mission scene drawn while `visionRot` > 0.002 even if wipe ≈ 0;
    service scene drawn from `visionRot` > 0.3; nothing drawn into the service target
    before that (count renders in a probe).
11. Frames (visual reviewer, both sizes): vision top (§4.3 description); `serviceIn` ≈ 0.3
    (thin bright sliver along the X diagonal on the light scene, grid zooming); ≈ 0.6
    (screen mostly bright shimmer); ≈ 0.75 (shimmer dissolving into the service scene,
    lens-warped and RGB-split); service top (black, white curved grid, skewed WEB panel
    upper middle, item 0 text bottom-left with dark backdrop); `S + 1.4vh` (SEARCH panel,
    item 1). Our panels show generated animated art, not the screenshots (accepted, as M7).
12. Panel motion: art repaints at most every 0.12 s (texture version increments ≈ 8/s);
    panels fade in over `serviceIn` 0.5 → 1; panel row moves 0.95·s per index.
13. Snap: released between `VO − vh` and `S`, the page settles on one of them; `S + 1.4vh`
    stop works.
14. Reduced motion and WebGL unavailable: static layout, vision columns readable (our fix),
    services listed in flow, no service-scroll spacers, no console errors.
15. Scroll back up from service to vision: layer opacity 0 at once in vision; vision copy
    returns (blur clears) as `visionOut` drops below 0.5; light theme back (ours at
    `VO − vh`).
16. Performance: no extra frame cost before vision (service scene not drawn); 60 fps on
    desktop through the dive.

## 12. UNKNOWN

- **Desktop WebGL frames of the dive** were not captured: the pane's screenshots at
  1024×768 are cropped (device pixel ratio 3), so the dive's look is from the shader code and
  one mid-dive phone frame (bright white-yellow noise). Exact colours of the shimmer depend on
  our noise field matching M4/M5's.
- **Live cover / lerp values** were not read: the original's stage object is not exposed;
  §6.5 is computed from the code. Timings at a given scroll speed depend on the lerp lag.
- **Section order at a shared trigger start** (vision-out vs service-in at `VO − vh`) was
  confirmed on the phone by wheel scrolling (`service_in` logged at y 14581 just past
  14553.6), not at 1024×768. The upward reading matched (`service_in` ≈ `SI − 0.5vh`,
  `vision_out` ≈ `VO`, `vision` ≈ `VT`).
- **Where `cognexa` begins** on a downward scroll (item 2 at `S + 2vh` per the code vs
  cognexa top − vh per M2) was inconclusive in the wheel test (snap interfered). It matters
  here only for `hideAll` (driven by the index, which is unambiguous); settle it in M11.
- **Panel 2 (Cognexa reel) peel and fade** belong to M11; this spec only fixes its mesh,
  render order and uniforms so the lerp order is right.
- **Tablet (768–900 px)**: `.mv__cols` collapses to one column at ≤ 900 px; not captured.
- **The service screenshots** are client assets; like the works, we ship generated art
  unless the owner supplies images (then set `img` and the canvas becomes 1600×900).
