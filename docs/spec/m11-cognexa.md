# M11 spec: Cognexa (panel peel, framed layer, shade, binary trail) and the hand-off to the ledger

Read from the original's running page, its served HTML, its CSS rules (`document.styleSheets`)
and its shipped bundle (`/assets/experience-Dig7yGHz.js`), browser pane, 11 Dec 2026, at
1024×768 (layout width 1009, DPR 3) and 375×812 (mobile emulation, Android UA). Numbers and
strings are the original's; the code that implements them is ours. Builds on M2 (runways,
sections, snap, chrome), M4 (stage, lerper, mix pass), M7 (media), M10 (service scene, dive,
`ServiceCopy`, `DiveMotion`). Nothing there is redefined except where this spec says so
(§2.3 section start, §2.4 snap, §6 render gating, §5 panel shader).

## 1. What M11 is

| Piece | Kind | Driven by |
| ----- | ---- | --------- |
| `cognexa` runway (190lvh) | empty spacer (exists) | `cognexa` progress (§2.2) |
| Third `.service-scroll__item` (150lvh, exists) | second half of the service runway | `cognexaIn` progress (§2.2) |
| **Cognexa panel peel** (WebGL) | service panel 2 (the "reel") slides to centre, flattens, peels left-to-right into a full-screen quad, then fades to black | lerps `cognexaIn`, `cognexaView`, `cognexaFade` (§4, §5) |
| `.cognexa` layer | fixed HTML: shade (86 % black), shrinking cyan frame, lead, "Cognexa" wordmark link, paragraph, three-line mono list | raw `cognexa` progress, unsmoothed (§3) |
| `.binary-trail` canvas | fixed full-screen 2D canvas: columns of 0/1 glyphs spawned behind the pointer | pointer + section, **on every 3D section, not just Cognexa** (§7) |
| Hand-off to `.ledger` | layer fade, `footer` section, stage scrolls away | §8 |
| Render gating (ours) | stop drawing what cannot be seen | §6 |

Headline findings:

1. **The `cognexa` section starts at `S + 2vh`, not at the cognexa runway.** The section
   changes on the third service-scroll item's "top at viewport bottom" (both directions), so
   `cognexa` covers the last 1.5 vh of the service runway plus the cognexa runway up to
   `ledger − vh`. Verified: `data-section` = `service` at y 17900, `cognexa` at y 18000
   (`S + 2vh` = 17994.4, 1024×768). This settles M10 §12's open question; our position-based
   `readState` currently switches at `C − vh` (1.5 vh late) and must change (§2.3).
2. **The original never stops rendering anything.** Its frame loop runs every
   `requestAnimationFrame` until the tab is hidden; it always draws the main scene (two passes
   with the glass), draws the light scene whenever `missionVisible > 0.002 || visionRot > 0.002`
   (both stay ≈ 1 for the rest of the page once reached), draws the service scene whenever
   `cover > 0.002 || serviceRot > 0.002 || visionRot > 0.3` (also stays true), runs the five
   post passes, and repaints the three service-art canvases every 0.12 s **from boot, on every
   section** (no visibility condition at all). This continues over the ledger, the outro and the
   footer, after the sticky stage has scrolled off-screen. So there is no "stop point" to copy:
   §6 defines our gating, chosen so every on-screen pixel is unchanged.
3. **The WebGL frame under the Cognexa copy is pure black.** `cognexaFade` reaches 1 by
   `cognexa` = 0.25 (before the DOM layer is half in), and by then the reel quad covers the
   whole canvas (`cognexaView` → 1 at `cognexaIn` = 1). What looks like a dark backdrop is the
   86 % shade over black, plus the binary trail.
4. **The binary trail is page-wide**: target alpha 1 on every section from `kv` to `cognexa`,
   0 on `footer`; dark-on-light colours on the light sections. It exists only on the 3D path.
5. **The frame shrinks in as the layer fades in**: its CSS size is driven by the layer opacity
   (`--progress`), from 50 px outside the viewport on each side to 50 px inside.
6. **No-3D fallback bug in the original**: `.cognexa__en` stays `position: absolute` below
   the block and ends up under the ledger (invisible). We fix it (§9.3).

## 2. Scroll: runways, progress, sections, snap

### 2.1 Runways (served HTML and CSS; ours already matches)

```html
<section class="runway runway--service" data-top-section="service">
  <div class="service-scroll"> … three .service-scroll__item[data-service] (150lvh each) … </div>
</section>
<section class="runway runway--cognexa" data-top-section="cognexa"></section>
```

`.runway--cognexa { height: 190lvh; min-height: 0 }`. The ledger follows the cognexa runway
directly: `.content-wrap` (which holds the sticky stage) ends at the cognexa runway's bottom,
so `ledger top = C + 1.9lvh`.

Measured (document scrollY, `S` = service runway top, `C` = cognexa runway top):

| Viewport | `S` | item 2 top (`S + 3vh`) | `C` | cognexa h | ledger top | vh |
| -------- | --- | ------------------------------ | --- | --------- | ---------- | -- |
| 1024×768 | 16458.4 | 18762.4 | 19914.4 | 1459 | 21373.6 | 768 |
| 375×812  | 17395.6 | 19831.6 | 21049.5 | 1543 | 22592.4 | 812 |

