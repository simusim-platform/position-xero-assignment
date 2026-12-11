# M9 spec: revenue calculator ("FREE TOOL") on the calc runway

Read from the original's running page, its served HTML, its CSS rules (`document.styleSheets`),
its shipped bundle (`/assets/experience-Dig7yGHz.js`) and `/js/currency.js?v=20261122`
(browser pane, 11 Dec 2026) at 1024×768 and 375×812 (mobile emulation, Android UA).
Numbers and strings are the original's; the code that implements them is ours. Builds on M2
(runways, sections, snap, rail), M4 (stage) and M8 (light scene, `calcIn`, `MvLayer`). Nothing
there is redefined except where this spec says so.

## 1. What M9 is

| Piece                         | Kind                                                                 | Driven by                                     |
| ----------------------------- | -------------------------------------------------------------------- | --------------------------------------------- |
| `calc` runway (260vh)         | empty spacer (already in `runways.css` / `index.html`)                | `calcIn` progress, section `calc` (§2)        |
| `.calc` layer                 | fixed HTML: kicker, title, text, 3 range sliders, result, note, CTA  | `calcIn` in, `vision` out (§5)                |
| Calculator controller         | listens to `input` on the three ranges, writes outputs and `--fill`  | user input (§4)                               |
| Currency                      | **none inside the calculator**: always rand (§6)                     | –                                             |

Headline findings:

1. **The calculator always shows rand (`R`)**, for every visitor. The original's locale
   currency switch (`currency.js`) only rewrites text inside `[data-price]` elements and
   `wa.me` link texts; `.calc` has no `[data-price]` ancestor or descendant. Verified on a
   device whose detection gives `px-usd` (time zone Africa/Accra): the calculator reads
   `R2,500` / `R135,000`, and toggling `pxCurrency.set('zar' | 'usd')` changes nothing in it
   (§9 table, both columns identical). PLAN's "R/$ currency by locale" applies to the price
   spans elsewhere on the page, not to the calculator (§6 specifies that module so M9 can
   ship it for our `.price[data-usd]` spans).
2. **No count-up animation.** Every `input` event rewrites the texts synchronously.
3. **The note never changes.** Only the three slider outputs, the annual total, the monthly
   figure and the customers figure change.
4. **The 3D does nothing calc-specific.** `calcIn` is passed to the stage but never read in
   `_frame()` (§7).

## 2. Scroll: runway, progress, section, snap

### 2.1 Runway

Served: `<section class="runway runway--calc" data-top-section="calc"></section>` (ours: `div
.runway--calc[data-runway="calc"]`, already present). CSS `height: 260vh; min-height: 0`
(plain `vh`, not `lvh`). Measured:

| Viewport | calc top (`CA`) | height | vision top (`VT` = CA + 2.6vh) | doc height |
| -------- | --------------- | ------ | ------------------------------ | ---------- |
| 1024×768 | 11159.2         | 1997   | 13156.0                        | 28428      |
| 375×812  | 11792.8         | 2111   | 13904.0                        | 36569      |

### 2.2 Progress values (ScrollTrigger, raw, clamped 0…1, `y` = Lenis scroll)

| Name     | Trigger | start → end              | Formula                          | Used by                                   |
| -------- | ------- | ------------------------ | -------------------------------- | ----------------------------------------- |
| `calcIn` | calc    | "top bottom" → "top top" | `clamp((y − (CA − vh)) / vh)`    | calc fade-in (§5); mv--mission exit (M8)  |
| `vision` | vision  | "top bottom" → "top top" | `clamp((y − (VT − vh)) / vh)`    | calc fade-out (§5); M10 (mv--vision, tilt) |

`VT − vh = CA + 1.6vh`. Our `calcInProgress` already exists in `src/ui/mission.ts`; M9 adds
`visionProgress` (same shape, runway `vision`).

### 2.3 Section, theme, rail

- Section `calc` from `y > CA − vh` (calc top passes the viewport bottom) until `y > VT − vh`
  (section `vision`). Through all of it `data-light="true"` (M8 §10), rail item
  **CALCULATOR** is active (rail group `calc: ["calc"]`), rail ticks 6/7/8 light at
  `CA − 1vh`, `CA − 0.5vh`, `CA` (M2). The rail switches to METHOD at section `vision`.
- Stage `changeSection('calc')`: logo (glass X) row `mission` (same as mission/mission_in),
  `kvZoom` → 0, `wordmark2D` → 0. Nothing new.

### 2.4 Snap (M2, restated)

The `mv_snapper` stops at `CA` (calc top, `calcIn` = 1) and at `VT` (vision top). There is no
stop inside the calc runway; a released scroll between them glides to the nearer one
(duration 1). So the calculator's resting position is calc top, where `calcIn` = 1,
`vision` = 0 → fully opaque.

### 2.5 Scroll map

Desktop 1024×768 (`vh` 768):

| Event                                                                     | scrollY  |
| ------------------------------------------------------------------------- | -------- |
| section `calc`, rail CALCULATOR, tick 6; `calcIn` starts; mv--mission starts to blur out (M8) | 10391.2 |
| `.calc` `data-visible` → true, `inert` removed (`calcIn` > 0.02)          | 10406.6  |
| tick 7; mv--mission fully faded (`calcIn` 0.5)                             | 10775.2  |
| `.calc` target opacity reaches 1 (`calcIn` 0.625, `1.6·calcIn` = 1)        | 10871.2  |
| mv--mission `data-visible` false (`calcIn` 0.98)                           | 11143.8  |
| **snap stop** calc top; `calcIn` 1; tick 8                                 | 11159.2  |
| section `vision`, rail METHOD; `vision` starts; `.calc` starts to fade     | 12388.0  |
| `.calc` opacity 0.5 (`vision` 0.25)                                        | 12580.0  |
| `vision` 0.3 (stage starts rendering the service scene once lerped visionRot > 0.3, M10) | 12618.4 |
| `.calc` fully faded (`vision` 0.5); tick 9                                 | 12772.0  |
| `.calc` `data-visible` false + `inert` (`vision` 0.98)                     | 13140.6  |
| **snap stop** vision top                                                   | 13156.0  |

Phone 375×812 (`vh` 812):

| Event                                   | scrollY  |
| --------------------------------------- | -------- |
| section `calc`; `calcIn` 0              | 10980.8  |
| `.calc` visible (`calcIn` 0.02)         | 10997.0  |
| `calcIn` 0.5 (mv--mission gone)         | 11386.8  |
| `calcIn` 0.625 (`.calc` target 1)       | 11488.3  |
| `calcIn` 0.98                           | 11776.6  |
| snap calc top                           | 11792.8  |
| section `vision`; `vision` 0            | 13092.0  |
| `vision` 0.25 / 0.3 / 0.5               | 13295.0 / 13335.6 / 13498.0 |
| `.calc` hidden (`vision` 0.98)          | 13887.8  |
| snap vision top                         | 13904.0  |

