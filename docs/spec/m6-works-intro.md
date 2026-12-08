# M6 spec: works intro (hero claim, stakes, glass X in the WORKS field)

Read from the original's running page, its served HTML, its CSS rules and its shipped bundle
(device browser, 8 Dec 2026) at 1024×768 desktop and 375×812 phone emulation. Numbers are
the original's; the code that implements them is ours. Builds on M4 (`docs/spec/m4-webgl.md`:
stage, lerper, animator, post chain) and M5 (`docs/spec/m5-kv.md`: wall, glass X, lettering).
Nothing in M5 is redefined here except where M6 fills in a part M5 left out (WORKS band).

## 1. What M6 is

| Piece                  | Kind                                        | Driven by                                   |
| ---------------------- | ------------------------------------------- | ------------------------------------------- |
| `works-intro` runway   | empty `section`, **260vh**                  | defines progress `p` (§2)                   |
| `.hero-layer`          | fixed HTML: H1 claim, sub, 3 services, definition, CTA | opacity window on `p` (§6.1)      |
| `.stakes-layer`        | fixed HTML: 3 lines + kicker                | opacity window on `p` (§6.1)                |
| WORKS atlas            | 2048 × 704 canvas texture, 16 type styles   | built once, redrawn after fonts load (§3)   |
| WORKS band on the wall | extra term in the M5 wall shaders           | lerped `p` → `uWorksTitleProgress` (§4)     |
| Glass X spin           | M5 glass X with the `works_intro` motion row | section change (§5)                         |