(1.9 × 768 = 1459.2, 1.9 × 812 = 1542.8; the box heights round.)

### 2.2 Progress values (ScrollTrigger, raw, clamped 0…1, `y` = Lenis scroll, `vh` = innerHeight)

| Name | Trigger | start → end | Formula | Used by |
| ---- | ------- | ----------- | ------- | ------- |
| `cognexaIn` | service item 2 | "top bottom" → "bottom bottom" | `(y − (I2 − vh)) / h(I2)` = `(y − (S + 2vh)) / 1.5vh` | lerp `cognexaIn` (§4) |
| `cognexa` | cognexa runway | "top bottom" → "bottom bottom" | `(y − (C − vh)) / h(C)` = `(y − (C − vh)) / 1.9vh` | `.cognexa` layer (§3), lerp `cognexaFade` (§4) |

`I2` = item 2 top, `h(·)` = element height (use the measured boxes, so lvh ≠ vh on phones is
handled). `cognexaIn` ends exactly where `cognexa` starts (`C − vh` = `S + 3.5vh`).

Key positions:

| Event | Formula | 1024×768 | 375×812 |
| ----- | ------- | -------- | ------- |
| `cognexa` section, `cognexaIn` starts | `S + 2vh` | 17994.4 | 19019.6 |
| text index → 2 (`hideAll`), thumb target jumps 2.2 → 2.8 | `S + 2.143vh` (`serviceProgress` = 4/7) | 18104 | 19135 |
| thumb target reaches 3 (reel centred) | `S + 2.929vh` (= 5/7) | 18707 | 19774 |
| `cognexaIn` = 1, `cognexa` starts | `C − vh` | 19146.4 | 20237.5 |
| layer starts fading in (`cognexa` 0.18) | `C − vh + 0.342vh` | 19409.1 | 20515.2 |
| `cognexaFade` target 1 (`cognexa` 0.25) | `C − 0.525vh` | 19511.2 | 20623.2 |
| layer fully in (0.6) | `C + 0.14vh` | 20021.9 | 21163.2 |
| snap stop (0.9) | `C + 0.71vh` | 20459.7 | 21626.0 |
| layer starts fading out (0.92) | `C + 0.748vh` | 20488.9 | 21656.9 |
| layer 0, section `footer`, stage starts scrolling away | `C + 0.9vh` = ledger − vh | 20605.6 | 21780.4 |
| stage fully off-screen | ledger top | 21373.6 | 22592.4 |

Probe (1024×768, layer opacity / frame box x,w,h): y 19409 → 0.0003 / −50, 1108.9, 867.9;
19500 → 0.1487 / −35.1, 1079.3, 838.3; 19700 → 0.4749 / −2.5, 1014, 773; 19900 → 0.8010 /
30.1, 948.8, 707.8; 20022 → 1 / 50, 909, 668; 20530 → 0.6507; 20600 → 0.0514; 20610 →
`footer`, 0. All equal the §3.2 formulas.

Helpers (new `src/ui/cognexa.ts`, same clamp pattern as `serviceProgress`):
`cognexaInProgress(runways, y, vh)`, `cognexaProgress(runways, y, vh)`. The registry needs the
item-2 box: add `RunwayRegistry.serviceItem(i): RunwaySpan` (measured like the runways from
`.service-scroll__item[data-service="i"]`) or derive `S + (2/3)·serviceHeight` (exact, since the
three items are equal).

### 2.3 Sections, theme, rail, header (original, both directions)

The service items' triggers ("top bottom" → "bottom bottom") call `enter('cognexa')` for item 2
and `enter('service')` for items 0/1, on enter and on enter-back. The cognexa runway trigger calls
`enter('cognexa')` on enter-back and `enter('footer')` on leave (its end, `C + 0.9vh`).

| Range | `data-section` | `data-light` | rail | header |
| ----- | -------------- | ------------ | ---- | ------ |
| `S − vh` … `S + 2vh` | service | false | SERVICES | never hides |
| `S + 2vh` … `C + 0.9vh` | **cognexa** | false | **hidden** (`data-hidden`) | hides on scroll down, shows on scroll up |
| `C + 0.9vh` … | footer | false | hidden | same; compact (M2) |