General: `calcIn` c at `CA − vh + c·vh`; `vision` v at `CA + 1.6vh + v·vh`.

## 3. Markup and copy (served HTML; copy is content)

Placement: body-level sibling, directly **after `.mv--mission`** and before `.mv--vision`
(our `index.html`: after the `.mv--mission` block, before `<main>`). Preceded in the original
by an HTML comment; no wrapper. Text is reproduced exactly: note the curly `’` in "What’s",
"don’t", "that’s", the `×` (U+00D7) in the note, the `·` (U+00B7, with spaces) in the
sub-line, the `→` (U+2192) in the CTA, and `R20,000+`.

```html
<div class="calc" data-visible="false">
  <div class="calc__inner">
    <p class="calc__kicker">FREE TOOL</p>
    <h2 class="calc__title">How much revenue are missed leads costing you?</h2>
    <p class="calc__text">Set your own three numbers to see what a month of qualified leads would be worth to your business.</p>

    <div class="calc__fields">
      <div class="calc-field">
        <label class="calc-field__label" for="calc-worth">What’s a new customer worth to you?</label>
        <output class="calc-field__value" id="calc-worth-out" for="calc-worth">R2,500</output>
        <input class="calc-field__range" type="range" id="calc-worth"
               min="250" max="20000" step="250" value="2500"
               aria-describedby="calc-worth-out">
        <div class="calc-field__ends"><span>R250</span><span>R20,000+</span></div>
      </div>

      <div class="calc-field">
        <label class="calc-field__label" for="calc-leads">How many qualified leads a month?</label>
        <output class="calc-field__value" id="calc-leads-out" for="calc-leads">30</output>
        <input class="calc-field__range" type="range" id="calc-leads"
               min="5" max="100" step="1" value="30"
               aria-describedby="calc-leads-out">
        <div class="calc-field__ends"><span>5</span><span>100</span></div>
      </div>

      <div class="calc-field">
        <label class="calc-field__label" for="calc-close">What share of those do you close?</label>
        <output class="calc-field__value" id="calc-close-out" for="calc-close">15%</output>
        <input class="calc-field__range" type="range" id="calc-close"
               min="1" max="50" step="1" value="15"
               aria-describedby="calc-close-out">
        <div class="calc-field__ends"><span>1%</span><span>50%</span></div>
      </div>
    </div>

    <div class="calc__result">
      <p class="calc__total">
        <span class="calc__total-num" id="calc-annual">R135,000</span><span class="calc__total-unit">/year</span>
      </p>
      <p class="calc__result-label">in revenue at the numbers you entered</p>
      <p class="calc__result-sub">
        <b id="calc-monthly">R11,250</b>/mo · <b id="calc-customers">4.5</b> new customers/mo
      </p>
    </div>

    <p class="calc__note">This is arithmetic on the three numbers you set above (customer value × leads × close rate), not a projection of what we would deliver. If you don’t know your close rate yet, that’s the first thing worth measuring. See <a class="calc__note-link" href="/blog/conversion-tracking-for-lead-generation">how to count your enquiries</a> for realistic starting inputs.</p>

    <p class="calc__cta"><a class="calc__cta-link" href="/contact">Talk through your numbers →</a></p>
  </div>
</div>
```

Links: our build points them at the original's absolute URLs, like the rest of our copy
(`https://www.positionxero.com/blog/conversion-tracking-for-lead-generation`,
`https://www.positionxero.com/contact`), unless PLAN says otherwise for internal links.

### 3.1 Slider parameters

| Slider | id          | min | max    | step | default | output id         | output format        | end labels          |
| ------ | ----------- | --- | ------ | ---- | ------- | ----------------- | -------------------- | ------------------- |
| worth  | calc-worth  | 250 | 20000  | 250  | 2500    | calc-worth-out    | `R` + en-US grouping | `R250` / `R20,000+` |
| leads  | calc-leads  | 5   | 100    | 1    | 30      | calc-leads-out    | `String(v)`          | `5` / `100`         |
| close  | calc-close  | 1   | 50     | 1    | 15      | calc-close-out    | `` `${v}%` ``        | `1%` / `50%`        |

Values outside the range or off-step are clamped / snapped by the browser (setting leads to
3 gives 5; see §9 row 17). The `+` in `R20,000+` is copy only; the max is 20000.

### 3.2 ARIA and semantics (complete)

- Each `<label for>` names its range; each range has `aria-describedby="<id>-out"`; each
  `<output>` has `for="<range id>"`. That is all: **no `aria-valuetext`**, no live region,
  no `role`, no `aria-label`s. A screen reader announces the raw value (e.g. "2500"), then the
  description ("R2,500"). `<output>` has an implicit `status` role in some browsers (implicit
  `aria-live="polite"`), so output text changes may be announced; nothing else is.
- `.calc` gets `inert` while not visible (§5), so the sliders and links are out of the tab
  order and the accessibility tree until the layer is on screen.
- Our build reproduces this exactly. (An optional `aria-valuetext` on the worth slider would
  be an a11y improvement; if added, flag it as a deliberate deviation.)

## 4. Calculator controller (maths, rounding, formatting)

Created once at boot (`new dE()`), for `document.querySelector('.calc')`. If any of the three
inputs is missing it disables itself. Listens to **`input`** on each range (fires
continuously while dragging and once per key press); no `change` listener, no pointer or key
handlers of its own, no debounce, no animation. `render()` runs once in the constructor.

```
money(x)   = "R" + Math.round(x).toLocaleString("en-US")        // "R2,500", "R1,000,000"
customers(x) = x >= 10 ? String(Math.round(x))                   // "11", "50"
                       : String(Math.round(x * 10) / 10)         // "4.5", "0.1", "1" (not "1.0")

render():
    for each field: out.textContent = fmt(Number(input.value)); paint(input)
    worth = Number(worth.value); leads = Number(leads.value); close = Number(close.value)
    perMonth = leads * (close / 100)          // customers per month — keep this exact order
    monthly  = worth * perMonth
    #calc-annual.textContent    = money(monthly * 12)    // from the UNROUNDED monthly
    #calc-monthly.textContent   = money(monthly)
    #calc-customers.textContent = customers(perMonth)

paint(input):                                   // track fill
    p = (value − min) / (max − min)   (0 if max − min ≤ 0)
    input.style.setProperty("--fill", (p * 100).toFixed(2) + "%")    // e.g. "11.39%"
```

Rounding notes that the tests pin down:

- `Math.round` rounds .5 up (positive values only here): monthly 51347.5 → `R51,348`,
  13812.5 → `R13,813`, 742.5 → `R743`, 12.5 → `R13`.
- The annual figure is **not** 12 × the displayed monthly: 4750/47/23 gives monthly `R51,348`
  but annual `R616,170` (= round(51347.5 × 12)).
- Customers below 10 keep one decimal but drop a trailing `.0` (`1`, not `1.0`); 0.05 → `0.1`;
  0.07 → `0.1`; 9.9 → `9.9`; 10.5 → `11`. Never `0`: the minimum is 5 × 1 % = 0.05 → `0.1`.
- Use the same expression order (`leads * (close / 100)`, then `worth * perMonth`) so
  floating-point ties land identically (e.g. `7 * (1/100) * 10` = 0.7000000000000001).
- `toLocaleString("en-US")` on an integer gives comma grouping and no decimals; do not use the
  visitor's locale (a `de-DE` visitor still sees `R135,000`).

Initial state: the served HTML already contains the default texts; the constructor's
`render()` writes the same texts and adds inline `--fill` (`11.39%`, `26.32%`, `28.57%`).

## 5. Layer fade (per animation frame)

Called every frame from the main loop as `calc.update(calcIn, vision, dt)` with raw progress
values and `dt = min(0.05, rAF delta s)` (0.016 first frame), right after the mission layer
(`mission.update(missionIn, calcIn, dt)`) and before the vision layer
(`vision.update(vision, visionOut, dt)`). State `g = 0`.

```
update(c, v, dt):
    target  = clamp(c * 1.6, 0, 1)                // full at calcIn 0.625
    g      += (target − g) * min(1, 8·dt)         // time constant ≈ 0.125 s
    out     = max(0, 1 − 2·v)                     // gone at vision 0.5 (linear, unsmoothed)
    o       = min(g, out)
    visible = c > 0.02 && v < 0.98
    root.style.opacity = visible ? String(o) : "0"
    root.style.filter  = `blur(${(1 − o) * 8}px)`       // written even when not visible
    root.data-visible  = String(visible)
    root.inert         = !visible                        // toggleAttribute("inert", !visible)
```

- Unlike `MvLayer` (blur 10 px, no smoothing on the exit), the calc blurs to **8 px**, uses a
  ×1.6 entry ramp with its own 8·dt smoothing, and its exit is driven by `vision`, not by a
  calc-out progress.
- Values are written as raw `String(number)`; tiny values appear in exponent form
  (observed `blur(1.00647e-05px)`, `opacity: 0.999999`), which CSS accepts.
- Observed live (375×812, ~0.45 s after a jump, so `g` not fully settled): at `calcIn` ≈ 0.15
  opacity 0.17 / blur 6.6 px; `calcIn` ≈ 0.3 opacity 0.47; in section vision at `vision`
  0.25 opacity exactly 0.5 / blur 4 px. Consistent with the formulas.
- Crossfade with the mission copy: mv--mission goes 1 → 0 over `calcIn` 0 → 0.5 (blur to 10
  px) while the calc rises over `calcIn` 0 → 0.625. Calc and mv--vision cross over `vision`
  0 → 0.5 (vision copy enters with `vision`, M10).
- No CSS transitions on `.calc` (only `will-change: opacity, filter`).
- `pointer-events` comes from CSS: `auto` only while `data-visible="true"`.

## 6. Currency and locale (page-level; the calculator is not affected)

### 6.1 Detection (inline `<head>` script, runs before paint)

```
c = localStorage['px-currency']                      // 'usd' | 'zar' (user's saved choice)
if c is not 'usd'/'zar':
    if /bot|crawl|spider|slurp|mediapartners|inspectiontool|googleother|bingpreview/i.test(UA): c = 'zar'
    else:
        z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
        if /^(Etc\/|UTC$|GMT$|UCT$|Universal$|Zulu$)/.test(z): z = ''
        c = z ? (/^Africa\/(Johannesburg|Maseru|Mbabane|Windhoek)$/.test(z) ? 'zar' : 'usd')
              : (/-ZA$/i.test(navigator.language) ? 'zar' : 'usd')
<html>.classList.add('px-cur', 'px-' + c)
```

So: South-African / Lesotho / Eswatini / Namibian time zones → rand; any other real time zone →
dollars; a neutral or missing time zone falls back to `navigator.language` ending `-ZA`.

### 6.2 `currency.js` (what it changes)

- Keeps `html.px-usd` / `html.px-zar` in sync, adds `px-cur-on`; exposes
  `window.pxCurrency = { get, set(cur, persist), text(str, cur), wa(href, cur) }`; persists to
  `localStorage['px-currency']` only from the toggle UI (`[data-cur-toggle] [data-cur]`, not
  present on /experience), syncs across tabs via `storage` events.
- Rewrites text nodes inside **`[data-price]`** elements (and re-applies on mutation) and the
  `text=` parameter of `wa.me` links:
  - to USD: every `R<digits>` (not preceded by a letter/digit) → `$` + (rands / 10) with two
    decimals: `R499` → `$49.90`, `R1,000` → `$100.00`.
  - to ZAR: every `$X.YY` → `R` + (cents / 10) if that is whole: `$49.90` → `R499`,
    `$99.90` → `R999`; otherwise left as is.
- On /experience the only `[data-price]` elements are five spans in the ledger/outro
  (`$49.90` ×4, `$99.90`); the served text is USD and ZAR visitors see `R499` / `R999`.

### 6.3 What our build does

- Calculator: always `R`, en-US grouping (§4). No currency dependency.
- Our markup already carries `<span class="price" data-usd="49.90">$49.90</span>`. M9 adds a
  small `src/ui/currency.ts`: the detection of §6.1 (run inline in `index.html` `<head>` so
  the class is set before first paint) and, for every `.price[data-usd]`, text =
  `px-usd ? "$" + usd.toFixed(2) : "R" + (usd × 10)` with en-US grouping
  (`49.90` → `R499`, `99.90` → `R999`). No toggle UI, no `wa.me` rewriting (our WhatsApp texts
  contain no prices).

## 7. What the 3D does during calc (from `_frame()`)

`calcIn` is copied into the stage's scroll state but **no line of `_frame()` reads it**; the
section switch to `calc` maps to the same logo row as mission. So through the calc runway:

- `missionIn` = 1 → wipe = 1: the **light mission scene** (`#EAF2F5`, dark flat grid with
  `missionScroll` parallax, invisible X outline) is rendered every frame with the dive camera
  (zoom 1, y 0) and fills the screen behind the calculator. The grid keeps drifting with
  scroll (lines up ≈ 33 px, crosses down ≈ 16 px per viewport height at 1024×768).
