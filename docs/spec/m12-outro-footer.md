# M12 spec: ledger fidelity, the sticky outro (XERO construction, glow, offer) and the footer

Read from the original's running page, its served HTML, its CSS rules (`document.styleSheets`)
and its shipped bundles (`/assets/experience-Dig7yGHz.js`, `/assets/ui-Bhzuwrbn.js`,
`/js/currency.js`), browser pane, 11 Dec 2026, at 1024×768 (layout width 1009, DPR 3) and
375×812 (mobile emulation, Android UA, DPR 2). Our build was probed with Playwright (Chromium
headless, `?no-scenes`, 1024×768 without a scrollbar and 375×812 DPR 2). Numbers and strings are
the original's; the code that implements them is ours. Builds on M1 (ledger/outro/footer
markup, tokens), M2 (sections, header compact on `footer`), M9 (currency) and M11 (hand-off,
gate C). Nothing there is redefined except where this spec says so.

## 1. What M12 is

| Piece | Kind | Driven by |
| ----- | ---- | --------- |
| `.ledger` (8 sections) | normal-flow HTML (exists since M1) | nothing: **no reveal or scroll-in animation**, only CSS hover transitions (§3) |
| `.outro` (130vh, sticky 100vh screen) | normal flow, `position: sticky` screen | CSS (§4) |
| **XERO construction** (`#outro-canvas`, class `outro__lottie`) | 2D canvas, drawn every frame | one-shot **time** animation, started by a scroll trigger (§5) |
| `#outro-mark` (the X) | inline SVG | slides left with a GSAP tween at the same trigger (§5.3) |
| Glow (`#outro-glow`) | 2D canvas | time (blob drift) × a lerped visibility that follows the trigger (§6) |
| Offer, phones, reply note | static HTML over the canvases | nothing (§4) |
| `.footer` | absolutely positioned over the outro's bottom on desktop, in flow on phones | CSS (§7) |
| Footer year | inline script | load (§7.4) |

Headline findings:

1. **There is no Lottie.** Nothing in the page, its bundles or its network requests loads
   lottie-web or a Lottie JSON. The class name `outro__lottie` is a leftover. The "X animation"
   is a hand-written **2D-canvas construction** of the letters **E R O** next to the static SVG
   **X**, so the screen ends on the word **XERO**: vertical grid lines grow, horizontal guides
   and a dashed circle are drawn, each letter is outlined and then filled, and the guides fade.
   It runs on **time** (3.97 s, after a 1 s slide of the X and a 0.1 s pause), started once by
   a scroll trigger. Recommendation: draw it ourselves on canvas 2D and **drop the `lottie-web`
   dependency** (§5.6).
2. **The outro, the glow and the construction only exist on the 3D path.** The original builds
   the controller inside its WebGL boot. With reduced motion, without WebGL or without JS, the
   canvases stay blank and the X sits in its CSS position (right side on desktop, bottom on
   phones) with no "ERO" (§8).
3. **There is no currency toggle on /experience.** `currency.js` supports `[data-cur-toggle]`
   buttons, but this page has none. Prices are served as rand (`<span data-price>R499</span>`)
   and rewritten to dollars by locale; ours (`.price[data-usd]`, M9) already gives the same
   texts (§4.1).
4. **The footer overlaps the outro on desktop.** `body[data-page="top"] .footer` is
   `position: absolute; bottom: 0` on the body, so it covers the last 413.7 px of the
   130vh outro. At 1024×768, at the end of the page, the footer's link columns sit over the
   lower half of the offer (the phone line and reply note) and the lower half of the XERO word.
   This is how the original looks. Keep it.
5. **Our X is invisible today**: `#outro-mark { fill: #000 }` on a `#05070a` background, at the
   wrong size and position. The original's polygon has `fill="#F2F5F7"`, class `outro__mark`,
   and is sized by script (§4, §5.3).
6. **Ledger copy is identical** to ours. The differences are markup (post-card class,
   `srcset`/`sizes`/`decoding`), a few CSS rules (tag pinned to the card bottom, 640 px
   breakpoint, link underline, figcaption phone size) and nothing animated (§3).

## 2. Page geometry and scroll positions

Measured (document scrollY; `L` = ledger top, `O` = outro top, `vh` = innerHeight):

| Viewport | `L` | ledger h | `O` | outro h | footer top / h | doc h | max scrollY |
| -------- | --- | -------- | --- | ------- | -------------- | ----- | ----------- |
| 1024×768 (original) | 21373.6 | 6056.0 | 27429.6 | 998.4 | 28014.3 / 413.7 | 28428 | 27660 |
| 1024×768 (ours, no scrollbar) | 21373.5 | 6044.8 | 27418.2 | 998.4 | 28003.6 / 413.0 | 28417 | 27649 |
| 375×812 (original) | 22592.3 | 12328.4 | 34921.9 | 812 | 35733.9 / 835.6 | 36569 | 35757 |
| 375×812 (ours) | 22592.3 | 12325.0 | 34917.3 | 812 | 35729.3 / 830.6 | 36560 | 35748 |

Desktop ledger sections (y / h): 21481.1 / 1168.9, 22742.1 / 449.9, 23284.2 / 875.0,
24251.3 / 487.5, 24831.0 / 486.6, 25409.7 / 289.2, 25791.0 / 757.5, 26640.7 / 712.1
(content column 51.2 → 957.8, 906.6 wide). Ours at 1024 without a scrollbar is 921.6 wide, so
the 11 px total difference is not attributable from this probe; re-measure with a 15 px
scrollbar (§11 item 2). Phone sections (x 22.5, 330 wide): 22673.5 / 2447.0, 25193.6 / 1019.7,
26286.3 / 1975.5, 28335.0 / 920.5, 29328.5 / 1119.2, 30520.8 / 705.1, 31299.0 / 1810.2,
33182.2 / 1673.6. Ours matches every phone section except the founders (2443.6): the 3.4 px
is the figcaption, 12 px instead of 13 px on phones (§3.2).

Key outro positions:

| Event | Formula | 1024×768 | 375×812 |
| ----- | ------- | -------- | ------- |
| controller starts drawing (rect top ≤ 1.5vh) | `O − 1.5vh` | 26277.6 | 33703.9 |
| trigger active ("top bottom") | `O − vh` | 26661.6 | 34109.9 |
| **play** (progress 1, "300px bottom") | `O − vh + 300` | 26961.6 | 34409.9 |
| screen sticks (desktop only) | `O` | 27429.6 | n/a (outro = screen) |
| end of page | doc h − vh | 27660 | 35757 |
| **reverse** (leave back) | `y < O − vh` after having been ≥ it | 26661.6 | 34109.9 |