Upward: `cognexa` from `C + 0.9vh` down to `S + 2vh` (item 2's end is `C − vh`, its enter-back
re-asserts cognexa; item 1's enter-back at `S + 2vh` gives `service`). So the range is the same
in both directions.

**What we build** (`src/scroll/chrome.ts` `readState`): after picking the runway at
`y + vh − EDGE`, if it is `service` and `y + vh − EDGE ≥ item-2 top`, the section is `cognexa`
(role `{ rail: null, light: false }`, exists). Everything keyed on `cognexa` then moves 1.5 vh
earlier, as on the original: rail hidden, header hide zone, `stage.changeSection('cognexa')`
(glass row `service`, unchanged), `ServiceCopy` visibility (already includes `cognexa`),
trail colours (§7). Rail ticks unchanged (rail hidden anyway).

### 2.4 Snap (correction to M2/our `snap.ts`)

The original has two separate snappers here: the service runway (`S` … `S + 3.5vh`) snaps to
`S` or `S + 1.4vh` (nearest); the cognexa runway trigger (`C − vh` … `C + 0.9vh`) snaps to
`C + 0.71vh`. So a stop anywhere in the reel peel up to `C − vh` settles **back on the SEARCH
stop**, and from `C − vh` on it settles on the Cognexa stop. Ours treats all stops as one
"nearest" list, which flips at the midpoint (≈ `S + 3.3vh`). Fix: in the scene zone, positions
`≥ C − vh` use only `[C + 0.71vh]`; positions `< C − vh` use the other stops. The zone still ends
at `ledgerStart − vh` (= `C + 0.9vh`); beyond it the page scrolls freely.

## 3. The `.cognexa` layer

### 3.1 Markup and copy (served HTML; insert after `.service-layer`, before `<main>`)

```html
<div class="cognexa" data-visible="false">
  <div class="cognexa__shade"></div>
  <div class="cognexa__frame">
    <span class="cognexa__cross cognexa__cross--tl"></span>   … --tr, --bl, --br (display: none)
    <span class="cognexa__rect-line cognexa__rect-line--top"></span>
    <span class="cognexa__rect-line cognexa__rect-line--right"></span>
    <span class="cognexa__rect-line cognexa__rect-line--bottom"></span>
    <span class="cognexa__rect-line cognexa__rect-line--left"></span>
  </div>
  <div class="cognexa__content">
    <div class="cognexa__main">
      <h2 class="cognexa__lead">Where our AI search work comes from</h2>
      <a class="cognexa__logo" href="https://www.cognexa.co.za" target="_blank"
         rel="noopener noreferrer" aria-label="Visit cognexa.co.za">
        <span class="cognexa__wordmark">Cognexa</span>
        <svg class="cognexa__arrow" viewBox="0 0 80 60" aria-hidden="true">…</svg>
      </a>
      <p class="cognexa__text">We build AI systems for a living. That’s our second company,
        <a class="cognexa__link" href="https://www.cognexa.co.za" target="_blank"
           rel="noopener noreferrer">cognexa.co.za</a>. It’s why optimising for AI search
        (ChatGPT, Perplexity, Google AI Overviews) ships with every engagement here instead of
        appearing as a line item.</p>
    </div>
    <p class="cognexa__en">AUTOMATION
AI SEARCH OPTIMISATION
CUSTOM AI BUILDS</p>
  </div>
</div>
```

- Curly apostrophes (`’`) in "That’s" and "It’s". The lead is lower/sentence case in the HTML,
  upper-cased by CSS. The `.cognexa__en` text has real newlines (rendered by `pre-wrap`); keep
  them literal in the file (no indentation inside the element).
- Arrow icon (redraw ours in the same 80×60 box, stroke `currentColor`, width 3, no fill): a
  left bracket from (14,4) bowing out to x 4 at mid-height and back to (14,56); its mirror on the
  right (66,4) → x 76 → (66,56); a diagonal arrow from (30,42) to (50,22) with an open head
  (34,22) → (50,22) → (50,38). Three paths.
- The served HTML has no `inert`; the controller adds it on its first frame while hidden
  (§3.2). Ship without it: on the no-JS/no-3D path the layer is in the flow and its links must
  stay focusable.

### 3.2 Controller (every frame, after `ServiceCopy`, raw values, no smoothing)

```
c        = cognexa progress (raw)
fadeIn   = clamp((c − 0.18) / 0.42)          // 0.18 → 0.60
fadeOut  = clamp((1 − c) / 0.08)             // 0.92 → 1.00
s        = section == 'footer' ? 0 : fadeIn · fadeOut
root.style.opacity            = s
root.data-visible             = s > 0.01
root.inert                    = !(s > 0.01)
.cognexa__frame --progress    = s
```

Not section-gated otherwise: before `C − vh` the raw progress is 0, so `s` = 0.
Write attributes only on change (our chrome's `setAttr` pattern).

### 3.3 CSS (desktop / base)

```
.cognexa              position: fixed; inset: 0; z-index: 20; pointer-events: none; opacity: 0
.cognexa__shade       position: absolute; inset: 0; background: rgba(5,7,10,.86)
.cognexa__frame       position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%);
                      width:  calc(100% − (−100px + var(--progress, 0) · 200px));
                      height: calc(100% − (−100px + var(--progress, 0) · 200px))
.cognexa__cross       display: none
.cognexa__rect-line   position: absolute; background: var(--signal); opacity: .55
  --top               top: 12.5px; left: 20px; right: 20px; height: 1px
  --bottom            bottom: 12.5px; left: 20px; right: 20px; height: 1px
  --left              left: 12.5px; top: 20px; bottom: 20px; width: 1px
  --right             right: 12.5px; top: 20px; bottom: 20px; width: 1px
.cognexa__content     position: absolute; left: 50px; right: 50px; top: 50%;
                      transform: translateY(-50%); display: flex; align-items: center
.cognexa__main        padding-left: 4%; filter: drop-shadow(0 0 10px rgba(0,0,0,.3))
.cognexa__logo        display: inline-flex; align-items: center; gap: 22px; pointer-events: auto;
                      margin-bottom: 3.2%
.cognexa__wordmark    position: relative; font-family: var(--display); font-weight: 700;
                      letter-spacing: −.02em; font-size: clamp(72px, 10vw, 200px); line-height: .9;
                      color: var(--fg)
.cognexa__arrow       width: clamp(48px, 5vw, 92px); color: var(--signal)
.cognexa__lead        font-family: var(--mono); font-size: 10px; letter-spacing: .22em;
                      color: var(--signal); margin-bottom: 22px; text-transform: uppercase
                      (weight: the h2 default bold → 700, synthesised on Plex Mono)
.cognexa__text        font-family: var(--text); font-weight: 400; letter-spacing: .005em;
                      line-height: 1.75; font-size: max(14px, .95vw); color: var(--ink-05);
                      max-width: 62ch
.cognexa__link        pointer-events: auto; color: var(--signal); text-decoration: none;
                      border-bottom: 1px solid; transition: opacity .25s
.cognexa__link:hover  opacity: .65
.cognexa__en          position: absolute; right: 0; top: calc(100% + 30px); font-family: var(--mono);
                      font-size: 10px; line-height: 1.9em; letter-spacing: .22em; color: var(--ink-30);
                      width: 22em; white-space: pre-wrap
```

Frame maths: at `s` = 0 the frame is 100 px larger than the viewport (50 px outside each edge),
so the lines sit 37.5 px off-screen; at `s` = 1 it is 100 px smaller, lines 62.5 px inside each
edge. The lines stop 7.5 px short of each other, so the corners are open. Percentages are of the
layout width (1009 at 1024 with a scrollbar).

### 3.4 CSS (≤ 768 px)

```
.cognexa__content     left: 20px; right: 20px
.cognexa__main        position: relative; padding-left: 0; min-width: 0
.cognexa__main::before  content: ""; position: absolute; inset: −30px −12vw −26px; z-index: −1;
                      pointer-events: none;
                      background: linear-gradient(rgba(5,7,10,0), rgba(5,7,10,.8) 18%,
                                  rgba(5,7,10,.86), rgba(5,7,10,.8) 82%, rgba(5,7,10,0))
.cognexa__logo        gap: 12px; margin-bottom: 18px
.cognexa__wordmark    font-size: clamp(44px, 14vw, 72px)
.cognexa__arrow       width: clamp(30px, 9vw, 48px)
.cognexa__lead        margin-bottom: 16px; font-size: 13px; letter-spacing: .14em
.cognexa__en          font-size: 13px; letter-spacing: .12em
```

The frame keeps its 50 px inset on phones, so the copy (20 px margins) crosses the frame lines:
that is the original's look; keep it.

### 3.5 Measured boxes (x / y / w × h, at the snap stop, `s` = 1, fonts loaded)

| Element | 1024×768 (layout 1009) | 375×812 |
| ------- | ---------------------- | ------- |
| `.cognexa`, shade | 0 / 0 / 1009 × 768 | 0 / 0 / 375 × 812 |
| frame | 50 / 50 / 909 × 668 | 50 / 50 / 275 × 712 |
| line top / left | 70 / 62.5 / 869 × 1; 62.5 / 70 / 1 × 628 | 70 / 62.5 / 235 × 1; 62.5 / 70 / 1 × 672 |
| content | 50 / 274.7 / 909 × 218.6 | 20 / 274.9 / 335 × 262.3 |
| main | 50 / 274.7 / 596.7 × 218.6 (pad-left 36.36) | 20 / 274.9 / 335 × 262.3; `::before` inset −30 / −45 / −26 / −45 |
| lead | 86.4 / 274.7 / 560.3 × 13; Plex Mono 700 10 px, ls 2.2, `rgb(46,230,255)` | 20 / 274.9 / 335 × 34 (2 lines); 13 px, ls 1.82 |
| logo | 86.4 / 309.7 / 495.1 × 92.2, mb 17.93 | 20 / 324.9 / 262.1 × 47.3, mb 18 |
| wordmark | 86.4 / 309.7 / 421.9 × 92.2; Archivo 700 102.4 / 92.16, ls −2.048, `rgb(242,245,247)` | 216.3 × 47.3; 52.5 / 47.25, ls −1.05 |
| arrow | 530.3 / 336.6 / 51.2 × 38.4 | 248.3 / 335.8 / 33.8 × 25.3 |
| text | 86.4 / 419.8 / 560.3 × 73.5 (3 lines); Inter 400 14 / 24.5, ls 0.07, `rgb(214,221,227)` | 20 / 390.1 / 335 × 147 (6 lines) |
| link | 500.2 / 423.5 / 99 × 18, `rgb(46,230,255)` | 143.4 / 418.3 / 99 × 18 |
| en | 739 / 523.3 / 220 × 57 (3 lines); Plex Mono 400 10 / 19, ls 2.2, `rgb(116,129,140)` | 69 / 567.1 / 286 × 74.1; 13 / 24.7, ls 1.56 |

Reference frames: desktop: near-black screen, thin cyan rectangle 62 px in from every edge,
cyan mono lead, very large white "Cognexa" with a small cyan bracketed arrow, three lines of
grey body with the cyan underlined link, the mono list bottom-right of the copy. Phone: same,
copy edge to edge (20 px), list right-aligned under it, frame lines visible through the copy.

## 4. Lerps (stage, in the original's order, after `thumbIndex`; rates per M4 lerper)

```
cognexaIn   = lerp('cognexaIn',   scroll.cognexaIn, 0.7)
cognexaView = lerp('cognexaView', clamp(min(3, thumbIndex) − 2.5, 0, 1), 0.7) + 0.5 · cognexaIn
cognexaFade = min(1, lerp('cognexaFade', scroll.cognexa, 0.7) / 0.25)
```

Replace the M10 placeholders in `Stage.updateSceneBlend` (`cognexaIn = 0`, `cognexaFade = 0`).
`cognexaView`'s first term can only reach 0.5 (`min(3, ·) − 2.5`), so the full peel needs
`cognexaIn` = 1: during the service item 2 stretch the reel peels halfway on the thumb index
alone, then completes as `cognexaIn` runs to 1 at `C − vh`.

Our `ScrollState` already has `cognexaIn` and `cognexa`; `main.ts` must feed them.

## 5. The reel peel (service scene, panel 2)

### 5.1 Panel vertex additions (M10 §7.3 is otherwise complete)

New uniforms on every panel: `uCanvasAspect` = canvas CSS width / height (set in `resize`),
`uVideoAspect` = 16/9.

```
coverUv(uv): t = uv − 0.5
             canvasA > videoA ? t.y *= videoA / canvasA : t.x *= canvasA / videoA
             return t + 0.5                        // "object-fit: cover" of a 16:9 image
IS_COGNEXA only, after the normal clip position is computed:
  curve = 0.3
  w     = smoothstep(0, 1, −uv.x · curve + cognexaView · (1 + curve))
  clip  = mix(clip, vec4(position.xy · 2, 0, 1), w)        // quad corners → NDC ±1 (full screen)
  vUv   = mix(vUv, coverUv(uv), w)
```

`w` per vertex (the 16 × 8 grid makes the peel bend smoothly): left edge leads the right by 0.3.

| `cognexaView` | w at uv.x 0 (left) | w at uv.x 1 (right) |
| ------------- | ------------------ | ------------------- |
| 0.25 | 0.20 | 0.00 |
| 0.50 | 0.72 | 0.28 |
| 0.75 | 0.998 | 0.81 |
| ≥ 1.00 | 1 | 1 |

Cover UV: 1024×768 (aspect 1.333 < 1.778) crops the sides, `t.x × 0.75`; 375×812 (0.462)
keeps the middle 26 % of the width (`t.x × 0.26`).

### 5.2 Other Cognexa terms (already in our shaders from M10; now live)

- Panel x: `local.x += x·0.95 − 0.05·(1 − cognexaIn)` → the reel centres exactly at
  `cognexaIn` = 1; panels 0 and 1 additionally shift left by `cognexaView·0.5` (off screen).
- Wave: amplitude `4·listIn·(1 − cognexaIn)` → flat at 1; phase `− 2·cognexaIn`.
- Ghost wall: `× (1 − 0.92·cognexaIn)` → 8 % at full.
- Reel colour: `tex · (1 − cognexaFade) · 0.7`, alpha `smoothstep(0.5, 1, listIn)` (= 1 here).
- Render order 5 and transparent → drawn last; the grid (render order −999/−998, no depth test)
  and the wall/panels (no depth write) are drawn before it, so the full-screen reel covers the
  whole target.

### 5.3 Media

Panel 2's texture is service media 2 (seed 102, `bright`, palette `#EAF2F5 #BFE9F5 #8FD8EE`,
M10 §7.5): a pale, animated generated image in our build. The original loads
`/img/works/cognexa-reel.jpg` (the Cognexa site hero, "AI business automation for South African
companies" on dark navy; phone frame captured mid-peel at y 19459: the darkened hero tilted
across the screen over the white cylinder grid). As for the works, we ship generated art unless
the owner supplies the image.

### 5.4 Look, scrolling down

1. `S + 2vh` → `S + 2.14vh`: section `cognexa`; nothing moves yet (still the SEARCH panel; item 1
   text visible).
2. From `S + 2.14vh`: the text hides (`hideAll`, 0.4 s); the thumb target jumps to 2.8 so the row
   glides left and the reel arrives from the right, already peeling (left edge toward the
   screen's left edge), the wave flattening as `cognexaIn` grows; the grid and ghost wall stay
   behind it, the wall dimming.
3. By `C − vh`: the reel fills the screen, flat, cover-cropped, at 70 % brightness.
4. `C − vh` → `C − 0.525vh` (lerped): the reel fades to black (`cognexaFade`).
5. From `C − 0.66vh`: the `.cognexa` layer fades in over black, frame contracting from outside
   the viewport; fully in at `C + 0.14vh`.

## 6. Render gating (deliberate deviation; on-screen pixels unchanged)

The original keeps every scene drawing to the end of the page (§1 finding 2). Ours already
draws less (`serviceDrawn` gates the art repaint; mission/service only after their first
condition), but once reached those conditions stay true for the rest of the page. M11 adds three
gates, all evaluated in `Stage.frame` **after** the layers' `update` (so `serviceVisible` and the
dive values are this frame's), none on the warm-up frame:

| Gate | Condition | Skip | Why it is invisible |
| ---- | --------- | ---- | ------------------- |
| **A. Service opaque** | `serviceVisible >= 1` (cover saturated; true from `serviceRot` ≥ 0.85 on) | `renderMain()` (both passes and the back copy) **and** the light-scene render | mix pass: `mix(colour, service, 1.0)` returns the service colour exactly; main and light textures contribute nothing |
| **B. Cognexa black-out** | A and `cognexaFade >= 1` and `cognexaView >= 0.995` and `listIn >= 0.995` | the service-scene render; instead clear the service target to black **once** (on entering the state); set `serviceDrawn = false` (stops the 0.12 s art repaint) | the reel quad covers the target (peel ≥ 0.99987 at the right edge, sub-pixel) with colour 0 and alpha ≥ 0.9997, so the drawn target is black to 8-bit precision |
| **C. Stage off-screen** | `y >= ledgerStart` (the sticky stage's bottom has passed the viewport top) | the whole frame: stop the rAF loop as for a hidden tab (`setRunning(false)`); resume when `y < ledgerStart` | nothing of the canvas is on screen |

Notes:

- Gate A starts during the dive (≈ `serviceIn` 0.85 + lerp lag), i.e. through the whole service
  runway and Cognexa. When the visitor scrolls back up, `cover` drops below 1 in the same frame
  that re-enables the renders (layers update before rendering), so no stale frame is shown. The
  glass/hero/mission layers still run their `update` (cheap CPU) so their state stays current.
- Gate B: in practice from shortly after `C − 0.525vh` (fade) and once `cognexaIn` has settled
  (≈ 0.5 s after reaching `C − vh`). It holds through the Cognexa stop, the fade-out and the
  stage scrolling away (`C + 0.9vh` … ledger top), during which the black canvas slides up in
  front of the black ledger. The thresholds are lerp-safe (our `Lerper` approaches its target
  asymptotically and never reaches 1 exactly).
- Gate C uses the engine's scroll (`frame.y`) and `runways.ledgerStart`; feed it from
  `connectStage` (`stage.setOnScreen(y < runways.ledgerStart)`). `setRunning` must combine it
  with `!document.hidden && !contextLost`. Resuming drops the elapsed time (existing
  `clock.getDelta()`), and the lerps resume from their last values, which equal the targets at
  that position (nothing changes past `C + 0.9vh`).
- The post chain (mix, threshold, blurs, final) keeps running under A and B (cheap, and the
  final pass may add the loader/thumbs terms).
- Probes: extend `stage.renderCounts` with `main`; tests assert counts stop advancing under each
  gate and resume on the way back.

## 7. The binary trail (`.binary-trail` canvas)

### 7.1 Element and CSS

Created by script on the 3D path only (after the stage initialises), appended to
`.content-wrap` (ours: `document.body` or `.content-wrap`, any parent that is not a stacking
context): `<canvas class="binary-trail" aria-hidden="true">`.

```
.binary-trail                    position: fixed; inset: 0; z-index: 5; width: 100%; height: 100%;
                                 pointer-events: none
body.no-3d .binary-trail         display: none
@media (prefers-reduced-motion: reduce)  .binary-trail { display: none }
```

Stacking: above the WebGL stage (0), below the ledger (6), the copy layers (20/21) and the header.
Under the Cognexa shade the trail shows at 14 % (it is under the z 20 layer).
Backing store: `dpr = min(2, devicePixelRatio)`; size `floor(innerWidth·dpr) × floor(innerHeight·dpr)`;
transform scaled by `dpr`; resized on `resize` (measured: 2048 × 1536 at 1024×768 DPR 3;
750 × 1624 at 375×812).

### 7.2 Spawning (window `pointermove`, passive; `pointerleave` on window un-seeds)

```
first move after (re)seed: remember (x, y), nothing else
then: (dx, dy) = move delta; remember (x, y); d = hypot(dx, dy)
      if d < 0.8 or alpha < 0.05: stop
      back = (−dx, −dy)/d;  side = (dy, −dx)/d            // behind the motion, and across it
      runs = min(4, 1 + floor(d / 16))
      each run: origin = (x, y) + back·(16 + rnd·52) + side·((rnd − 0.5)·46)
run:  n = 4 + floor(rnd·6) glyphs (4–9); heat = rnd < 0.12; born = now (ms)
      glyph k = 0…n−1: at (origin.x, origin.y + 13k), char rnd < 0.5 ? "0" : "1",
                       delay 26k ms, life 900 + rnd·700 ms, lead = (k == 0), heat
cap:  keep at most 620 glyphs (drop the oldest)
```

So each run is a short vertical column that types itself downward (one glyph every 26 ms),
16–68 px behind the pointer and up to 23 px to either side; faster moves spawn up to 4 runs per
event. Touch drags produce pointer moves too (until the browser takes the gesture for scrolling).

### 7.3 Drawing (every frame, from the page ticker, after the Cognexa layer)

```
dt     = min(0.05, frame delta s)
target = section is one of kv … cognexa (any 3D section) ? 1 : 0      // 0 on 'footer'
alpha += (target − alpha) · min(1, 4·dt)                               // ≈ 0.25 s time constant
light  = the section uses the light theme (ours: the same flag as body data-light)
clear the canvas
if alpha < 0.01 or no glyphs: (if alpha < 0.01, drop all glyphs) stop
font "600 12px 'IBM Plex Mono', ui-monospace, monospace"; textBaseline top
for each glyph: u = (now − born − delay) / life
    u ≥ 1 → remove;  u < 0 → keep, don't draw
    a = (u < 0.05 ? u / 0.05 : 1 − (u − 0.05)/0.95) · alpha;  a ≤ 0 → skip
    with probability 0.06 this frame: flip the char
    colour = light ? (lead 20,27,34 | heat 188,68,12 | else 10,116,138)
                   : (lead 242,245,247 | heat 255,106,31 | else 46,230,255)
    fillText(char, x, y + 9u) in rgba(colour, a)
```

Look: on dark scenes, cyan columns of 0/1 with a near-white head glyph, about one in eight runs
orange, each glyph popping in over ≈ 50–80 ms, drifting 9 px down and fading over 0.9–1.6 s while
flickering. On the light scenes the same in dark ink / teal / burnt orange.

Measured: 20 synthetic moves from (200, 300) to (580, 395) at the Cognexa stop → glyph pixels
in x 165–540, y 312–495 CSS px (behind and below the path), font string as above.

Ours (deliberate, invisible): skip the `clearRect` when the canvas is already clear and there
are no glyphs (alpha at 0 over the ledger and footer).

## 8. Hand-off: cognexa → ledger

1. `C + 0.748vh` → `C + 0.9vh`: the `.cognexa` layer fades out (opacity `(1 − c)/0.08`) and its
   frame grows back out past the edges; the WebGL frame behind is black.
2. At `C + 0.9vh` (= ledger top − vh): section `footer`. Same frame: layer opacity forced 0,
   `inert`, `data-visible` false; `.service-layer` `data-visible` false and opacity "0"; trail
   target 0 (fades in ≈ 0.25 s, then drops its glyphs); rail stays hidden; header compact (M2)
   and keeps hiding on scroll down; stage section `footer` → glass row `default`.
3. `C + 0.9vh` → ledger top: the sticky stage reaches the end of its wrapper and scrolls up with
   the page; the ledger (`position: relative; z-index: 6; background: var(--bg); padding: 14vh
   5vw 10vh`, phones ≤ 640: `10vh 6vw 8vh`) follows directly below it. Black canvas over
   `#05070a` ledger: no visible seam. Probe: stage top −4 at y 20610, −394 at 21000, −767 at
   21373 (1024×768).
4. Scrolling back up reverses it: `cognexa` again below `C + 0.9vh`, the layer fades back in.

Our build: the ledger already follows the runways (M1); assert `ledgerStart == C + h(C)` (±1 px)
and that `.ledger` has no top margin.

Known original quirk (keep; it comes from the same GSAP calls as M10 §5.2): if the visitor goes
from the item-1 range to index 2 within 0.15 s, the delayed `show(1)` tween starts after
`hideAll` and overwrites it, leaving item 1 visible under the shade (observed with jump scrolls).

## 9. Reduced motion, no 3D, no JS

### 9.1 Reduced motion and 9.2 WebGL failure

`body.no-3d` (M10 §8): no stage, no Cognexa controller, no trail element (and the CSS hides it
anyway), runways collapsed, `.service-scroll` hidden.

### 9.3 Static layout (`body.no-3d` / `html:not(.js)`)

From the original's shared fallback list:

```
.cognexa                      position: relative; inset: auto; opacity: 1; pointer-events: auto;
                              overflow: visible; padding: 9vh 5vw; background: rgb(13,15,18)
.cognexa__content, .cognexa__main
                              position: static; inset: auto; transform: none; opacity: 1;
                              width: auto; max-width: 68ch
.cognexa__shade, .cognexa__frame   display: none
```

Measured (375 wide, fallback forced): `.cognexa` 0 / 6677 / 375 × 391.4, padding 73.08 /
18.75; main 337.5 wide; on phones the `::before` gradient remains behind the copy (harmless).

**Deliberate fix**: the original leaves `.cognexa__en` absolutely positioned at
`top: calc(100% + 30px)` of `.cognexa`, so it lands inside the ledger (z 6) and is hidden. Under
`body.no-3d` / `html:not(.js)` set `.cognexa__en { position: static; margin-top: 30px }` (still
`pre-wrap`, 22em wide; right alignment not needed in the flow).

The links are ordinary links in the flow; no `inert` on this path.

## 10. Build map (our code)

| File | Change |
| ---- | ------ |
| `index.html` | `.cognexa` markup (§3.1) after `.service-layer`, before `<main>`. |
| `src/styles/cognexa.css` (new), import in `main.ts` after `service.css` | §3.3, §3.4, §7.1, §9.3 (selectors `body.no-3d` and `html:not(.js)`, as `service.css` does). |
| `src/scroll/registry.ts` | `serviceItem(i)` span (or an item-2 top accessor). |
| `src/scroll/chrome.ts` | `readState`: `cognexa` from item 2 entering (§2.3). |
| `src/scroll/snap.ts` | Split at `C − vh` (§2.4). |
| `src/ui/cognexa.ts` (new) | `cognexaInProgress`, `cognexaProgress`; `CognexaLayer.update(cognexa, section)` (§3.2); `initCognexa(engine, stage)` on the GSAP ticker after the service copy. |
| `src/ui/binary-trail.ts` (new) | `BinaryTrail` (§7): element, resize, pointer listeners, `update(section, light, dt)`, `destroy()`. Created in the 3D path of `main.ts`; updated on the same ticker after the Cognexa layer. |
| `src/main.ts` | Feed `cognexaIn`, `cognexa` into `setScrollState`; `stage.setOnScreen(y < runways.ledgerStart)`; create the Cognexa layer and the trail (3D path only). |
| `src/gl/stage.ts` | Cognexa lerps (§4) replacing the placeholders; gates A–C (§6); `setOnScreen`; `renderCounts.main`; clear-once of the service target under gate B; `serviceDrawn = false` under B. |
| `src/gl/service/service.ts` | `coverUv`, the `IS_COGNEXA` peel (§5.1), `uCanvasAspect` (resize) and `uVideoAspect` uniforms. |
| `src/gl/works/media.ts` | No change (repaint already follows `serviceDrawn`). |
| `tests/cognexa.spec.ts` (new) | §11. |

## 11. Test checklist

1. Markup/text diff of `.cognexa` vs §3.1 (curly apostrophes, `aria-label`, `rel`, three-line
   `.cognexa__en` with newlines, h2 lead).
2. Runways: `C`, `h(C)`, ledger top vs §2.1 at 1024×768 and 375×812 (±1 px); ledger directly
   after the cognexa runway.
3. Progress maths: at the §2.2 positions (snap held off), `cognexaIn` and `cognexa` within ±0.005.
4. Sections (wheel scroll, both directions): `service` at `S + 2vh − 3 px`, `cognexa` at
   `S + 2vh + 3 px`; `footer` from `C + 0.9vh`; rail hidden from `S + 2vh`; `data-light` false
   throughout; header hides on scroll down from `S + 2vh`.
5. Layer: opacity = formula ±0.005 at y = `C − vh` + {0.18, 0.25, 0.39, 0.6, 0.9, 0.95, 0.99}·h(C);
   `data-visible`/`inert` flip at 0.01; frame box = `100% + 100 − 200s` (±1 px); 0 at `footer`.
6. Boxes and computed styles vs §3.5 (both sizes, fonts loaded).
7. Link focus: Tab reaches the logo link and `cognexa.co.za` only while visible; both open in a
   new tab.
8. Stage probes (`window.__px.stage.dive`): `cognexaIn` → 1 at `C − vh`; `cognexaView` ≤ 0.5 + ε
   while `cognexaIn` = 0; → 1 at `C − vh`; `cognexaFade` = 1 once `cognexa` ≥ 0.25 (settled).
9. Frames (visual reviewer, both sizes): `S + 2.5vh` (reel arriving from the right, half peeled,
   wave flattening); `S + 3.2vh` (reel nearly full screen); `C − vh` (flat, full-screen reel);
   `C − 0.6vh` (black, layer starting); snap stop (§3.5 description); `C + 0.85vh` (layer fading,
   frame growing out); `C + 1.3vh` (black canvas scrolling up, ledger below).
10. Service target pixels under gate B are all ≤ 1/255 (read back a 4×4 grid) and identical
    with gating on/off (`?no-gate` flag or a test hook).
11. Render counts: `main`/`mission` stop advancing once `serviceVisible` = 1; `service` stops
    under gate B; no frames at all at y ≥ ledger top; each resumes within one frame on the way back
    (no stale frame: compare screenshots at `S + 1.4vh` after a round trip from the ledger).
12. Media: service texture versions stop incrementing under gate B and C; resume after.
13. Trail: synthetic moves spawn glyphs behind the path (pixel bbox as §7.3); none for moves
    < 0.8 px; ≤ 620 glyphs; colours dark on `mission` … `vision`, light elsewhere; alpha → 0 and the
    canvas clear on `footer`; canvas backing size = `floor(viewport·min(2, DPR))`.
14. Snap (§2.4): released at `C − vh − 20 px` → settles at `S + 1.4vh`; at `C − vh + 20 px` →
    `C + 0.71vh`; at `C + 0.95vh` → no snap.
15. Reduced motion / WebGL unavailable: no trail element, `.cognexa` in flow with dark
    background, shade and frame hidden, `.cognexa__en` visible below the copy (our fix), no console
    errors. No JS: same, via `html:not(.js)`.
16. Performance: GPU frame time over the ledger ≈ 0 (loop stopped); 60 fps through the peel on
    desktop.

## 12. UNKNOWN / not measured

- **Live lerp values and the black-out timing** were not read from the original (its stage
  object is not exposed); §4–§6 come from the bundle. In a hidden browser pane rAF is throttled,
  so a frame taken 2.5 s after a jump still showed the reel mid-fade; settled frames were black.
- **Desktop frames of the peel** were not captured (only the phone mid-peel frame at y 19459 and
  settled Cognexa frames at both sizes).
- **Tablet (768–1024 px)** not captured; the only breakpoint in these rules is 768 px (plus the
  ledger's 640 px).
- **The trail's exact colours on screen** were confirmed from the bundle, not by pixel colour
  sampling (sampled glyph pixels were mid-fade, alpha < 150).
- **The reel image** (`cognexa-reel.jpg`, 1600×900) is a client asset; ours shows generated art.