- Main camera stays orthographic (`worksOutro` = 1), pointer follow off. The main scene and
  the glass X second pass are still rendered each frame (fully hidden by the mix).
- Glass X: row `mission` (upright, still).
- Pointer wake still bends the mix uv (`± wake·0.01`), so moving the pointer over the
  calculator ripples the light background slightly.
- From section `vision` (`CA + 1.6vh`) onward, while the calc fades out: `visionRot` =
  lerp(`vision`, 0.5) starts tilting the glass/depth-mask bases (M10); once `visionRot` >
  0.3 the service scene is rendered too (M10). Nothing to build for M9.
- The binary-trail canvas (M11) is active in section `calc` with its light palette.

Our stage already does all of this after M8; M9 changes nothing in `src/gl`.

## 8. CSS

`.calc` is light-only by design (dark ink on the light scene); there are **no
`body[data-light]` rules for it**. Colours used: ink `rgb(16,22,28)` (#10161C), grey
`rgb(70,82,92)` (#46525C), `--heat` #FF6A1F, thumb ring `rgb(234,242,245)` (#EAF2F5 = the
mission background).

### 8.1 Base rules (stylesheet order)

```
.calc               position: fixed; inset: 0; z-index: 8; display: flex; align-items: center;
                    justify-content: center; padding-bottom: clamp(32px, 5vh, 56px);
                    opacity: 0; pointer-events: none; will-change: opacity, filter
.calc[data-visible="true"]  pointer-events: auto
@media (min-width: 769px)   .calc { padding-top: 128px }
.calc__inner        width: min(560px, 88vw); text-align: center
.calc__kicker       font-family: var(--mono); font-size: 10px; letter-spacing: .28em;
                    color: var(--heat); margin-bottom: 16px
.calc__title        font-family: var(--display); font-weight: 700; font-size: clamp(24px, 2.8vw, 36px);
                    line-height: 1.1; letter-spacing: -.02em; color: #10161C; margin: 0 auto 14px;
                    max-width: 22ch
.calc__text         font-family: var(--text); font-size: 14px; line-height: 1.65; color: #46525C;
                    margin: 0 auto; max-width: 44ch
.calc__fields       margin-top: clamp(18px, 2.6vh, 30px)
.calc-field + .calc-field   margin-top: clamp(14px, 2.2vh, 24px)
.calc-field__label  display: block; font-family: var(--text); font-size: 13px; color: #46525C
.calc-field__value  display: block; margin: 5px 0 10px; font-family: var(--display); font-weight: 700;
                    font-size: clamp(20px, 2.2vw, 28px); letter-spacing: -.02em; color: #10161C;
                    font-variant-numeric: tabular-nums
.calc-field__range  appearance: none; display: block; width: 100%; height: 22px;
                    background: transparent; cursor: pointer; margin: 0; --fill: 0%
.calc-field__range::-webkit-slider-runnable-track
                    height: 2px; border-radius: 2px;
                    background: linear-gradient(to right, var(--heat) var(--fill), rgba(16,22,28,.16) var(--fill))
.calc-field__range::-webkit-slider-thumb
                    appearance: none; width: 15px; height: 15px; margin-top: -6.5px; border-radius: 50%;
                    background: var(--heat); border: 2px solid #EAF2F5;
                    box-shadow: 0 1px 5px rgba(16,22,28,.32); transition: transform .18s
.calc-field__range:hover::-webkit-slider-thumb,
.calc-field__range:active::-webkit-slider-thumb   transform: scale(1.18)
.calc-field__range:focus-visible                   outline: none
.calc-field__range:focus-visible::-webkit-slider-thumb
                    box-shadow: 0 0 0 4px rgba(255,106,31,.3), 0 1px 5px rgba(16,22,28,.32)
.calc-field__ends   display: flex; justify-content: space-between; margin-top: 2px;
                    font-family: var(--mono); font-size: 9px; letter-spacing: .14em; color: rgba(16,22,28,.42)
.calc__result       margin-top: clamp(18px, 2.8vh, 32px); padding-top: clamp(16px, 2.4vh, 26px);
                    border-top: 1px solid rgba(16,22,28,.14)
.calc__total        display: flex; align-items: baseline; justify-content: center; gap: 6px; color: #10161C
.calc__total-num    font-family: var(--display); font-weight: 700; font-size: clamp(38px, 5.4vw, 64px);
                    line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums
.calc__total-unit   font-family: var(--text); font-size: clamp(14px, 1.5vw, 19px); color: #46525C
.calc__result-label margin-top: 10px; font-family: var(--text); font-size: 13px; color: #46525C
.calc__result-sub   margin-top: 8px; font-family: var(--mono); font-size: 11px; letter-spacing: .1em;
                    color: rgba(16,22,28,.55); font-variant-numeric: tabular-nums
.calc__result-sub b color: var(--heat); font-weight: 400
.calc__note         margin: clamp(14px, 2vh, 20px) auto 0; font-family: var(--mono); font-size: 9px;
                    line-height: 1.85; letter-spacing: .1em; color: rgba(16,22,28,.48)
.calc__note-link    color: inherit; text-decoration: underline; text-underline-offset: 2px
.calc__cta          margin-top: clamp(10px, 1.4vh, 16px)
.calc__cta-link     display: inline-block; font-family: var(--mono); font-size: 11px; letter-spacing: .14em;
                    color: var(--heat); border-bottom: 1px solid; padding-bottom: 4px;
                    transition: color .3s, border-color .3s
.calc__cta-link:hover  color: #10161C
```

Global rules that also apply: `* { box-sizing: border-box; margin: 0; padding: 0 }`,
`:focus-visible { outline: 2px solid var(--signal); outline-offset: 3px }` (so the note link
and CTA get a **cyan** 2 px ring; the ranges cancel it and use the thumb halo instead),
`a { color: var(--fg); text-decoration: none }` (overridden by the calc link rules), and the
reduced-motion rule (all transitions 0.01 ms).

**There are no `::-moz-range-*` rules** in the original (see UNKNOWN). Our build should add
equivalent `::-moz-range-track` (2 px, same gradient), `::-moz-range-progress` not needed
(the gradient does it) and `::-moz-range-thumb` (11 px content + 2 px border = 15 px, same
shadow/halo), as a deliberate cross-browser addition; Chromium output must stay identical.

### 8.2 Media rules (in stylesheet order; later wins)

```
@media (min-width: 769px) and (max-height: 980px)
  .calc__kicker { margin-bottom: 10px }   .calc__title { font-size: 26px; margin-bottom: 10px }
  .calc__fields { margin-top: 14px }      .calc-field + .calc-field { margin-top: 12px }
  .calc-field__value { margin: 3px 0 6px; font-size: 22px }
  .calc__total-num { font-size: 48px }    .calc__result-label { margin-top: 6px }
@media (min-width: 769px) and (max-height: 760px)
  .calc { padding-bottom: 24px }          .calc__text { display: none }
@media (max-width: 768px)
  .calc__inner { width: 88vw }            .calc__note { font-size: 8px }
@media (max-height: 820px)
  .calc__kicker { margin-bottom: 10px }
  .calc__title { font-size: clamp(20px, 2.2vw, 26px); margin-bottom: 10px }
  .calc__text { font-size: 13px; line-height: 1.6 }
  .calc__fields { margin-top: 16px }      .calc-field + .calc-field { margin-top: 12px }
  .calc-field__label { font-size: 12px }
  .calc-field__value { font-size: clamp(18px, 1.8vw, 20px); margin: 4px 0 8px }
  .calc-field__range { height: 18px }
  .calc__result { margin-top: 16px; padding-top: 14px }
  .calc__total-num { font-size: clamp(32px, 3.6vw, 42px) }   .calc__total-unit { font-size: 14px }
  .calc__result-label { margin-top: 7px; font-size: 12px }
  .calc__result-sub { margin-top: 6px; font-size: 10px }
  .calc__note { margin-top: 12px; font-size: 8px; line-height: 1.8 }
  .calc__cta { margin-top: 10px }
@media (max-height: 700px)
  .calc__fields { margin-top: 12px }      .calc-field + .calc-field { margin-top: 8px }
  .calc-field__value { margin: 3px 0 6px }
  .calc__result { margin-top: 12px; padding-top: 10px }
  .calc__note { margin-top: 8px }         .calc__cta { margin-top: 10px }
(no-3D rules, §8.5)
@media (max-width: 768px)               /* first phone block */
  .calc { padding-top: 62px; padding-bottom: 18px }
  .calc__kicker { margin-bottom: 8px }    .calc__title { font-size: 19px; margin-bottom: 8px }
  .calc__text { font-size: 12px; line-height: 1.5 }
  .calc__fields { margin-top: 12px }      .calc-field + .calc-field { margin-top: 9px }
  .calc-field__label { font-size: 11.5px }
  .calc-field__value { font-size: 17px; margin: 2px 0 5px }
  .calc-field__ends { font-size: 10px; letter-spacing: .08em }
  .calc__result { margin-top: 11px; padding-top: 9px }
  .calc__total-num { font-size: 30px }    .calc__total-unit { font-size: 13px }
  .calc__result-label { margin-top: 5px; font-size: 11.5px }
  .calc__result-sub { margin-top: 4px; font-size: 10px }
  .calc__note { margin-top: 9px; font-size: 10px; line-height: 1.55; letter-spacing: .02em }
  .calc__cta { margin-top: 9px }          .calc__cta-link { font-size: 11px }
@media (max-width: 768px)               /* second phone block (overrides the first) */
  .calc__kicker { font-size: 13px; letter-spacing: .2em }
  .calc__text { font-size: 13px; line-height: 1.5 }
  .calc-field { display: grid; grid-template-columns: 1fr auto 1fr; align-items: baseline }
  .calc-field__label { grid-column: 1 / -1; font-size: 14px }
  .calc-field__value { grid-area: 2 / 2 }
  .calc-field__ends { display: contents }
  .calc-field__ends span { grid-row: 2; font-size: 13px; letter-spacing: .04em; color: rgba(16,22,28,.55) }
  .calc-field__ends span:first-child { grid-column: 1; justify-self: start }
  .calc-field__ends span:last-child  { grid-column: 3; justify-self: end }
  .calc-field__range { grid-area: 3 / 1 / auto / -1 }
  .calc__result-label { font-size: 14px }
  .calc__result-sub { font-size: 13px; letter-spacing: .04em }
  .calc__note { font-family: var(--text); font-size: 13px; line-height: 1.45; letter-spacing: 0 }
  .calc__cta { margin-top: 0 }
  .calc__cta-link { font-size: 14px; letter-spacing: .08em }
  .calc-field__range { position: relative; z-index: 1; height: 44px; margin: -11px 0 }   /* 44 px touch target */
  .calc__cta-link { position: relative; padding: 12px 0 4px }
  .calc__cta-link::after { content: ""; position: absolute; inset: 0 0 -10px }          /* bigger tap area */
@media (max-width: 768px) and (max-height: 820px)
  .calc-field__range { margin: -13px 0 }
```

Our CSS may collapse these into fewer blocks as long as the **computed values at each size
match §8.3/§8.4** (and the cascade for other sizes is preserved: 1024×768 matches both the
`max-height: 980` and `max-height: 820` blocks, and 820 wins where both set a value; 375×812
matches `max-height: 820` and both phone blocks, phone wins).

### 8.3 Computed values

| Element              | 1024×768                                       | 375×812                                       |
| -------------------- | ---------------------------------------------- | --------------------------------------------- |
| `.calc` padding      | 128 / 0 / 38.4 (5vh) / 0                       | 62 / 0 / 18 / 0                               |
| kicker               | Plex Mono 10 px, ls 2.8 px, mb 10              | Plex Mono 13 px, ls 2.6 px, mb 8              |
| title                | Archivo 700 22.528 px (2.2vw), lh 24.78, ls −0.45, mb 10 | Archivo 700 19 px, lh 20.9, ls −0.38, mb 8 |
| text                 | Inter 13 px / 20.8 (shown)                     | Inter 13 px / 19.5                            |
| fields margin-top    | 16                                             | 12                                            |
| field gap            | 12                                             | 9                                             |
| label                | Inter 12 px #46525C                            | Inter 14 px                                   |
| value                | Archivo 700 18.432 px (1.8vw), ls −0.369, m 4/0/8 | Archivo 700 17 px, m 2/0/5                 |
| range                | height 18                                      | height 44, margin −13 0                       |
| ends                 | Plex Mono 9 px, ls 1.26 px, rgba(16,22,28,.42) | Plex Mono 13 px, ls 0.52, rgba(16,22,28,.55)  |
| result               | mt 16, pt 14                                   | mt 11, pt 9                                   |
| total-num            | 36.864 px (3.6vw), lh 1, ls −1.106             | 30 px, ls −0.9                                |
| total-unit           | Inter 14 px                                    | Inter 13 px                                   |
| result-label         | Inter 12 px, mt 7                              | Inter 14 px, mt 5                             |
| result-sub           | Plex Mono 10 px, ls 1 px, mt 6                 | Plex Mono 13 px, ls 0.52, mt 4                |
| note                 | Plex Mono 8 px / 14.4, ls 0.8, mt 12           | **Inter** 13 px / 18.85, ls 0, mt 9           |
| cta                  | mt 10; link Plex Mono 11 px, ls 1.54, pb 4     | mt 0; link Plex Mono 14 px, ls 1.12, p 12/0/4 |

### 8.4 Measured boxes (x / y / w / h, fonts loaded, settled at calc top)

1024×768 (layout width 1009, 15 px scrollbar):

| Element            | box                                   |
| ------------------ | ------------------------------------- |
| `.calc`            | 0 / 0 / 1009 / 768                    |
| `.calc__inner`     | 224.5 / 130 / 560 / 597.5             |
| kicker             | 224.5 / 130 / 560 / 13                |
| title (2 lines)    | 357.1 / 153 / 294.9 / 49.6            |
| text (2 lines)     | 319.9 / 212.6 / 369.2 / 41.6          |
| fields             | 224.5 / 270.2 / 560 / 260             |
| field 1 / 2 / 3    | y 270.2 / 360.8 / 451.5, h 78.7 each  |
| label (field 1)    | 224.5 / 270.2 / 560 / 14.7            |
| value (field 1)    | 224.5 / 288.8 / 560 / 20.3            |
| range (field 1)    | 224.5 / 317.2 / 560 / 18              |
| ends (field 1)     | 224.5 / 337.2 / 560 / 11.7            |
| result             | 224.5 / 546.2 / 560 / 92.5            |
| total              | 224.5 / 561.2 / 560 / 36.9            |
| total-num          | 403.3 / 561.2 / 161.6 / 36.9          |
| total-unit         | 571 / 578.2 / 34.7 / 17               |
| result-label       | 224.5 / 605 / 560 / 14.7              |
| result-sub         | 224.5 / 625.7 / 560 / 13              |
| note (3 lines)     | 224.5 / 650.7 / 560 / 43.2            |
| cta                | 224.5 / 703.9 / 560 / 23.7            |
| cta-link           | 394.9 / 708.2 / 219.2 / 19.3          |

375×812:

| Element            | box                                   |
| ------------------ | ------------------------------------- |
| `.calc`            | 0 / 0 / 375 / 812                     |
| `.calc__inner`     | 22.5 / 139.4 / 330 / 577.2            |
| kicker             | 22.5 / 139.4 / 330 / 17               |
| title (2 lines)    | 63.1 / 164.4 / 248.7 / 41.8           |
| text (2 lines)     | 22.5 / 214.2 / 330 / 39               |
| fields             | 22.5 / 265.2 / 330 / 200              |
| field 1 / 2 / 3    | y 265.2 / 334.8 / 404.5, h 60.7 each  |
| label (field 1)    | 22.5 / 265.2 / 330 / 17               |
| value R2,500       | 159.4 / 284.2 / 56.3 / 18.7           |
| ends R250 / R20,000+ | 22.5 / 285.8 / 33.3 / 17 · 285.9 / 285.8 / 66.6 / 17 |
| range (field 1)    | 22.5 / 294.8 / 330 / 44 (overlaps the value row by 13 px above and below) |
| result             | 22.5 / 476.2 / 330 / 83               |
| total-num          | 102.6 / 486.2 / 131.6 / 30            |
| total-unit         | 240.2 / 498.5 / 32.2 / 15.7           |
| result-label       | 22.5 / 521.2 / 330 / 17               |
| result-sub         | 22.5 / 542.2 / 330 / 17               |
| note (6 lines)     | 22.5 / 568.2 / 330 / 113.1            |
| cta-link           | 59.3 / 681.3 / 256.3 / 35.3           |

### 8.5 No-3D (`body.no-3d` or no `js-enabled`)

Shared fallback list: `.calc` → `position: relative; inset: auto; opacity: 1;
pointer-events: auto; overflow: visible; padding: 9vh 5vw`; `.calc__inner` → `position:
static; transform: none; opacity: 1; width: auto; max-width: 68ch`; plus
`.calc__inner { background: #EAF2F5; padding: clamp(26px, 4vw, 44px); border-radius: 3px }`
(a light card on the dark fallback page, so the dark ink stays readable). The controller (§4)
still runs (it is created regardless of the stage); the fade controller (§5) does not, so no
inline opacity/inert.

Note the original creates the calculator controller only inside the stage boot path
(`new dE` after the WebGL init succeeds); on WebGL failure it falls back before that, so in the
original's no-3D page the sliders move but **the outputs never update**. Recommended deliberate
fix: run the calculator controller in both modes (flag it in the PR).

## 9. Twenty sampled combinations (read from the original's own DOM)

Each row: the three range values were set on the real inputs (`el.value = v`, then an
`input` event), and the displayed strings were read back. The run was done twice, with
`html.px-zar` and with `html.px-usd` (via `pxCurrency.set`): **both runs gave identical
strings**, so one "displayed" set serves both locales. The last column is what
`pxCurrency.text(…, 'usd')` would produce for annual / monthly; it is **not shown anywhere**
(reference only, in case a reviewer expects dollars).

| #  | set worth, leads, close | worth-out | leads-out | close-out | annual        | monthly     | customers | `--fill` (worth leads close) | not shown: USD text |
| -- | ----------------------- | --------- | --------- | --------- | ------------- | ----------- | --------- | ---------------------------- | ------------------- |
| 1  | 2500, 30, 15 (default)  | R2,500    | 30        | 15%       | R135,000      | R11,250     | 4.5       | 11.39% 26.32% 28.57%         | $13,500.00 / $1,125.00 |
| 2  | 250, 5, 1 (all min)     | R250      | 5         | 1%        | R150          | R13         | 0.1       | 0.00% 0.00% 0.00%            | $15.00 / $1.30 |
| 3  | 20000, 100, 50 (all max)| R20,000   | 100       | 50%       | R12,000,000   | R1,000,000  | 50        | 100.00% 100.00% 100.00%      | $1,200,000.00 / $100,000.00 |
| 4  | 250, 7, 1               | R250      | 7         | 1%        | R210          | R18         | 0.1       | 0.00% 2.11% 0.00%            | $21.00 / $1.80 |
| 5  | 250, 5, 2               | R250      | 5         | 2%        | R300          | R25         | 0.1       | 0.00% 0.00% 2.04%            | $30.00 / $2.50 |
| 6  | 500, 13, 7              | R500      | 13        | 7%        | R5,460        | R455        | 0.9       | 1.27% 8.42% 12.24%           | $546.00 / $45.50 |
| 7  | 750, 33, 3              | R750      | 33        | 3%        | R8,910        | R743        | 1         | 2.53% 29.47% 4.08%           | $891.00 / $74.30 |
| 8  | 1000, 10, 10            | R1,000    | 10        | 10%       | R12,000       | R1,000      | 1         | 3.80% 5.26% 18.37%           | $1,200.00 / $100.00 |
| 9  | 1250, 21, 50            | R1,250    | 21        | 50%       | R157,500      | R13,125     | 11        | 5.06% 16.84% 100.00%         | $15,750.00 / $1,312.50 |
| 10 | 3000, 99, 10            | R3,000    | 99        | 10%       | R356,400      | R29,700     | 9.9       | 13.92% 98.95% 18.37%         | $35,640.00 / $2,970.00 |
| 11 | 4750, 47, 23            | R4,750    | 47        | 23%       | R616,170      | R51,348     | 11        | 22.78% 44.21% 44.90%         | $61,617.00 / $5,134.80 |
| 12 | 5000, 50, 25            | R5,000    | 50        | 25%       | R750,000      | R62,500     | 13        | 24.05% 47.37% 48.98%         | $75,000.00 / $6,250.00 |
| 13 | 7500, 64, 33            | R7,500    | 64        | 33%       | R1,900,800    | R158,400    | 21        | 36.71% 62.11% 65.31%         | $190,080.00 / $15,840.00 |
| 14 | 9750, 8, 17             | R9,750    | 8         | 17%       | R159,120      | R13,260     | 1.4       | 48.10% 3.16% 32.65%          | $15,912.00 / $1,326.00 |
| 15 | 12500, 100, 1           | R12,500   | 100       | 1%        | R150,000      | R12,500     | 1         | 62.03% 100.00% 0.00%         | $15,000.00 / $1,250.00 |
| 16 | 15000, 77, 49           | R15,000   | 77        | 49%       | R6,791,400    | R565,950    | 38        | 74.68% 75.79% 97.96%         | $679,140.00 / $56,595.00 |
| 17 | 17250, **3 → 5**, 50    | R17,250   | 5         | 50%       | R517,500      | R43,125     | 2.5       | 86.08% 0.00% 100.00%         | $51,750.00 / $4,312.50 |
| 18 | 20000, 5, 1             | R20,000   | 5         | 1%        | R12,000       | R1,000      | 0.1       | 100.00% 0.00% 0.00%          | $1,200.00 / $100.00 |
| 19 | 6250, 17, 13            | R6,250    | 17        | 13%       | R165,750      | R13,813     | 2.2       | 30.38% 12.63% 24.49%         | $16,575.00 / $1,381.30 |
| 20 | 19750, 91, 37           | R19,750   | 91        | 37%       | R7,979,790    | R664,983    | 34        | 98.73% 90.53% 73.47%         | $797,979.00 / $66,498.30 |

Row 17: leads was set to 3; the range clamps to its min 5 before the event, and every output
uses the clamped value. Rows 2, 6, 7, 11, 19 pin the half-up rounding; row 11 pins "annual
from unrounded monthly"; rows 7/8/15 pin `1` (no `.0`); rows 9/11 pin `≥ 10` integer rounding.

For tests (Playwright): set `input.value` and `dispatchEvent(new Event('input', {bubbles:
true}))`, then assert `#calc-worth-out`, `#calc-leads-out`, `#calc-close-out`, `#calc-annual`,
`#calc-monthly`, `#calc-customers` text and each input's inline `--fill`. Also unit-test the
pure functions (`money`, `customers`, `compute`) against the same table.

## 10. Keyboard and pointer operation (native range behaviour, Chromium, verified)

Tested on the original at 1024×768 with real key presses on the focused leads slider:

| Key                 | Effect (leads, start 30)                               |
| ------------------- | ------------------------------------------------------ |
| ArrowRight / ArrowUp | +1 step (30 → 31 → 32)                                 |
| ArrowLeft / ArrowDown | −1 step                                               |
| PageUp              | + (max − min)/10, snapped to step: 31 → 41 (+9.5 → 40.5 → 41) |
| PageDown            | − (max − min)/10, snapped: 41 → 32 (31.5 → 32)          |
| Home / End          | min (5) / max (100)                                    |

- Every key press fires `input` then `change`; outputs update on each. The page does **not**
  scroll on these keys while a range has focus (Lenis does not intercept; scrollY stayed at
  calc top).
- For worth (step 250, span 19750) PageUp/PageDown move ±1975 snapped to the 250 grid.
- Focus: `:focus-visible` on a range shows the thumb halo (`0 0 0 4px rgba(255,106,31,.3)`)
  instead of an outline; clicking the thumb gave focus without changing the value, and the
  following key presses made `:focus-visible` match.
- Tab order inside the layer: worth → leads → close → note link → CTA. Only while
  `data-visible="true"` (otherwise `inert`). The thumb grows ×1.18 on hover/active (0.18 s).
- Pointer: clicking the track jumps to that value; dragging fires `input` continuously.
  Phones get a 44 px tall hit area (`margin: −13px 0`, `z-index: 1` so it sits over the value
  row) and the CTA a +10 px tap extension below.

Our build uses native `<input type="range">` with no key handlers, which reproduces this
exactly in Chromium. Do not add Lenis `prevent` hacks unless a test shows the page scrolling.

## 11. What differs on phone (375×812)

- Runway 2111 px; `calcIn`/`vision` scroll map per §2.5.
- Layout: `.calc` padding 62 / 18; inner 88vw = 330 px; title 19 px; each field becomes a
  3-column grid: label on row 1 (14 px), row 2 = min label left · value centred · max label
  right (13 px mono, .55 alpha), row 3 = full-width range with a 44 px hit area; result total
  30 px; sub-line 13 px; **note switches to Inter 13 px** (6 lines); CTA 14 px with a bigger
  tap area. The whole block fits in 812 px (inner 139 → 717).
- No rail (hidden ≤ 768 px), so nothing overlaps the CTA (on desktop 1024×768 the rail's
  CALCULATOR/METHOD labels at bottom-left overlap the CTA line, §12).
- Same fade controller and maths; touch drags on a range change its value.

## 12. Visual reference (observed frames)

- **1024×768 at calc top**: light background (white centre, cool blue-grey corners, grey `+`
  crosses), header logo dark, nav grey, orange WhatsApp button. Centred column 560 px wide:
  orange spaced "FREE TOOL", two-line bold title, two-line grey text, three sliders (thin grey
  track, orange fill left of a 15 px orange thumb with a pale ring and soft shadow), each with
  a centred bold value above and tiny mono end labels below; a hairline rule; big
  "R135,000" with grey "/year"; grey label; orange `R11,250`/`4.5` in a mono sub-line; a
  3-line tiny mono note; orange underlined CTA "Talk through your numbers →". The rail at the
  bottom-left (CALCULATOR orange line active) **overlaps the CTA row** (rail z-index 100 over
  `.calc` z-index 8): faithful, keep it.
- **375×812 at calc top**: as above in 330 px with the phone grid fields; see §11.

## 13. Build map (our code)

- `index.html`: add the `.calc` block of §3 after `.mv--mission`, before `<main>` (body-level
  fixed layer, like `.mv--mission`). Add the §6.1 detection as an inline `<head>` script (it
  only adds classes to `<html>`; no analytics).
- New `src/ui/calc.ts`:
  - Pure, exported for unit tests: `formatRand(x)`, `formatCustomers(x)`,
    `computeCalc(worth, leads, close) → { perMonth, monthly, annual }` (§4 expression order),
    `rangeFill(input) → "NN.NN%"`.
  - `class CalcController` (§4): binds `input` listeners, `render()` once at construction.
    Created in `main.ts` in **both** the 3D and no-3D paths (deliberate fix, §8.5).
  - `class CalcLayer` (§5): `update(calcIn, vision, dt)`; own `g` state; writes opacity,
    filter, `data-visible`, `inert`.
  - `initCalc(engine)`: like `initMission`, one gsap ticker callback computing `calcIn`
    (existing `calcInProgress`) and `vision` (new `visionProgress` helper, runway `vision`),
    with the same dt rule. Only when the stage runs. (Alternatively fold the mission and calc
    updates into one ticker callback so the order mission → calc matches the original.)
- `src/ui/mission.ts`: no behaviour change; optionally move `calcInProgress` and a new
  `visionProgress` into a shared progress helper module.
- New `src/ui/currency.ts` (§6.3): applies `px-usd`/`px-zar` to `.price[data-usd]` spans.
  Not used by the calculator.
- New `src/styles/calc.css`: §8.1–8.2 (+ `::-moz-range-*` additions, + no-3D rules of §8.5),
  imported in `main.ts` after `mission.css`. Use tokens (`--heat`, `--mono`, `--display`,
  `--text`); add `--calc-ink: #10161c`, `--calc-grey: #46525c`, `--light-bg: #eaf2f5` (or
  local custom properties) rather than repeating literals.
- `src/main.ts`: import `calc.css`; create `CalcController` always; `initCalc(engine)` with
  the other scroll-faded layers.
- `src/gl/*`: **no change** (§7). `stage.setScrollState` already receives `calcIn`.
- `src/scroll/*`: no change (section, rail, snap stops at calc top and vision top exist).
- Tests: new `tests/calc.spec.ts` (§14) and unit tests for the pure functions if the repo has
  a unit runner (otherwise evaluate them in the page via Playwright).

## 14. Verification checklist

1. Markup/text diff of `.calc` vs §3 (curly `’`, `×`, `·`, `→`, `R20,000+`, link targets,
   ids, `for`, `aria-describedby`, min/max/step/value).
2. The 20 rows of §9: every output string and every `--fill` equal, with `html.px-zar` and
   with `html.px-usd` (no `$` anywhere in `.calc` in either).
3. Initial load: outputs `R2,500`, `30`, `15%`, `R135,000`, `R11,250`, `4.5`; inline `--fill`
   11.39% / 26.32% / 28.57%.
4. Keyboard (§10): Tab reaches the three sliders, note link, CTA in order when the layer is
   visible; arrows ±1 step; PageUp on leads 31 → 41, PageDown 41 → 32; Home/End min/max;
   outputs update on each press; page scrollY unchanged; thumb halo visible on focus.
5. When not visible (`calcIn` ≤ 0.02 or `vision` ≥ 0.98): `inert` present, Tab skips the
   calculator, `pointer-events: none`.
6. Fade probe (settle ≥ 1 s at each point, snap disabled or positions held):
   `calcIn` 0.25 → opacity 0.4, blur 4.8 px; `calcIn` ≥ 0.625 → 1 / 0 px; `vision` 0.25 →
   0.5 / 4 px; `vision` 0.5 → 0 / 8 px; `data-visible` flips at `calcIn` 0.02 and
   `vision` 0.98 (scrollY per §2.5, ±1 px).
7. Section/rail: `data-section="calc"` from CA − vh; rail CALCULATOR active through calc;
   METHOD from CA + 1.6vh; `data-light="true"` throughout.
8. Snap: released near them, the page settles on calc top (11159.2 / 11792.8) and vision top
   (13156.0 / 13904.0).
9. Boxes ±1 px vs §8.4 at 1024×768 and 375×812 (fonts loaded, at calc top).
10. Computed styles vs §8.3 (font sizes, letter-spacing, colours) at both sizes; thumb
    15 px, track 2 px, fill gradient split at `--fill`.
11. Frame at calc top looks like §12 at both sizes (light scene behind, rail overlap on
    desktop).
12. 3D: no stage change between mission and calc (camera ortho, wipe 1, grid parallax keeps
    moving); no console errors.
13. No-3D: calculator in the flow as a light card, sliders work and outputs update (our fix).
14. Currency module: with timezone `Africa/Johannesburg` the `.price` spans read `R499` /
    `R999`; with `Europe/London` `$49.90` / `$99.90`; `localStorage['px-currency']` overrides;
    the calculator is unchanged in both.
15. Reduced motion: transitions (thumb scale, CTA colour) effectively instant.
16. Firefox/WebKit: sliders styled (our `-moz` rules) and operable by keyboard.

## 15. UNKNOWN

- **"R/$ by locale" for the calculator**: the original never converts the calculator (it has
  no `[data-price]`). We reproduce rand-only. If the product owner wants a dollar calculator,
  that is a new feature with no reference (scale, ranges, end labels would all need decisions).
- **Firefox styling**: the original has no `::-moz-range-*` rules, so in Firefox its sliders
  get the `appearance: none` fallback rendering (not captured: the pane is Chromium only). Our
  `-moz` rules are an addition; the exact Firefox look of the original is unknown.
- **WebKit/Safari** PageUp/PageDown step sizes and range focus behaviour were not checked
  (Chromium only).
- **Screen reader output** (whether `<output>` changes are announced, what is read for the
  worth slider) was not tested with a real screen reader.
- **Live fade timing** is from code; the live probe was taken ~0.45 s after jumps (snap kept
  moving the page), so only agreement in shape was confirmed.
- **Touch dragging** on a real phone (vertical page scroll vs horizontal slider drag with
  Lenis) was not tested; mobile emulation sends mouse events.
- **No-3D outputs** in the original: inferred from the boot code (the controller is created
  after the WebGL init), not observed on a no-WebGL device.
- **Tablet / short-landscape** layouts (the `max-height: 760px` rule hides `.calc__text`;
  `max-height: 700px` tightens spacing) were not captured (M13).
- **Internal links**: whether the note link and CTA should point at the live
  positionxero.com pages or be kept relative is a project decision (PLAN does not say).