On desktop the sticky screen is pinned only for the last 230.4 px (`0.3vh`). At the end of the
page the footer's top is at viewport y 354.3. On phones `.outro { height: auto }` makes the outro
exactly as tall as its 100vh screen, so nothing sticks. The footer follows in flow and at the
end of the page the outro is entirely above the viewport (its bottom is at −23.4).

Section and chrome: the whole range from `L − vh` (M11's `C + 0.9vh`) to the end is section
`footer`. The rail stays hidden, the header is compact (M2) and hides on scroll down, and the
binary trail target is 0. Nothing changes here.

## 3. The ledger

### 3.1 Markup and copy diff (served HTML vs our `index.html`)

All visible copy matches 1:1: labels, titles, ledes, stats, badges, card titles, texts, tags,
"more" links, CTAs, alt texts of the post thumbnails, curly apostrophes and the en dashes the
original's comment mentions (none render: the cards use commas). Differences:

| Where | Original | Ours | Action |
| ----- | -------- | ---- | ------ |
| `<section class="ledger">` parent | direct child of `<body>`, after `<main>` closes | inside `<main>` | **keep ours** (M1 decision; `shell.spec` asserts it). |
| Hrefs | site-relative (`/about`, `/seo`, …) | absolute `https://www.positionxero.com/…` | keep ours (M1: the replica is on another host). |
| Founders photo | `src="/img/founders.jpg"`, alt "Ronnie James Botes and Keegan Shane Haumann, co-founders of Position Xero", `decoding="async"` | placeholder SVG, placeholder alt, no `decoding` | keep the placeholder (asset not ours); **add `decoding="async"`**. |
| Post cards (3) | `class="ledger-card ledger-card--post"` | `ledger-card ledger-card--link ledger-card--post` | **drop `ledger-card--link`** (hover is covered by the `--post` rule, §3.2). |
| Post thumbnails | `srcset` (400w `w=400&h=210`, 700w `w=700&h=368`, 800w `w=800&h=420`, same Unsplash ids and params) and `sizes="(max-width: 640px) 88vw, (max-width: 900px) calc(45vw - 16px), (max-width: 1200px) calc(30vw - 21px), 339px"`, `decoding="async"` | `src` only | **add `srcset`, `sizes`, `decoding="async"`**. |
| Prices | `<span data-price>R499</span>` (×3), `R999` (×1) | `<span class="price" data-usd="49.90">` / `"99.90"` | keep ours (M9). Texts agree: R499 ↔ $49.90, R999 ↔ $99.90. |
| HTML comments | eight `L1`…`L8` editorial comments | two `--6` comments | ignore. |

### 3.2 CSS diff (original rules vs `src/styles/ledger.css`)

Base rules that already match are not repeated. Change these:

```
.ledger-card__tag             margin-top: auto                 (missing: pins the tag to the card
                                                                bottom in "Why" and "Process";
                                                                the post-card rule keeps 18px)
.ledger-stat__num             color: var(--fg); font-variant-numeric: tabular-nums   (missing)
.ledger__prose a:not(.ledger__btn)
                              text-decoration: underline; text-underline-offset: 3px (missing)
.ledger__prose a:not(.ledger__btn):hover   color: var(--fg)                          (missing)
.ledger__btn                  display: inline-block            (ours block; no visual change
                                                                inside the flex row, align anyway)
.ledger                       padding: 14vh 5vw 10vh           (ours uses var(--gutter), which is
                                                                6vw at ≤ 768: use a literal 5vw)
```

Breakpoints (original):

```
@media (max-width: 900px)  .ledger__grid, .ledger__grid--6, .ledger__grid--4, .ledger-stat
                             { grid-template-columns: repeat(2, 1fr) }
                           .ledger__founders { grid-template-columns: 1fr; gap: 32px }
                           .ledger__photo { max-width: 320px }
@media (max-width: 768px)  .ledger-card__tag, .ledger-card__num, .ledger__label,
                           .ledger__badges li, .ledger__photo figcaption { font-size: 13px }
                           .ledger-card__more, .ledger__btn { font-size: 13px }
                           .ledger-stat__label { font-size: 14px }
@media (max-width: 640px)  .ledger__grid, .ledger__grid--6, .ledger__grid--4
                             { grid-template-columns: 1fr }
                           .ledger { padding: 10vh 6vw 8vh }
                           .ledger__section + .ledger__section { margin-top: 9vh }
```

Ours puts the single column, the phone padding and the 9vh gap at **768** instead of 640, and
misses the **figcaption** in the 13 px list. Between 641 and 768 px the original keeps two
columns, `14vh 5vw 10vh` padding and 12vh gaps. Our `.ledger__badges` column stack
(`flex-direction: column` at ≤ 768) has no counterpart on the original: the badges wrap in a
row there. Remove it.

No-3D (`body:is(.no-3d, :not(.js-enabled))`, ours `body.no-3d`): padding `9vh 5vw`, gaps
`9vh` (exists).

### 3.3 Behaviour

None beyond hover. Neither bundle contains an `IntersectionObserver`, and no CSS animation
targets the ledger. Hover transitions (all 0.3 s, default ease):

| Element | Hover |
| ------- | ----- |
| `.ledger-card--link`, `.ledger-card--post` | border `var(--signal)`, background `var(--hover-fill)` |
| `.ledger__btn` | border `var(--fg)`, background `var(--hover-fill)` |
| `.ledger__btn--solid` | background and border `var(--fg)`, text `var(--bg)` |
| prose links | colour `var(--fg)` (no transition) |

### 3.4 Measured boxes, 1024×768 (x / y / w × h, document y)

| Element | Box | Type |
| ------- | --- | ---- |
| label | 51.2 / 21481.1 / 906.6 × 15.7 | Plex Mono 400 12, ls 3.36, `rgb(255,106,31)` |
| title | 51.2 / 21510.8 / 455.7 × 75.2 | Archivo 700 34.816 / 37.60, ls −0.696 |
| stat row | 51.2 / 21625.9 / 906.6 × 140.1 | num Archivo 700 30.72; label Inter 12 / 20.4 `rgb(116,129,140)` |
| badge | 51.2 / 21788.1 / 151 × 29.7 | Plex Mono 12, ls 1.44, `rgb(163,174,184)` |
| founders grid | 51.2 / 21879.2 / 906.6 × 770.8 | photo 320 × 573.3; caption 40.8 high (12 / 20.4) |
| prose | 419.2 / 21879.2 / 538.6 × 770.8 | p Inter 15 / 28.5 `rgb(214,221,227)` |
| audit card | 419.2 / 22269.2 / 538.6 × 257.5 | |
| CTA row | 419.2 / 22599.2 / 538.6 × 50.8 | btn 191.5 × 50.8, Plex Mono 12, ls 1.68 |
| problem card 1 | 51.2 / 22855.4 / 280.9 × 336.6 | num 12 ls 2.64; title Archivo 600 18 / 24.3; text Inter 16 / 27.2 `rgb(163,174,184)` |
| lede (what we do) | 51.2 / 23407.1 / 658.4 × 54 | Inter 15 / 27 |
| "more" | h 14.3 | Plex Mono 11, ls 1.54, `rgb(46,230,255)` |
| why tags (3) | y 24694.2 all three | (pinned to the bottom by `margin-top: auto`) |
| industry card | 51.2 / 25568.0 / 202.7 × 130.9 | |
| post card 1 | 51.2 / 26798.9 / 280.9 × 474.2 | thumb 278.9 × 146.4 |

## 4. The outro (markup, copy, CSS)

### 4.1 Markup and copy diff

Original (abridged, the comment dropped):

```html
<div class="outro" id="outro">
  <div class="outro__screen">
    <canvas class="outro__glow" id="outro-glow"></canvas>
    <canvas class="outro__lottie" id="outro-canvas"></canvas>
    <div class="outro__offer">
      <h2>Your free website, built in code.</h2>
      <p>We build it free, then from <span data-price>R499</span> a month to host it and look
         after it. No contract. Bigger projects are priced on your brief.</p>
      <a class="hero__cta" href="/packages">See the packages</a>
      <p class="outro__phone">Or call <a href="tel:+27662412155"
         aria-label="Call Position Xero on +27 66 241 2155">+27 66 241 2155</a></p>
      <p class="outro__phone">Just need a website? <a href="/packages">See our packages</a></p>
      <p class="outro__reply">CENTURION, GAUTENG · WE REPLY WITHIN 24 HOURS</p>
    </div>
    <svg class="outro__mark" id="outro-mark" viewBox="0 0 237 206" aria-hidden="true">
      <polygon points="0,0 71,0 118.5,70 166,0 237,0 154,103 237,206 166,206 118.5,136 71,206 0,206 83,103"
               fill="#F2F5F7" />
    </svg>
  </div>
</div>
```

Diffs vs ours:

| Item | Action |
| ---- | ------ |
| `<svg id="outro-mark">` has no class; polygon has no fill (CSS paints it `#000`) | add `class="outro__mark"`, `fill="#F2F5F7"` on the polygon; delete the `#outro-mark` CSS. |
| Price `<span class="price" data-usd="49.90">` | keep (M9). |
| Absolute hrefs | keep. |
| Copy | identical (h2, paragraph, CTA, both phone lines, reply note with `·` U+00B7). |
| Outro inside `<main>` (original: body child) | keep ours. |

The outro has no currency toggle (finding 3). `currency.js` also rewrites prices inside
`wa.me` link texts. Our WhatsApp link (ledger "What we do") carries no price, so nothing applies.

### 4.2 CSS (desktop / base)

```
.outro                 position: relative; height: 130vh; z-index: 5; background: var(--bg)
.outro__screen         position: sticky; top: 0; height: 100vh; overflow: hidden; pointer-events: none
.outro__glow,
.outro__lottie         position: absolute; inset: 0; width: 100%; height: 100%
.outro__mark           position: absolute; right: 6vw; top: 50%; transform: translateY(-50%); width: 17%
                       (script overrides width and later left: §5.3)
.outro__offer          position: absolute; left: 5vw; top: 12vh; width: min(34ch, 28vw);
                       pointer-events: auto; z-index: 7
.outro__offer::before  content: ""; position: absolute; inset: −44px −130px −40px −5vw; z-index: −1;
                       background: radial-gradient(125% 115% at 0% 45%, rgba(5,7,10,.96),
                                   rgba(5,7,10,.9) 50%, rgba(5,7,10,0) 86%)
.outro__offer h2       font-family: var(--display); font-weight: 700; font-size: clamp(28px, 2.9vw, 44px);
                       line-height: 1.06; letter-spacing: −.02em; margin-bottom: 22px
.outro__offer p        font-family: var(--text); font-size: 15px; line-height: 1.75; color: var(--ink-05);
                       margin-bottom: 30px
.outro__offer .outro__phone  font-family: var(--mono); font-size: 12px; letter-spacing: .08em;
                       color: var(--ink-15); margin: 22px 0 0
.outro__offer .outro__phone a  color: var(--fg); text-decoration: underline; text-underline-offset: 3px
.outro__offer .outro__reply  font-family: var(--mono); font-size: 10px; letter-spacing: .22em;
                       color: var(--ink-30); margin: 24px 0 0
.hero__cta             (shared with the hero, exists): inline-block; heat background; bg text; mono 12px,
                       ls .16em; padding 14px 26px; radius 999px; transition background .3s, color .3s;
                       hover background var(--fg)
```

Diffs vs our `outro.css`: `pointer-events: none` on the screen and `auto` on the offer
(missing); offer `width: min(34ch, 28vw)` (ours `max-width: min(28vw, 351px)`); the `::before`
backdrop (missing); h2 max **44px** (ours 52); phone link underline (missing); the mark rules
(ours `top: 50vh`, no translate, `width: 15vw`, black fill). The phone and reply line-height
1.75 come from `.outro__offer p`.

### 4.3 CSS (≤ 768 px)

```
.outro                 height: auto
.outro__offer          left: 6vw; top: 12vh; width: 88vw
.outro__offer::before  inset: −52px −12vw −46px;
                       background: linear-gradient(rgba(5,7,10,0), rgba(5,7,10,.88) 16%,
                                   rgba(5,7,10,.93) 42%, rgba(5,7,10,.93) 62%, rgba(5,7,10,.88) 84%,
                                   rgba(5,7,10,0))
.outro__mark           inset: auto auto 6vh 50%; transform: none; width: 30%
.hero__cta             font-size: 14px; letter-spacing: .08em          (exists)
.outro__offer .outro__phone    font-size: 14px; letter-spacing: .04em
.outro__offer .outro__phone a  display: inline-block; padding: 14px 0; margin: −14px 0
.outro__offer .outro__reply    font-size: 13px; letter-spacing: .14em; line-height: 1.6
```

Note that on phones the mark's **left edge** is at 50% (it is not centred), 6vh from the bottom.
Ours: `height: 100vh` gives the same box as `auto`. Keep `auto` to match. The phone and reply
sizes, the phone link tap padding and the `::before` are missing.

### 4.4 Measured boxes (viewport x / y / w × h, at the end state)

| Element | 1024×768 (y 27660, screen pinned) | 375×812 (outro top at viewport 0) |
| ------- | --------------------------------- | --------------------------------- |
| offer | 51.2 / 92.1 / 286.7 × 429.6 | 22.5 / 97.4 / 330 × 419.5 |
| `::before` | inset −44 / −130 / −40 / −51.2 | inset −52 / −45 / −46 / −45 |
| h2 | 286.7 × 63 (2 lines); Archivo 700 29.696 / 31.48, ls −0.594 | 330 × 59.4; 28 / 29.68, ls −0.56 |
| p | 51.2 / 177.1 / 286.7 × 105 (4 lines); Inter 15 / 26.25 `rgb(214,221,227)` | 330 × 78.8 (3 lines) |
| CTA | 51.2 / 312.1 / 197.9 × 43.7 | 204.3 × 46.3 (14 px) |
| phone line 1 | 51.2 / 377.8 / 286.7 × 21; mono 12 / 21, ls 0.96 `rgb(163,174,184)`; link `rgb(242,245,247)` | 330 × 24.5; 14 / 24.5, ls 0.56; link box 134.4 × 52.5 |
| phone line 2 | (2 lines at 1024) | 330 × 49 (2 lines) |
| reply | 51.2 / 486.8 / 286.7 × 35 (2 lines); mono 10 / 17.5, ls 2.2 `rgb(116,129,140)` | 330 × 41.6; 13 / 20.8, ls 1.82 |
| mark, before play | 794.6 / 317.5 / 152.9 × 132.9 | 187.5 / 689.6 / 84.8 × 73.7 |
| mark, after play | 363.2 / 317.5 / 152.9 × 132.9 | 22.5 / 689.6 / 84.8 × 73.7 |
| ERO painted pixels (alpha > 200) | (computed) x 524.1 → 958.5, y 317.5 → 450.5 | measured mid-slide x 117 → 358, y 689 → 763 |
| canvases | 1009 × 768 CSS, backing 1009 × 768 | 375 × 812 CSS, backing 375 × 812 |

Reference frames: desktop: dark screen with a faint warm and teal glow, the offer at the top
left, and the word XERO in white block letters across the middle right (X at 36%, the word ending
at 95% of the width). The footer's link columns overlap the bottom of the offer and the
word. Phone: the offer fills the top two thirds; XERO sits across the bottom from 6% to 94% of
the width, 6vh above the bottom edge.

## 5. The XERO construction (`#outro-canvas`) and the X slide

### 5.1 Trigger (scroll) and timeline (time)

```
start  = O − vh                   ("top bottom")
end    = O − vh + 300             ("300px bottom")
on update: progress ≥ 1 and not played → play()
on leave (scrolled past end):          not played → play()
on leave back (from ≥ start to < start): reverse()
```

`play()`: `played = true`; glow target 1 (§6); tween the mark's `left` from its current
computed value to `36%` (canvas CSS width > 768) or `6%` (≤ 768), 1 s, GSAP `power2.inOut`.
1.1 s after `play()`, set `t0 = now`. From then on, every frame:
`t = min(1, (now − t0) / 3970)`.

`reverse()`: `played = false`; `t = 0`; `t0 = null`; glow target 0; tween `left` to `50%`, 1 s,
`power2.inOut`. The construction disappears at once: there is no reverse animation. It plays
again from the start on the next play.

Quirks of the original:
- After a reverse the mark starts from `left: 50%`, not from its CSS position. A replay
  slides 50% → 36% (desktop). Keep this.
- A reverse in the first 1.1 s does not cancel the pending timer, so `t0` is set anyway and
  the construction draws even though the trigger is reversed (until the next reverse). Ours
  cancels the pending start on reverse (deliberate fix: it is only visible in a 1.1 s window,
  above the outro, so normally off screen).
- A leave-back fires `reverse()` (mark to 50%) even if the visitor never reached `end`. Keep.
- Loading the page below `end` plays at once (ScrollTrigger's first update).

### 5.2 Timeline in milliseconds (from `play()`)

`s(a, b) = clamp((t − a) / (b − a), 0, 1)`, all linear in `t`:

| Phase | Variable | `t` range | ms after `t0` | ms after `play()` |
| ----- | -------- | --------- | ------------- | ----------------- |
| X slides to its slot | GSAP | n/a | n/a | 0 → 1000 (power2.inOut) |
| pause | | | | 1000 → 1100 |
| 12 vertical grid lines grow | `o = s(0, .19)` | 0 → .19 | 0 → 754 | 1100 → 1854 |
| 6 horizontal guides grow | `a = s(.10, .30)` | .10 → .30 | 397 → 1191 | 1497 → 2291 |
| dashed circle sweeps | `l = s(.17, .30)` | .17 → .30 | 675 → 1191 | 1775 → 2291 |
| letter outlines | `c = s(.31, .46)` | .31 → .46 | 1231 → 1826 | 2331 → 2926 |
| letter fills | `u = s(.48, .66)` | .48 → .66 | 1906 → 2620 | 3006 → 3720 |
| guides fade out | `f = 1 − s(.60, .78)` | .60 → .78 | 2382 → 3097 | 3482 → 4197 |
| `t` reaches 1 (static after .78) | | 1 | 3970 | 5070 |

Per-letter stagger, letter index `k` = 0 (E), 1 (R), 2 (O):
`y_k = clamp(c · 3.8 − 0.9k, 0, 1)` (outline), `x_k = clamp(u · 3.8 − 0.9k, 0, 1)` (fill).

| Letter | outline 0 → 1 (`t`, ms after `t0`) | fill 0 → 1 (`t`, ms after `t0`) |
| ------ | ---------------------------------- | ------------------------------- |
| E | .3100 → .3495 (1231 → 1387) | .4800 → .5274 (1906 → 2094) |
| R | .3455 → .3850 (1372 → 1528) | .5226 → .5700 (2075 → 2263) |
| O | .3811 → .4205 (1513 → 1669) | .5653 → .6126 (2244 → 2432) |

So each letter outlines in about 156 ms and fills in about 188 ms, and each starts 141 ms
(outline) or 169 ms (fill) after the one before.

### 5.3 Geometry

Sizing (on load and on window resize; `W`, `H` = canvas CSS size, falling back to the window):

```
i = W > 768 ? 0.59 : 0.88          // share of the width the whole word spans
s = W > 768 ? 0.30 : 0.18          // cap on the letter height, share of H
m = min(W · i / 4.4785, H · s)     // letter height = mark height (CSS px)
mark.style.width = m · 237/206 px  // the X keeps the SVG aspect: g = 1.1505 m wide
```

`4.4785` is the word width in units of `m`: X `1.1505` + gap `0.06` + three letters `0.95` + two
gaps `0.209`. So the word spans exactly `i·W` when width is the limit (desktop 1024: 59% from 36%
to 95%; phone: 88% from 6% to 94%).

Each frame, in canvas backing pixels (`d = backing width / CSS width`), read from the mark's
current `getBoundingClientRect()` relative to the canvas:

```
M, S = mark left, top;  g, m = mark width, height (all × d)
letter width  w = 0.95 m;  gap A = 0.22 w;  stroke bar a = 0.26 w
letter k origin: x_k = M + g + 0.06 m + k (w + A),  y = S,  box w × m
```

| | 1024×768 (layout 1009) | 375×812 |
| - | ---------------------- | ------- |
| m (letter and X height) | 132.93 | 73.69 |
| g (X width) | 152.93 | 84.77 |
| X left after play | 363.24 (36%) | 22.5 (6%) |
| S (top) | 317.54 (centred) | 689.59 (812 − 6vh − m) |
| w / A / a | 126.28 / 27.78 / 32.83 | 70.00 / 15.40 / 18.20 |
| E, R, O left | 524.15, 678.21, 832.27 | 111.70, 197.10, 282.50 |
| word right edge | 958.55 | 352.50 |

Letter shapes (our own description; offsets relative to the letter origin, `w` × `m` box):

```
E: bars  [0,0,a,m]  [0,0,w,a]  [0,(m−a)/2,0.82w,a]  [0,m−a,w,a]
R: bars  [0,0,a,m]  [0,0,w,a]  [w−a,0,a,0.5m]  [0,0.5m−a/2,w,a]
   leg   quad (0.45w, 0.5m+a/2) → (0.45w+a, 0.5m+a/2) → (w, m) → (w−a, m)
O: bars  [0,0,w,a]  [0,m−a,w,a]  [0,0,a,m]  [w−a,0,a,m]          (a square O)
```

All parts of a letter go into **one path** (overlapping rectangles, nonzero fill). The outline
pass therefore strokes every rectangle's full outline, including the lines where the bars
overlap. That gives the "construction drawing" look. The fill then covers those inner lines.

### 5.4 Drawing, each frame (canvas cleared first; nothing drawn while `t ≤ 0`)

Guides, in one `save/restore` with `globalAlpha = min(1, f + 0.001) · 0.9`, stroke
`rgba(145,145,145,0.8)`, `lineWidth = max(0.5, Wb/2200)` (`Wb`, `Hb` = backing size):

1. **Vertical grid** (if `o > 0`): 12 lines at `x_j = Wb · (0.06 + 0.88 · j/11)`, j = 0…11,
   from `y = Hb(1 − o)/2` to `Hb(1 + o)/2` (they grow out of the vertical centre).
2. **Horizontal guides** (if `a > 0`): at `y ∈ {S, S + m/2, S + m, S − 0.3m, S + 1.3m, Hb/2}`
   from `x = Wb(1 − a)/2` to `Wb(1 + a)/2` (they grow out of the horizontal centre). The
   first five frame the letters: top, middle and baseline, plus 0.3 m above and below.
3. **Dashed circle** (if `l > 0`): centre `(M + g/2, Hb/2)` (the X's centre column, screen
   middle), radius `0.42 Hb`, from −90° (12 o'clock) clockwise through `l · 360°`, dash `[5, 5]`,
   `lineWidth = max(1, Wb/1100)`.

Then for each letter `k` (E, R, O), outside the guides' alpha:

4. if `y_k > 0`: build the letter path, stroke `rgba(255,255,255, 0.9·y_k)`,
   `lineWidth = max(1, Wb/1500)`.
5. if `x_k > 0`: build the path again, fill `rgba(255,255,255, x_k)` (nonzero).

Colours: guides effectively `rgb(145,145,145)` at 72% before the fade; letters pure white
(the X is `#F2F5F7`). After `t ≥ 0.78` the guides are drawn at alpha 0.0009 (invisible). Ours
skips them. At 1009 px backing every guide is 0.5 px and the circle and outlines 1 px. The
outlines then appear as soft grey hairlines.

Look, frame by frame (desktop):
- 0–1.0 s: the X glides left from the right edge area (794 → 363 px), easing in and out; a
  dark glow fades up behind everything.
- 1.1–1.85 s: twelve thin grey vertical lines grow up and down from the screen's middle until
  they span the full height, evenly spaced from 6% to 94% of the width.
- 1.5–2.3 s: six grey horizontal lines grow outward from the centre to the full width:
  letter top, middle and baseline, one 0.3 m above and below, and the screen middle. From
  1.78 s a dashed grey circle (radius 42% of the height) is drawn clockwise from 12 o'clock
  around the X's centre.
- 2.33–2.77 s: E, then R, then O appear as white hairline outlines of overlapping bars.
- 3.0–3.43 s: the letters fill solid white in the same order.
- 3.48–4.2 s: the whole grid, guides and circle fade out, leaving X E R O.

### 5.5 Frame loop and gating

The original runs one `requestAnimationFrame` loop for the outro from boot, all page long.
Each frame it returns early unless the wrapper is near the viewport
(`rect.top ≤ 1.5·vh and rect.bottom ≥ −0.5·vh`). When near, it updates the glow lerp, draws the
glow, updates `t` and redraws the construction (even when `t` is 0 or 1).

Ours: run from the shared `gsap.ticker`, with the same near test. Also (deliberate, invisible)
skip the construction redraw when `t` has not changed since the last drawn frame and the
canvas size is unchanged (it is static at `t = 0` and at `t = 1`, except that the mark moves
during the slide, so always redraw while the mark tween is active). The glow must keep drawing
while near (its blobs move).

### 5.6 Decision: canvas 2D, no lottie-web

| Option | Size | Fidelity | Verdict |
| ------ | ---- | -------- | ------- |
| lottie-web (`lottie_light` canvas) + our own JSON | ≈ 150 KB min (≈ 45 KB gz) runtime + JSON; letter positions depend on the live mark rect and on viewport-dependent sizing, which Lottie cannot express without per-frame layer patching | needs a re-export per layout; dash, hairline widths and the guides' screen-relative positions are awkward | no |
| SVG + GSAP timeline | small; DOM churn of ~25 elements; stroke dash for the circle is easy | close, but the original's hairlines are canvas pixels at a half-DPR backing store (soft), and fills over strokes of overlapping rects need care | possible, not preferred |
| **Canvas 2D (ours)** | ≈ 3 KB of TS, no dependency | identical model: same backing size, same line widths, same paths | **recommended** |

The original is itself a canvas drawing, so canvas 2D is both the lightest option and the
exact match. Remove `lottie-web` from `package.json` (nothing imports it) and update PLAN §2
("lottie-web" → "canvas 2D outro, no Lottie"). The animation is authored by us from the
numbers above. No JSON exists to copy.

### 5.7 Canvas backing size (both canvases)

```
e = min(devicePixelRatio, 2) · 0.5
canvas.width  = max(2, clientWidth · e)      // assignment truncates to an integer
canvas.height = max(2, clientHeight · e)
```

So the canvases are drawn at **half** the device resolution, capped at 1× CSS (DPR 1 → 0.5×,
DPR ≥ 2 → 1×). Measured: 1009 × 768 at DPR 3; 375 × 812 at DPR 2. Resize on window `resize`
(immediately, together with the mark width). It does not restart the animation.

## 6. The glow canvas (`#outro-glow`)

### 6.1 State

```
blobs: 7, created once at load:
  x = 0.2 + rnd·0.6,  y = 0.25 + rnd·0.5,  r = 0.18 + rnd·0.22,
  hue = (index odd) ? 189 : 24,            // indices 0,2,4,6 warm (24°), 1,3,5 teal (189°)
  phase = rnd·2π
vis += (target − vis) · 0.04 per frame (only while near, §5.5); target 1 after play, 0 after reverse
```

The lerp is per frame: at 60 fps `vis` reaches 50% in 17 frames (0.28 s), 90% in 56 (0.94 s)
and 99% in 113 (1.9 s). Ours: use `k = 1 − 0.96^(dt·60)` with `dt` in seconds (identical at
60 fps, frame-rate independent).

### 6.2 Drawing (each near frame, `T` = frame time in seconds, `Wb`, `Hb` = backing size)

```
clear
if vis < 0.01: stop
globalAlpha = vis
fill the canvas with #000
composite "lighter" (additive)
for each blob:
  cx = (x + 0.06 · sin(0.23T + phase)) · Wb
  cy = (y + 0.05 · cos(0.19T + 1.7·phase)) · Hb
  R  = r · min(Wb, Hb) · (1 + 0.15 · sin(0.31T + phase))
  radial gradient (cx, cy, 0) → (cx, cy, R):
      0: hsla(hue, 85%, 42%, 0.26·vis)     // warm ≈ rgb(198,89,16), teal ≈ rgb(16,171,198)
      1: hsla(196, 90%, 18%, 0)
  fill a full circle of radius R with it
composite "source-over"
vignette: radial gradient centred, inner radius 0.1·min(Wb,Hb), outer 0.7·max(Wb,Hb),
          rgba(0,0,0,0) → rgba(0,0,0,0.9); fill the whole canvas
```

Because `globalAlpha` also applies to the gradients, a blob's peak opacity is `0.26·vis²`.
The black base is drawn at `vis`, so the outro darkens from `#05070a` to near-black as the
glow comes up. Blob drift periods: x 27.3 s (±6% of the width), y 33.1 s (±5% of the height),
radius 20.3 s (±15%). Each blob drifts slowly through a small ellipse. The vignette keeps the
edges and corners at 90% black.

Look: two to four soft warm (amber) and teal patches, mostly in the middle 60% of the screen,
very dim (the brightest pixel is well under 30% grey), slowly breathing. In the 1024 screenshot
the clearest patches are teal behind the "E" and amber behind the "R/O".

Determinism (ours): under `?capture`, seed the blob randomness (e.g. a mulberry32 seeded with 7)
and freeze `T` at 0. Expose `window.__outro = { state(): {played, t, vis}, seek(t) }` for tests.

## 7. The footer

### 7.1 Markup diff

| Item | Original | Ours | Action |
| ---- | -------- | ---- | ------ |
| Parent | `<body>`, after the outro | `<body>`, after `</main>` | same |
| "Links" column, Blog link | `rel="noopener"` (no target) | none | add (harmless; matches) |
| Contact icons | `<svg viewBox="0 0 14 14">` with `fill="none" stroke="currentColor" stroke-width="1.5"` on the path, no `aria-hidden` | CSS stroke 1.4, `aria-hidden` | stroke **1.5**; keep `aria-hidden` (a11y improvement) |
| Year | `<span data-year>2026</span>` + inline script writing `new Date().getFullYear()` into every `[data-year]` | `<span class="footer__year">2026</span>`, never updated | add `data-year` and set it at boot on every path (§7.4) |
| Hrefs | relative | absolute | keep |
| Copy | identical (all 4 columns, "Links ▾", both contact buttons, "Privacy Policy", "Terms", copyright line) | | |

### 7.2 CSS (desktop / base)

```
.footer                position: relative; z-index: 6; padding: 50px 0 26px; color: #fff; pointer-events: auto
body .footer (page)    position: absolute; bottom: 0; left: 0; right: 0      (ours: on .footer, fine)
.footer__top           display: flex; justify-content: space-between; gap: 40px; padding: 0 36px; flex-wrap: wrap
.footer__links         display: flex; gap: 40px
.footer__col           display: flex; flex-direction: column; gap: 14px
.footer__col a, .footer__links-title  font-family: var(--mono); font-size: 14px; letter-spacing: .02em;
                       transition: opacity .3s                    (link colour = var(--fg) from the global
                                                                   link rule; titles inherit #fff)
.footer__col a:hover   opacity: .7                                  (ours .6)
.footer__col .footer__sub        font-size: 13px; font-weight: 300; color: var(--ink-30)
.footer__col .footer__sub:hover  color: var(--ink-05); opacity: 1   (missing)
.footer__links-title span        no rule: the ▾ is visible at every width   (ours hides it on desktop)
.footer__social        display: flex; gap: 20px                     (ours adds flex-wrap: remove on desktop)
.footer__contact       display: flex; flex-direction: column; align-items: flex-end; gap: 24px
.footer__contact-buttons  display: flex; gap: 40px
.footer__contact-btn   display: flex; align-items: center; gap: 10px; font-family: var(--mono); font-size: 16px;
                       color: var(--ink-30); transition: color .3s
.footer__contact-btn:hover  color: var(--ink-05)                    (ours var(--fg))
.footer__contact-icon  display: inline-flex; border: 1px solid var(--ink-30); border-radius: 50%; padding: 8px;
                       transition: background .3s                   (border is ink-30, not currentColor)
.footer__contact-icon svg   width: 12px; height: 12px              (box 30 × 30)
.footer__contact-btn:hover .footer__contact-icon  background: var(--signal); color: var(--bg)
                       (cyan disc, dark arrow; ours uses a faint hover-fill)
.footer__privacy       display: flex; gap: 20px
.footer__privacy a     font-family: var(--mono); font-size: 14px; color: var(--ink-30)
.footer__privacy a:hover    color: var(--ink-05)                    (missing)
.footer__copyright     padding: 0 36px; margin-top: 35px; text-align: left; font-family: var(--mono);
                       font-weight: 400; font-size: 13px; letter-spacing: .22em; color: var(--ink-30)
```

### 7.3 CSS (≤ 768 px), in cascade order as it resolves

```
.footer                position: relative
.footer__top           flex-direction: column; padding: 0 15px; gap: 34px
.footer__links         display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 26px 18px; width: 100%
.footer__col           gap: 0; min-width: 0
.footer__col a, .footer__links-title   font-size: 14px; overflow-wrap: anywhere
.footer__col .footer__sub              font-size: 14px
.footer__links .footer__col a          padding: 13px 0
.footer__links .footer__links-title    margin-bottom: 3px
.footer__social        flex-wrap: wrap; gap: 0 18px
.footer__social a      overflow-wrap: normal
.footer__contact       align-items: flex-start; width: 100%; gap: 10px
.footer__contact-buttons  gap: 22px; flex-wrap: wrap
.footer__contact-btn   font-size: 14px; min-height: 44px
.footer__privacy       gap: 16px
.footer__privacy a     font-size: 14px; padding: 13px 0
.footer__copyright     font-size: 13px; letter-spacing: .14em; line-height: 1.6; margin-top: 40px; padding: 0 15px
```

Diffs vs ours: `minmax(0, 1fr)` and `width: 100%` on the grid; `overflow-wrap` rules; contact
`width: 100%` and buttons `flex-wrap: wrap`; privacy links use `padding: 13px 0` (ours
`min-height: 44px` + flex). Same height at 14 px (44.3), but use the padding. Ours applies the
13 px padding to `.footer__col .footer__sub` as well. That is the same set of elements, so it
is fine.

### 7.4 Year

Run on every path (3D, no-3D) at boot, before first paint if possible: write
`String(new Date().getFullYear())` into every `[data-year]`. Ours: add `data-year` to the span
and do it in `main.ts` next to `applyCurrency()`. With no JS the served year stays.

### 7.5 Measured boxes

1024×768 (viewport, y 27660): footer 0 / 354.3 / 1009 × 413.7; top row y 404.3, 285.7 high;
columns x 36 (104.2 wide), 180.2 (95.5), 315.6 (185.4), 541 (394.4), all 173.3 high; first
link 18.3 high, mono 14, ls 0.28, `rgb(242,245,247)`; title `rgb(255,255,255)`; sub mono 300
13, ls 0.26, `rgb(116,129,140)`, 17 high; social row 541 / 498.6 / 394.4 × 17; contact block
36 / 617.6 / 283.2 × 72.3 (it wraps under the links at 1009); button 107.2 × 30, icon 30 × 30
at x 113.2; privacy link y 671.6, 117.6 × 18.3; copyright y 725, 17 high, mono 13, ls 2.86.

375×812 (document y): footer 35733.9, 835.6 high; top 678 high; link grid 345 wide
(columns 163.5, gap 18), rows at 35783.9 (221.7 high) and 36031.6 (298 high); link 44.3 high
(13 px padding); subs that wrap ("Web Design South Africa", "Web Design Pretoria", "Web Design
Johannesburg") 62.7 high; socials 44.3 high, two per row after Instagram; contact block 345 ×
98.3 (buttons 44, privacy 44.3); copyright 41.6 high (2 lines, 13 / 20.8, ls 1.82). Ours
measured 830.6 total: verify the wrapping after the §7.3 changes (§11 item 8).

## 8. Reduced motion, no 3D, no JS

The original builds the outro controller only after its WebGL stage initialises. It does not
build it under `prefers-reduced-motion: reduce`, without WebGL (`body.no-3d`) or without JS.
In all three:

- both canvases stay blank (the outro shows its `var(--bg)` background);
- no "ERO", no guides, no glow;
- the X stays in its CSS position at its CSS width: desktop `right: 6vw; top: 50%;
  translateY(−50%); width: 17%` (171.5 × 149.1 at 1009), phone `left: 50%; bottom: 6vh;
  width: 30%` (112.5 × 97.8 at 375);
- the outro keeps its 130vh height and sticky screen, and the footer keeps its desktop overlay.
  No fallback rule touches them;
- the ledger uses its no-3D padding (§3.2).

Ours: the same. `initOutro` is called only in the 3D branch of `main.ts`, after `initTrail`.
The year script runs everywhere. No `.outro` rule is needed under `body.no-3d`. Do not make
reduced motion show a static XERO: the original shows the X alone, and the reviewers compare
against that.

## 9. Build map (our code)

| File | Change |
| ---- | ------ |
| `index.html` | Outro: `class="outro__mark"` and `fill="#F2F5F7"` on the X (§4.1). Ledger: drop `ledger-card--link` on the 3 post cards; add `srcset`/`sizes`/`decoding="async"` to the thumbnails and `decoding="async"` to the founders photo (§3.1). Footer: `data-year` on the year span; Blog `rel="noopener"`; icon stroke via attribute or CSS 1.5 (§7.1). |
| `src/styles/ledger.css` | §3.2: tag `margin-top: auto`; stat num tabular-nums; prose link underline + hover; literal `5vw` padding; single column, phone padding and 9vh gap moved to `max-width: 640px`; figcaption 13 px at ≤ 768; remove the badges column stack; `ledger__btn` inline-block. |
| `src/styles/outro.css` | Rewrite to §4.2 / §4.3 (selectors on `.outro__mark`, not `#outro-mark`; `::before` backdrops; offer width; h2 44 px max; phone/reply phone sizes; tap padding). Keep `.hero__cta` where it is. |
| `src/styles/footer.css` | §7.2 / §7.3 diffs: hover colours and opacity, icon border and hover disc, ▾ visible, social wrap only on phones, grid `minmax`, `overflow-wrap`, contact width/wrap, privacy padding, stroke 1.5, copyright `text-align: left`. |
| `src/ui/outro.ts` (new) | Pure helpers for tests: `outroPhases(t)` → `{o, a, l, c, u, f, letters: [{outline, fill}×3]}`; `markHeight(W, H)`; `letterParts(letter, x, y, w, m)`; `wordLayout(markRect, d)`. `OutroScene`: canvases, backing size (§5.7), mark width, trigger state machine (§5.1, from the engine's `frame.y` and the measured outro top, re-measured on `engine.runways.version` change), mark tween (`gsap.to`), timer start at play + 1100 ms (cancelled by reverse), glow (§6) and construction (§5.4) drawn on `gsap.ticker` while near (§5.5). `initOutro(engine)`. `?capture`: seeded blobs, frozen glow time; `window.__outro` probe. |
| `src/main.ts` | Import nothing new for CSS. Call `initOutro(engine)` in the 3D branch after `initTrail`; set `[data-year]` on every path. |
| `src/scroll/registry.ts` | Optional: `outroStart` measured with the ledger (or measure in `outro.ts`). |
| `package.json` | Remove `lottie-web` (unused). |
| `docs/PLAN.md` | §2 stack line and the M12 row: "canvas-2D construction (no Lottie)". |
| `tests/outro.spec.ts` (new), `tests/shell.spec.ts` | §11. |

## 10. Values for the probes (our `window.__outro.state()` vs the formulas)

`t(ms after play) = clamp((ms − 1100)/3970, 0, 1)`. Spot checks: 1500 ms → t 0.1008 (o 0.530,
a 0.004, l 0, c 0); 2000 → 0.2267 (o 1, a 0.634, l 0.436); 2600 → 0.3778 (c 0.452: outlines E 1, R 0.82,
O 0); 3300 → 0.5542 (outlines all 1; u 0.412: fills E 1, R 0.67, O 0); 3800 → 0.6801 (fills
all 1, f 0.555); 4300 → 0.806 (f 0).

## 11. Test checklist

1. **Copy diff** of `.ledger`, `.outro`, `.footer` text against the strings in §3.1, §4.1 and
   §7.1 (normalised whitespace; prices compared after currency, both `px-usd` and `px-zar`).
2. **Ledger geometry**: with a 15 px scrollbar emulated (or Chromium headed), ledger height
   6056 ± 4 and section heights per §2 at 1024×768; phone sections per §2 ± 1 px (founders
   2447.0 after the figcaption fix); tags in each "Why" card share one y.
3. **Ledger breakpoints**: at 700 px wide, grids have 2 columns and the padding is
   `14vh 5vw 10vh`; at 640 px, 1 column and `10vh 6vw 8vh`; badges in one row at 375.
4. **No ledger animation**: element opacity/transform unchanged while scrolling through the
   ledger (sample 10 positions).
5. **Outro boxes and styles** per §4.4 at both sizes (fonts loaded); mark fill
   `rgb(242,245,247)`; mark width `m·237/206` (152.93 / 84.77) and height `m`.
6. **Trigger**: scroll (wheel) to `O − vh + 299` → not played; `+ 301` → played; back above
   `O − vh` → reversed (`t` 0, mark tween to 50%, glow target 0); again past `end` → replays from
   50%. Load with `#` or scroll restoration below `end` → plays.
7. **Timeline**: with `__outro.seek(t)` (or a fake clock) at the §10 spot checks, the phase
   values match ± 0.005; the canvas is empty at t 0; at t 1 the painted white box equals
   §4.4 (desktop x 524 → 959, y 317.5 → 450.5, ± 2 px) and no grey guide pixels remain.
8. **Footer**: boxes per §7.5; on desktop at the end of the page its top is at viewport
   y 354 ± 1 (overlay); on phones it follows the outro; ▾ visible on both; icon hover gives a
   cyan disc; year equals the current year (fake the clock to 2027).
9. **Canvas backing**: `width = trunc(clientWidth · min(DPR,2) · 0.5)` at DPR 1, 2 and 3.
10. **Glow**: `vis` rises toward 1 after play (≥ 0.9 within 1.2 s at 60 fps), falls after a
    reverse; under `?capture` two screenshots 1 s apart are identical; the corner pixels are ≥ 85%
    black-overlaid (vignette).
11. **Gating**: no outro draw calls while the outro's top is more than 1.5vh below the viewport
    (spy on `clearRect` or a counter in `__outro`).
12. **Reduced motion / no WebGL / no JS**: no `__outro`; both canvases blank
    (`getImageData` all zero); X at the CSS position (desktop right 6vw, centred vertically,
    171.5 px wide at 1009; phone left 50%, bottom 6vh, 30%); footer year still set (JS paths).
13. **Visual frames** (reviewer): desktop end state (§4.4 description); phone with the outro top
    at 0; desktop mid-construction at play + 1.9 s (grid, guides, part of the circle) and
    play + 2.7 s (outlines); hover states of a ledger link card, a ledger button and a footer
    contact button.
14. **No lottie**: `lottie-web` not in the bundle (`dist/assets` grep) or `package.json`.

## 12. UNKNOWN / not measured

- **Real-time frames of the construction** were not captured. The browser pane was hidden, so
  rAF ran at about 1 fps (the mark tween took about 6 s of wall time). The timeline in §5.2 comes
  from the bundle's constants, and the start and end states were confirmed on screen at both
  sizes. The phone "ERO" pixel box was measured mid-slide (mark at 7.58%); the final one is
  computed.
- **Glow pixel values** were not sampled at full visibility (sampled mid-lerp: centre alpha 10 → 67
  of 255 over the throttled frames). The colours and alphas come from the bundle.
- **Tablet (769–1024)** was not captured. The rules switch at 900 (ledger grids), 768
  (outro/footer) and 640 (ledger single column, padding).
- **The 11 px desktop ledger height difference** could not be attributed. Our probe had no
  scrollbar (column 921.6 vs 906.6 wide).
- **The phone footer height** read 830.6 right after load and 835.6 once settled on the original.
  Ours read 830.6 in headless Chromium. Recheck after the §7.3 changes with fonts loaded.