There are **no** per-element animations inside the two layers: no line reveals, no staggered
children, no transforms, no CSS transitions or keyframes, no `data-*` state selectors. Each
layer is a single opacity value written inline every animation frame, plus the `inert`
attribute. The served HTML comments say so too ("opacity-scrubbed in the frame loop off the
existing works_intro progress channel, with no extra ScrollTrigger").

Reference frames (1024×768):

- **p ≈ 0.2**: hero copy block bottom-left over a dark radial backdrop; behind it the dark
  tile wall, now carrying a field of grey "WORKS" words in mixed type styles; the glass X
  (spinning about its vertical axis, often seen edge-on as a thin slab) in the centre;
  the bright XERO wordmark is gone; the rail shows DEMAND active.
- **p ≈ 0.45** (gap between beats, no HTML): the full WORKS field, rows of words curving with
  the wall, the X spinning and refracting the words brighter with RGB fringes.
- **p ≈ 0.7**: stakes copy mid-left (3 lines + cyan kicker), same 3D behind.

## 2. Progress and section

- Runway: `<section class="runway runway--works-intro" data-top-section="works_intro">`,
  height `260vh` (measured 1996.8 px at 768 tall, 2111.2 px at 812 tall). It follows the kv
  runway, so its top sits at `100svh + 100px` of page (868 px at 1024×768, 912 px at 375×812).
- `p` = ScrollTrigger progress, start `"top bottom"`, end `"bottom bottom"` of that runway,
  i.e. `p = clamp((scrollY − (runwayTop − vh)) / runwayHeight, 0, 1)`. With runwayTop =
  vh + 100: `p = clamp((scrollY − 100) / (2.6·vh), 0, 1)`. Our `worksTitleProgress()` in
  `src/ui/kv.ts` already computes exactly this; reuse it.
- Section: `works_intro` is entered on that trigger's enter/enter-back (scrollY > 100 px);
  `works` is entered when the works runway's top reaches the viewport bottom, which is the
  same scroll position as `p = 1`. Body gets `data-section="works_intro"`.
- `p` is consumed **raw** by the HTML layers (main loop) and **lerped** by the 3D stage:
  `wt = lerper.set('worksTitle', p, rate 0.3)` → per frame
  `current += (target − current) · min(1, dt · 10 · 0.3)` (time constant ≈ 0.33 s). The
  original's lerper updates before `set()` changes the target, so the GL value lags one frame
  behind; ignore or keep, it is invisible.

### Scroll map (desktop 1024×768: scrollY = 100 + p·1996.8; phone 375×812: 100 + p·2111.2)

| p            | Event                                                        | scrollY 1024×768 | scrollY 375×812 |
| ------------ | ------------------------------------------------------------ | ---------------- | --------------- |
| 0            | section → works_intro; X starts spinning; XERO fades (0.5 s); camera eases out (1 s) | 100 | 100 |
| 0 → 0.035    | kv-intro fades out (M5)                                      | 100 → 170        | 100 → 174       |
| 0 → 0.08     | hero fades in (linear)                                       | 100 → 260        | 100 → 269       |
| 0.08 → 0.34  | hero fully visible                                           | 260 → 779        | 269 → 818       |
| 0.34 → 0.44  | hero fades out                                               | 779 → 979        | 818 → 1029      |
| 0.10 → 0.30  | WORKS band fades in (lerped p), wall pattern dims to 50 %, XERO tile lettering fades out | 300 → 699 | 311 → 733 |
| 0.52 → 0.60  | stakes fade in                                               | 1138 → 1298      | 1198 → 1367     |
| 0.60 → 0.86  | stakes fully visible                                         | 1298 → 1817      | 1367 → 1916     |
| 0.86 → 1.00  | stakes fade out                                              | 1817 → 2097      | 1916 → 2211     |
| 0.90 → 1.00  | WORKS band fades out                                         | 1897 → 2097      | 2000 → 2211     |
| 1            | section → works (M7)                                         | 2097             | 2211            |

## 3. WORKS atlas texture

### 3.1 Canvas and texture

- Canvas **2048 × 704** = 4 columns × 4 rows of cells **512 × 176** (cell aspect 2.909).
  Transparent background; everything drawn in `#ffffff`; per-cell opacity via the context's
  global alpha. The shader reads only the **alpha** channel.
- Texture: three `CanvasTexture`, `SRGBColorSpace`, anisotropy 4, wrapS = wrapT =
  `RepeatWrapping`, default filtering (mipmapped), default `flipY` (true), not premultiplied.
  This is exactly our `letteringTexture()` in `src/gl/textures/lettering.ts`.
- Drawing ("draw all"): clear the canvas, then for style index `i` = 0…15, cell column
  `i mod 4`, row `floor(i / 4)` (row 0 = top of the canvas), draw the cell at
  `(col·512, row·176)`.
- Fonts: build and draw once immediately (fallback fonts), then, if `document.fonts` exists,
  request these faces for the text "WORKS": `700 100px Archivo`, `600 100px Archivo`,
  `400 100px "IBM Plex Mono"`, `300 100px "IBM Plex Mono"`, `200 100px Inter`,
  `300 100px Inter`, `500 100px Inter`, `600 100px Inter`; wait for all of them to settle
  (errors ignored), then for `document.fonts.ready`, then redraw everything and set
  `needsUpdate`. Errors are swallowed. Our build must ship all eight faces (M1's fontsource
  set must include Inter 200 and 500, Plex Mono 300 and 400, Archivo 600 and 700).
- Built once at stage construction, alongside the XERO texture.

### 3.2 One cell

For a text style (not blocky):

1. Save state; translate to the cell origin; set global alpha = style alpha.
2. Font size `s = 176 · 0.54 = 95.04`; the font string uses `round(s)` = **95 px**.
3. `textAlign = center`, `textBaseline = middle`, `letterSpacing = track · s` px (unrounded,
   e.g. 0.03 → 2.85 px). Canvas letter spacing also adds trailing space after the final S, so
   the word sits slightly left of centre; keep that (use the canvas `letterSpacing` property).
4. Translate to the cell centre (256, 88); if the style has `scaleX`, scale (scaleX, 1).
5. Outline styles: `strokeText('WORKS', 0, 0)` with stroke `#fff`, line width
   `max(1.5, s · 0.045)` = 4.28 px. Otherwise `fillText('WORKS', 0, 0)` in `#fff`.
6. Restore. There is **no clipping** to the cell, so wide words bleed into the neighbouring
   cell or off the canvas (see ink table).

For a blocky style: draw the blocky lettering routine (§3.4) for "WORKS" into its own
512 × 176 canvas with letter height `176 · 0.52 = 91.52` px, stroke 0.2, gap 0.16, then draw
that canvas at the cell origin with the style alpha. (The own-canvas step clips it to the
cell.)

### 3.3 The 16 styles (index → cell; families are the page fonts with the listed fallbacks)

| # | col,row | Face                                   | track (em) | alpha | extra          | ink x-range in cell (px, measured) |
| - | ------- | -------------------------------------- | ---------- | ----- | -------------- | ------------------------------------ |
| 0 | 0,0 | Archivo 700 (fallback Arial, sans-serif) | 0.03       | 1.00  |                | 65–440                               |
| 1 | 1,0 | IBM Plex Mono 400 (monospace)          | 0.26       | 0.72  |                | 54–430                               |
| 2 | 2,0 | **blocky**                             | –          | 0.92  |                | clipped −12…524 → 0–511              |
| 3 | 3,0 | Inter 200 (Arial, sans-serif)          | 0.16       | 0.58  |                | 51–441                               |
| 4 | 0,1 | Archivo 600                            | 0.02       | 0.66  | outline        | 68–437                               |
| 5 | 1,1 | Inter 500                              | 0.34       | 0.80  |                | 0–477                                |
| 6 | 2,1 | IBM Plex Mono 300                      | 0.14       | 0.52  | outline        | 81–415                               |
| 7 | 3,1 | Archivo 700                            | 0          | 0.88  | scaleX 0.6     | 145–364                              |
| 8 | 0,2 | IBM Plex Mono 400                      | 0.08       | 0.95  |                | 97–404                               |
| 9 | 1,2 | **blocky**                             | –          | 0.60  |                | clipped as #2                        |
| 10 | 2,2 | Inter 600                             | 0.05       | 0.74  | outline        | 64–440                               |
| 11 | 3,2 | Archivo 700                           | 0.18       | 0.62  | scaleX 1.25    | −27–513 (bleeds 27 px into #10; right edge clipped by canvas) |
| 12 | 0,3 | Inter 300                             | 0.42       | 0.55  |                | −14–482 (left 14 px lost off canvas) |
| 13 | 1,3 | Archivo 700                           | 0.01       | 0.70  | outline        | 67–440                               |
| 14 | 2,3 | IBM Plex Mono 400                     | 0.20       | 0.85  | scaleX 0.75    | 115–380                              |
| 15 | 3,3 | **blocky**                            | –          | 0.78  |                | clipped as #2                        |

Ink y-range is about 44–120 px of the 176 px cell for every text style (cap height ≈ 70 px).

### 3.4 Blocky lettering for W, O, R, K, S

Same routine as XERO (M5 §3.3, our `drawLettering`). Letter box `w × h` (h = size), stroke
`a = 0.2·h` = 18.30 px, gap `0.16·h` = 14.64 px. Width factors W 1.35, O 1.0, R 0.95,
K 1.0, S 0.92 → widths 123.55, 91.52, 86.94, 91.52, 84.20; total with 4 gaps 536.31 px,
**wider than the 512 px cell**: first letter starts at x = (512 − 536.31)/2 = −12.15, letter
tops at y = (176 − 91.52)/2 = 42.24. So the W's left 12 px and the S's right 12 px are cut.

Shapes (box-local, y down). O and R are as M5 (R includes its diagonal leg). New:

- **W**: stroke `c = 0.9a`. Left half = two filled quads: (0,0)→(c,0)→(0.3w,h)→(0.3w−c,h), and
  (0.3w−c,h)→(0.3w,h)→(0.5w+c/2, 0.25h)→(0.5w−c/2, 0.25h). Right half mirrors it:
  (w−c,0)→(w,0)→(0.7w,h)→(0.7w−c,h), and (0.7w−c,h)→(0.7w,h)→(0.5w+c/2,0.25h)→(0.5w−c/2,0.25h).
  (Two separate path fills, nonzero rule.)
- **K**: rect (0,0,a,h); quad (a,0.5h)→(w−a,0)→(w,0)→(1.6a,0.55h); quad
  (a,0.5h)→(1.6a,0.45h)→(w,h)→(w−a,h).
- **S**: rects (0,0,w,a), (0,0,a,0.5h), (0,(h−a)/2,w,a), (w−a,0.5h,a,0.5h), (0,h−a,w,a).

Other letters the original routine knows (not needed here, listed for completeness of the
shared helper): A (triangle with a triangular counter, even-odd), L, C, H, V (two quads), I.
**Unknown letters draw nothing** in the original; our helper currently fills a full box for
unknown letters, which must not be hit for "WORKS" (add W, K, S).

## 4. WORKS band in the wall shaders (fills the gap left in M5 §4)

New wall uniforms: `uWorksTitleTex` (the atlas), `uWorksTitleProgress` (= lerped `wt`, set
each frame before `wall.update(t)`; 0 in kv). New varying: `vWorksTitleUv` (vec2).
Shader constants: `CELL_ASPECT = 2.909` (512/176), `COLS_ON_SCREEN = 6.0`.

### 4.1 Vertex (append after the existing M5 code, i.e. after the UV-shift has been added to `vScreenUv`)

```
// field coordinate, in units of screen height, centred
w      = vScreenUv − 0.5            // vScreenUv already includes the per-tile UV-shift glitch
w.x   *= uScreenAspectRatio         // undo aspect BEFORE rotating, so letters are not sheared
w      = rowVec(w) * mat2(cos a, sin a, −sin a, cos a),  a = −0.05
         // i.e. w' = (w.x·cos a + w.y·sin a,  −w.x·sin a + w.y·cos a)
cellW  = uScreenAspectRatio / COLS_ON_SCREEN
cellH  = cellW / CELL_ASPECT
w     /= vec2(4·cellW, 4·cellH)     // one whole atlas (4×4 cells) per unit
w.x   += uWorksTitleProgress · 0.12 // slow sideways drift (0.48 of a cell over the runway)
vWorksTitleUv = w + 0.5
```

Consequences: the field is tied to the same "flat half-size projection" coordinate as the
wall patterns (M5 §4.3), not to the fragment's own screen position, so it bends with the
cylinder; the words are rotated by 0.05 rad (≈ 2.9°, clockwise on screen, rows falling
slightly to the right); repeat wrapping tiles the atlas endlessly; each row of words cycles
through the 4 styles of one atlas row, and successive rows cycle the 4 atlas rows (top of
canvas = top of the atlas tile on screen, because of flipY). Tiles hit by the UV-shift glitch
shift their WORKS words with them. As `p` grows the words drift left (sample point moves
right).

Derived size (1024×768, near the screen centre): one 512 px cell ≈ 225 px on screen (≈ 0.44
screen px per atlas px), so a typical word's ink is ≈ 165 px wide; about 3 to 4 words per
row across the screen and 6 to 7 rows visible. On a 375×812 phone the cell width scales with
the aspect (`aspect/6`), so words are much smaller (≈ 100–110 px), ≈ 3 per row and ≈ 15 rows.
These are estimates from the formulas and screenshots, not measured pixels.

### 4.2 Fragment (the parts M5 already lists as placeholders, now exact)

```
p        = uWorksTitleProgress
bandVis  = smoothstep(0.1, 0.3, p) · (1 − smoothstep(0.9, 1.0, p))
           // the original writes smoothstep(1.0, 0.9, p); reversed edges are undefined in
           // GLSL, so use the 1 − smoothstep form, identical on real GPUs

// 1. pattern dims while the band shows
o.rgb  = pattern (M5)
o.rgb *= 1 − 0.5·bandVis
o.rgb *= 1 − vBlackOut

// 2. XERO tile lettering fades out while the band shows
o.rgb += logoMask · 0.2 · (1 − bandVis)

// 3. the band value
band = vec3(texture(uWorksTitleTex, vWorksTitleUv).a) · bandVis   // alpha = per-style weight

// 4. works art mix (M7; vDisplayWorks = 0 throughout works_intro)

// 5. finishing order — band is added AFTER the per-tile falloff and BEFORE the dot matrix
o.rgb *= smoothstep(1.9, 0.1, length(vUv − 0.5))        // per-tile falloff (not applied to band)
o.rgb += band · 0.45
o.rgb *= mix(dots, 1, 0.6) · 0.9                         // dot matrix (M5)
o.rgb *= smoothstep(0.55, 0.05, length(vGlobalUv − 0.5)) // wall vignette
o.rgb *= vSideFace
o.rgb *= 1 + min(vEmitSide · 2.2, 1.4)                   // cursor wake brightens words too
o.rgb += (1 − vSideFace) · 0.9 · vEmitSide · (0.08 + vDisplayWorks)
o.rgb *= 0.5
alpha = 1
```

Peak band brightness at the wall centre ≈ `alpha_style · 0.45 · 0.9 · 0.5 ≈ 0.2 · alpha`,
×1.3 in the final pass (M4) ≈ 0.26 → mid-grey words, below the bloom threshold, up to ×2.4
inside the cursor wake. Through the glass X they appear ≈ 2× brighter (glass shader, M5
§6.5), with the 8-tap chromatic fringes. Blackout tiles keep their words (band is added
after the blackout multiply, and the tile falloff does not touch it).

### 4.3 What does not change with `p`

Checked in the stage's frame function: `worksTitle` is used **only** for the wall uniform.
The camera, grid, wordmark, glass X material, mix pass, bloom and final pass have no
`worksTitle` input. The camera, wordmark and glass X change only through the section switch
(§5).

## 5. Section switch kv → works_intro (3D)

All from M5 §2 and §6.6, triggered by `changeSection('works_intro')`:

- `kvZoom` 1 → 0 over 1 s (default animator ease): camera z 9.5 → 10, fov base−4 → base.
  Camera pointer follow stays 1.
- `wordmark2D` alpha 1 → 0 over 0.5 s (bright XERO plane disappears).
- Glass X section `works_intro`: intensity 1, baseSpeed 0.5, returnForce 0.4,
  scrollSpin 0.001, hoverMult 0.2. Behaviour:
  - `worksRotate` eases toward 1 at `min(1, 3·dt)` per frame (≈ 1 s).
  - Continuous spin about the parent Y axis: `−0.5·worksRotate` rad/s (premultiplied), plus
    `−0.001 · lenisVel` rad per frame (lenisVel = lerped Lenis velocity clamped ±30, rate
    0.5). Scrolling down (positive velocity) spins it faster in the same direction.
  - Return to upright: slerp toward identity by `min(1, dt · 0.4 · (1 − 0.8·worksRotate))`
    = `0.08·dt` once worksRotate = 1, too weak to stop the spin, so it rotates
    continuously with a slight wobble back toward facing the camera.
  - Hover impulse ×0.2 and pitch impulse further ×(1 − 0.7·worksRotate) = 0.3.
  - Dive/split 0; vision/service tilts 0. Position (0, −0.15, 0), scale 4 × 3, unchanged.
- On `works` (p = 1) the X switches to returnForce 0.1 (M7); same spin.
- Scrolling back above 100 px reverses: kvZoom → 1, wordmark → 1, X section kv (spin stops,
  returns upright at `2·dt`).

Not M6 scope but active in this section (cross-references): rail item **DEMAND** is the
active one in `works_intro` (rail group kv = [works_intro], M2); the binary-trail canvas is
enabled in kv and works_intro (M11); news HUD and scroll hint are hidden (M5).

## 6. HTML layers

### 6.1 Behaviour (main loop, every animation frame, raw `p`)

```
win(p, inStart, inLen, outStart, outLen) =
    min(1, max(0, p − inStart) / inLen) · max(0, 1 − max(0, p − outStart) / outLen)

hero.style.opacity   = win(p, 0,    0.08, 0.34, 0.10)
stakes.style.opacity = win(p, 0.52, 0.08, 0.86, 0.14)
each: toggle the `inert` attribute on when its opacity < 0.05
```

Linear ramps, no easing (Lenis smoothing gives the feel). Hero: 0 at p 0, 1 at 0.08 to
0.34, 0 from 0.44. Stakes: 0 to 0.52, 1 at 0.60 to 0.86, 0 at 1.0. Opacity is written as
`String(number)` (e.g. "0.5375"). At kv (p = 0) both are 0 and inert.

Served state: neither element has `inert` or an inline style; the CSS opacity 0 hides them
until the loop runs. No other script touches these layers.

### 6.2 Placement in the DOM

Inside `.content-wrap`, after `.rail` and before `.news-hud`, in this order (M5 §9 puts the
hero layer first already): `.hero-layer`, `.stakes-layer`, `.news-hud`, `.kv-intro`,
`.scroll-hint`. Our `index.html` currently has a placeholder `.hero__cta` with other text at
line ~654: replace it with this markup.

### 6.3 Markup (copy is content, reproduce exactly; note the curly apostrophe in "They’ll" and "that’s")

```html
<div class="hero-layer" aria-label="Introduction">
  <div class="hero__inner">
    <h1 class="hero__claim">
      <span>Web design and SEO</span>
      <span>for South African businesses</span>
    </h1>
    <p class="hero__sub">For South African service businesses: websites that turn visitors into enquiries, and SEO that gets you found on Google and in AI answers. Ads for leads sooner.</p>
    <ul class="hero__services">
      <li>WEB DEVELOPMENT</li>
      <li>SEARCH &amp; AI VISIBILITY</li>
      <li>LEAD SYSTEMS</li>
    </ul>
    <p class="hero__define">Position zero is the answer above the answers: the snippet Google reads out, the source ChatGPT names.</p>
    <a class="hero__cta" href="/packages">Your website built free: see the packages</a>
  </div>
</div>

<div class="stakes-layer">
  <div class="stakes__inner">
    <span class="stakes__line">Right now, someone within 16 km of you is searching for exactly what you do.</span>
    <span class="stakes__line">They’ll call whoever looks like the answer.</span>
    <span class="stakes__line">Today that’s an ad, a map pin, and increasingly a sentence an AI wrote about your competitor.</span>
    <span class="stakes__kicker">POSITION ZERO IS WHERE THAT DECISION GETS MADE</span>
  </div>
</div>
```

The services and kicker are upper case in the source text (no `text-transform`). The CTA
links to the main site's `/packages` (same product decision as the M5 links). This H1 is the
page's only `h1`.

### 6.4 CSS, base (desktop)

Tokens: `--bg #05070A`, `--fg #F2F5F7`, `--signal #2EE6FF`, `--heat #FF6A1F`,
`--ink-05 #D6DDE3`, `--ink-15 #A3AEB8`, `--ink-40 #4E5A65`; `--display` Archivo,
`--text` Inter, `--mono` IBM Plex Mono (stacks as in `tokens.css`). Body text colour `--fg`,
Inter 16 px; `h1`, `p`, `ul` margins/padding 0 and `list-style: none` from the base reset;
links not underlined.

```
.hero-layer, .stakes-layer: position fixed; inset 0; z-index 21; pointer-events none; opacity 0
.hero-layer a: pointer-events auto

.hero__inner: position absolute; left 5vw; bottom 22vh; width min(58ch, 52vw)
.hero__inner::before: content ""; position absolute; inset −48px −80px −40px −5vw; z-index −1;
    background radial-gradient(115% 105% at 0% 50%,
        rgba(5,7,10,.95), rgba(5,7,10,.88) 44%, rgba(5,7,10,0) 80%)
.hero__claim: --display 700; font-size clamp(34px, 4.4vw, 68px); line-height 1.02;
    letter-spacing −0.02em; margin-bottom 22px; text-shadow 0 2px 30px rgba(5,7,10,.75)
.hero__claim span: display block; last span colour --signal (first inherits --fg)
.hero__sub: --text 15px / 1.7; colour --ink-05; max-width 46ch; margin-bottom 26px;
    text-shadow 0 1px 16px rgba(5,7,10,.9)
.hero__services: display flex; flex-wrap wrap; gap 26px; margin-bottom 26px
.hero__services li: --mono 10px; letter-spacing 0.22em; colour --ink-05; padding-top 10px;
    border-top 1px solid --ink-40; li 1 border colour --heat; li 2 --signal; li 3 stays --ink-40
.hero__define: --text 13px / 1.7; colour --ink-15; max-width 44ch; margin-bottom 28px
.hero__cta: display inline-block; background --heat; colour --bg; --mono 12px (weight 400,
    line-height normal); letter-spacing 0.16em; padding 14px 26px; border-radius 999px;
    transition background .3s, color .3s; hover: background --fg, colour --bg

.stakes__inner: position absolute; left 5vw; top 30vh; width min(34ch, 32vw)
.stakes__inner::before: content ""; position absolute; inset −44px −110px −40px −5vw; z-index −1;
    background radial-gradient(125% 115% at 0% 50%,
        rgba(5,7,10,.97), rgba(5,7,10,.92) 52%, rgba(5,7,10,0) 88%)
.stakes__line: display block; --display 600; font-size clamp(21px, 2.1vw, 33px); line-height 1.3;
    letter-spacing −0.015em; margin-bottom 18px; text-shadow 0 2px 26px rgba(5,7,10,.8);
    line 1 colour --fg; lines 2 and 3 colour --ink-05
.stakes__kicker: display block; margin-top 34px; padding-top 14px; border-top 1px solid --signal;
    --mono 10px; letter-spacing 0.22em; colour --signal
```

Media queries (in source order):

- `(min-width: 769px) and (max-height: 820px)`: `.hero__inner { bottom: 12vh }` — active
  at 1024×768, not at 1440×900.
- `(max-width: 768px)`: see §6.6.
- No-3D fallback, `body:is(.no-3d, :not(.js-enabled))`: both layers `position: relative;
  inset: auto; opacity: 1; pointer-events: auto; overflow: visible; padding: 9vh 5vw`
  (hero layer `padding-top: 15vh`); `.hero__inner`, `.stakes__inner` `position: static;
  inset: auto; transform: none; opacity: 1; width: auto; max-width: 68ch`; their `::before`
  hidden. The main loop never starts in that path, so no inline opacity is written.

### 6.5 Measured boxes, 1024×768 (viewport incl. scrollbar; vw = 10.24 px)

| Element            | x    | y     | w     | h     | Notes                                          |
| ------------------ | ---- | ----- | ----- | ----- | ---------------------------------------------- |
| `.hero__inner`     | 51.2 | 247.6 | 532.5 | 428.2 | width = 52vw; bottom edge 675.8 = 12vh up      |
| `.hero__claim`     | 51.2 | 247.6 | 532.5 | 137.9 | 45.06 px, lh 45.96; 3 lines (span 2 wraps to two) |
| `.hero__sub`       | 51.2 | 407.5 | 445.4 | 76.5  | 3 lines × 25.5                                 |
| `.hero__services`  | 51.2 | 510   | 532.5 | 24    | li widths 123 / 180.4 / 98.4 at x 51.2 / 200.2 / 406.6 |
| `.hero__define`    | 51.2 | 560   | 369.2 | 44.2  | 2 lines × 22.1                                 |
| `.hero__cta`       | 51.2 | 632.2 | 425.9 | 43.7  | one line                                       |
| `.stakes__inner`   | 51.2 | 230.4 | 327.7 | 334.6 | width = 32vw; top = 30vh                       |
| `.stakes__line` 1  | 51.2 | 230.4 | 327.7 | 83.9  | 21.5 px (clamp min wins: 2.1vw = 21.5), 3 lines × 27.96 |
| `.stakes__line` 2  | 51.2 | 332.3 | 327.7 | 55.9  | 2 lines                                        |
| `.stakes__line` 3  | 51.2 | 406.2 | 327.7 | 83.9  | 3 lines                                        |
| `.stakes__kicker`  | 51.2 | 524   | 327.7 | 41    | wraps to 2 lines                               |

At 1440×900: claim 63.4 px, stakes lines 30.2 px, hero bottom 22vh (198 px).

### 6.6 Phone (≤ 768 px) rules and 375×812 boxes

Rules (all inside `(max-width: 768px)`, later ones win):

- `.hero__inner { left: 6vw; bottom: 14vh; width: 88vw }` (its `::before` keeps the desktop
  radial backdrop; inset resolves to −48 −80 −40 −18.75 px).
- `.hero__services { gap: 10px 14px }` (an earlier `gap: 16px` in the same width range is
  overridden); `li { font-size: 13px; letter-spacing: 0.06em }`.
- `.hero__define { font-size: 15px }`.
- `.hero__cta { font-size: 14px; letter-spacing: 0.08em }`.
- `.stakes__inner { left: 6vw; top: 26vh; width: 88vw }`; `::before` becomes
  `inset: −52px −12vw −46px` with a vertical band
  `linear-gradient(rgba(5,7,10,0), rgba(5,7,10,.88) 16%, rgba(5,7,10,.93) 42%,
  rgba(5,7,10,.93) 62%, rgba(5,7,10,.88) 84%, rgba(5,7,10,0))` (shared rule with the works,
  service and outro panels).
- `.stakes__kicker { font-size: 13px; letter-spacing: 0.14em; line-height: 1.5 }`.
- `(max-width: 768px) and (max-height: 760px)`: `.hero__inner bottom 11vh`; claim 30 px,
  margin-bottom 14 px; sub 14 px / 1.6, margin-bottom 16 px; services margin-bottom 16 px;
  define line-height 1.6, margin-bottom 16 px.
- `(max-width: 768px) and (max-height: 600px)`: claim 26 px; `.hero__define { display: none }`.

Measured at 375×812 (no scrollbar):

| Element            | x    | y     | w     | h     | Notes                                       |
| ------------------ | ---- | ----- | ----- | ----- | ------------------------------------------- |
| `.hero__inner`     | 22.5 | 183.1 | 330   | 515.2 | bottom edge 698.3 = 14vh up                 |
| `.hero__claim`     | 22.5 | 183.1 | 330   | 104   | 34 px (clamp min), 3 lines                  |
| `.hero__sub`       | 22.5 | 309.2 | 330   | 102   | 15 px, 4 lines                              |
| `.hero__services`  | 22.5 | 437.2 | 330   | 66    | 2 rows: li 1 alone (128.7 w); li 2 (188.8) and li 3 (103, x 225.3) at y 475.2 |
| `.hero__define`    | 22.5 | 529.2 | 330   | 76.5  | 15 px, 3 lines                              |
| `.hero__cta`       | 22.5 | 633.7 | 330   | 64.7  | wraps to 2 lines ("…see / the packages")    |
| `.stakes__inner`   | 22.5 | 211.1 | 330   | 342.4 | top 26vh                                    |
| `.stakes__line` 1/2/3 | 22.5 | 211.1 / 311 / 383.6 | 330 | 81.9 / 54.6 / 81.9 | 21 px, lh 27.3 |
| `.stakes__kicker`  | 22.5 | 499.5 | 330   | 54    | 13 px, lh 19.5, 2 lines                     |

## 7. What differs on phone

- Layout per §6.6: copy blocks span 88vw from 6vw; hero sits 14vh from the bottom (over the
  lower half of the X), stakes start at 26vh with a vertical fade band instead of the radial
  backdrop; larger mono text (services 13 px, kicker 13 px, CTA 14 px, define 15 px); CTA
  wraps to two lines.
- Runway is still 260vh of the phone's height (2111 px at 812).
- 3D is identical code. Because `cellW = aspect/6`, the WORKS words are much smaller on a
  portrait screen and many more rows show; the wider phone fov makes the cylinder curve
  more. The X fills ≈ 85 % of the width (M5 §10) and spins the same way.
- Hover impulse on the X needs a touch drag (M5).

## 8. Build map (suggested, our code)

- `src/gl/textures/lettering.ts`: add W, K, S shapes; make unknown letters draw nothing.
- New `src/gl/textures/works-atlas.ts`: style table, cell drawing, font-load redraw.
- `src/gl/hero/wall.ts`: atlas + progress uniforms, `vWorksTitleUv`, band terms (§4);
  `setWorksTitleProgress(v)`; the stage feeds `lerper('worksTitle', scroll.worksTitle, 0.3)`.
- Glass X `works_intro` row already exists in `glass-x.ts`.
- New `src/ui/works-intro.ts` (or extend `kv.ts`): the two opacity windows + `inert`.
- New `src/styles/works-intro.css`; markup in `index.html`.

## 9. Verification checklist

1. Runway height = 2.6 × innerHeight (1996.8 at 768; 2111.2 at 812); `p` = 0 at scrollY 100,
   1 at 100 + 2.6vh.
2. Motion probe (raw `p` steps of 0.01): hero opacity = `win(p,0,.08,.34,.1)`, stakes =
   `win(p,.52,.08,.86,.14)` within ±0.05; e.g. p 0.04 → hero 0.5; p 0.39 → hero 0.5;
   p 0.56 → stakes 0.5; p 0.93 → stakes 0.5; p 0.47 → both 0.
3. `inert` present exactly when opacity < 0.05; CTA not focusable/clickable while hidden.
4. DOM text diff of both layers equals §6.3 (incl. curly apostrophes, `&amp;`).
5. 1024×768 boxes within ±1 px of §6.5; 375×812 boxes within ±1 px of §6.6 (fonts loaded).
6. Atlas: a debug dump of the canvas shows 4×4 "WORKS" in the listed styles; blocky cells
   2, 9, 15 cut at both ends; cell 11 overlaps cell 10; cell 12 cut at the left edge.
   Redraw happens after fonts load (no fallback-font words remain after load).
7. WebGL at p 0 (just after kv): no WORKS words; at p ≥ 0.3 (after lerp settles): word
   field visible, wall noise dimmed to half, small XERO tile glyphs gone; at p 0.95 words
   fading, at p 1 gone. Words tilt ≈ 3° and drift left slowly while scrolling; words
   brighten under the cursor wake and look brighter and fringed through the glass X.
8. X: upright and still in kv; spinning ≈ 0.5 rad/s (one turn ≈ 12.6 s) within ~1 s of
   entering works_intro, faster while scrolling down; XERO wordmark gone in 0.5 s; camera
   eases back over 1 s. Scrolling back to the top stops the spin and the X returns upright.
9. 1440×900: hero bottom at 22vh; 1024×768: 12vh.
10. `body.no-3d`: both layers in normal flow, fully visible, no backdrops.

## 10. UNKNOWN

- **Exact on-screen size of the WORKS words**: derived from the shader math and screenshots
  (§4.1), not measured pixel by pixel; it also depends on the camera state at the last
  resize (uScale, M5 §4.2). Compare by eye.
- **Pixel appearance of text styles on other machines**: the atlas uses the canvas
  `letterSpacing` property (Chromium, Safari 17+, not older Firefox). In browsers without it
  the tracked styles render untracked. How the original looks there was not checked; we
  match Chromium.
- **Live timing** (lerp feel, spin speed on device) was read from code; the pane was hidden
  for most of the session, so frame-accurate probes were not recorded.
- **The `58ch` / `34ch` limits** never bind at the measured sizes (52vw and 32vw win); at
  very wide screens the ch limit would bind, its exact pixel value depends on Inter's `0`
  width (not measured).
- Tablet (768–1024) and short-landscape layouts beyond the listed media queries were not
  captured (M13).
