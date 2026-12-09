# M7 spec: works gallery (7 projects, curved panels, works art on the wall)

Read from the original's running page, its served HTML, its CSS rules and its shipped bundle
(device browser, 8 Dec 2026) at 1024×768 desktop and 375×812 phone emulation. Numbers are
the original's; the code that implements them is ours. Builds on M2 (runways, snap), M4
(stage, lerper, animator, post chain), M5 (wall, glass X) and M6 (WORKS band). Nothing there
is redefined except the parts M5 §4 left marked "M7".

## 1. What M7 is

| Piece                         | Kind                                                        | Driven by                                   |
| ----------------------------- | ----------------------------------------------------------- | ------------------------------------------- |
| `works` runway                | `section` with 7 empty `div`s of **90lvh** each (630lvh)    | defines `worksProgress` and item triggers (§2) |
| Works data                    | 7 records: title, sub, palette, image URL (§3)              | shared by media loader, panels, wall        |
| Media loader                  | per project a 1024×576 canvas texture + 64×36 blurred copy  | procedural art at once, photo when loaded (§4) |
| **Thumbs**: 7 curved panels   | separate `thumbsScene`, composited over everything (§5)     | lerped, magnet-snapped index `c`            |
| **Works art on the wall**     | extra terms in the M5 wall shaders (§6)                     | lerped `worksProgress`                      |
| `.works-layer`                | fixed HTML: 7 `article.works-item` + "SELECTED WORK" link   | section (visible) and item triggers (§7, §8) |
| Glass X                       | M5 glass X, `works` motion row                              | section change (§9)                         |

Reference frames (1024×768, at a snap stop, e.g. stop 3 / Cajee Botes):

- Dark tile wall now washed with a blurry, saturated glow of the current project's
  screenshot (purple/pink for Cajee Botes), dot-matrix and vignette as in M5, faint grid.
- One big **curved 16:9 panel** (≈ 65 % of the width, ≈ 50 % of the height) in the centre,
  showing the project screenshot with a slight barrel/lens warp, darker corners and RGB
  fringes at the edges; its silhouette bows (centre toward the viewer, edges back).
  Partly visible neighbours sit at the far left (above) and far right (below), turned
  toward the centre.
- The glass X still spins about its vertical axis behind the panel; it shows around the
  panel edges only, because panels are drawn on top of the whole scene.
- Top-left: "SELECTED WORK ↗" link; under it the result (orange bar, big bold words +
  small mono caps), the project name, a 2-line description and 3 outlined tag chips.
- Rail shows PROOF active.

## 2. Scroll, progress, sections, snap

### 2.1 Runway markup

```html
<section class="runway runway--works" data-top-section="works">
  <div class="works-scroll">
    <div class="works-scroll__item" data-work="0"></div>
    … data-work="1" … "6"
  </div>
</section>
```

- `.runway--works { min-height: 0 }`, `.works-scroll__item { height: 90lvh }` → runway height
  = 7 × 90lvh = **6.3 vh** (4838.4 px at 768 tall; 5115.6 at 812). Runway top
  (`T`) = kv (`100svh` + 100 px) + works-intro (260lvh): **2864.8** at 1024×768, **3023.2**
  at 375×812.
- Our build currently sizes the runway as `calc(var(--works-count, 7) * 90vh)` on an empty
  div. Either is fine on desktop; the original uses **lvh** (no change when a phone toolbar
  hides). Use 7 item children (we need them for §2.4) or compute the item bounds from the
  runway; the result must be identical.
- No-3D: `.works-scroll { display: none }`.

### 2.2 `worksProgress` (raw `P`)

ScrollTrigger on the runway, start `"top bottom"`, end `"bottom top"`:

```
P = clamp((scrollY − (T − vh)) / (6.3·vh + vh), 0, 1)        // span 7.3 vh
```

1024×768: `scrollY = 2096.8 + P·5606.4`. 375×812: `scrollY = 2211.2 + P·5927.6`.
`P` is raw; the stage lerps it (§5.1, §6.1). The DOM uses only the item triggers.

### 2.3 Sections

- `works` is entered (`onEnter` / `onEnterBack`) by a trigger from `"top bottom"` to
  `"bottom bottom"` of the runway, i.e. at `P = 0` (scrollY = T − vh; same point where M6's
  `p` reaches 1). `works_outro` is entered when the works-outro runway top reaches the
  viewport bottom: scrollY = T + 6.3vh − vh = T + 5.3vh, `P = 6.3/7.3 = 0.8630` (the same
  point as snap stop 6).
- Body `data-section` = `works` / `works_outro`. Rail = PROOF (M2).
- On section change (main setup):
  `worksLayer.setVisible(section === 'works' || section === 'works_outro')` — the layer
  stays visible through the **whole works outro** (140lvh) and hides at `mission_in`.

### 2.4 Item triggers (which project the HTML shows)

One trigger per `.works-scroll__item` d (0…6), start `"top center"`, end `"bottom center"`:
the item is "entered" while the viewport's vertical centre lies inside it. Callbacks:
`onEnter` and `onEnterBack` → `onItem('works', d, true)`; `onLeave` / `onLeaveBack` →
`onItem('works', d, false)`. The main setup subscribes:

```
onItem('works', (d, entered) => { if (entered) worksLayer.show(d) })   // leave events ignored
```

So `current` changes only when the centre line enters an item; above item 0 and below
item 6 the last value is kept. Item d spans the centre for

```
scrollY ∈ [T + (0.9d − 0.5)·vh,  T + (0.9d + 0.4)·vh)
P       ∈ [(0.9d + 0.5)/7.3,     (0.9d + 1.4)/7.3)
```

| d | Project            | P enter | P leave | scrollY enter 1024×768 | scrollY enter 375×812 |
| - | ------------------ | ------- | ------- | ---------------------- | --------------------- |
| 0 | Cognexa            | 0.0685  | 0.1918  | 2480.8                 | 2617.2                |
| 1 | Tiny Homes SA      | 0.1918  | 0.3151  | 3172.0                 | 3348.0                |
| 2 | Otaku Kulture      | 0.3151  | 0.4384  | 3863.2                 | 4078.8                |
| 3 | Cajee Botes        | 0.4384  | 0.5616  | 4554.4                 | 4809.6                |
| 4 | Vital Socks        | 0.5616  | 0.6849  | 5245.6                 | 5540.4                |
| 5 | Austek Engineering | 0.6849  | 0.8082  | 5936.8                 | 6271.2                |
| 6 | Peak Leads         | 0.8082  | 0.9315  | 6628.0                 | 7002.0                |

Consequences: on the first pass, from `P = 0` to `0.0685` (the first half screen of the
section) the layer is visible but **no item** is shown (current = −1; only "SELECTED WORK").
Scrolling back up past `P = 0` hides the layer (section works_intro) with item 0 still
current; coming back down, `show(0)` is a no-op and item 0 is already at opacity 1, so it
fades in with the layer. Item 6 stays current through the free zone and the works outro.
A jump (e.g. anchor, reload mid-page) ends with the item containing the centre line.

### 2.5 Snap (as M2, restated with the numbers M7 needs)

ScrollTrigger snap on the runway from `"top top"` to `"bottom bottom"` (scrollY T … T +
5.3vh), `snapTo: 1/6` (7 stops), duration 1, not directional (M2: glide ≈ 0.5 s after
input stops). Stop k at `scrollY = T + k · (5.3/6) vh = T + 0.88333·k·vh`.

| Stop k | P      | 8·P   | magnet index `l` (§5.1) | scrollY 1024×768 | scrollY 375×812 | HTML item / panel / wall art |
| ------ | ------ | ----- | ----------------------- | ---------------- | --------------- | ---------------------------- |
| 0      | 0.1370 | 1.096 | 1.038                   | 2864.8           | 3023.2          | 0                            |
| 1      | 0.2580 | 2.064 | 2.026                   | 3543.2           | 3740.5          | 1                            |
| 2      | 0.3790 | 3.032 | 3.013                   | 4221.6           | 4457.7          | 2                            |
| 3      | 0.5000 | 4.000 | 4.000                   | 4900.0           | 5175.0          | 3                            |
| 4      | 0.6210 | 4.968 | 4.987                   | 5578.4           | 5892.3          | 4                            |
| 5      | 0.7420 | 5.936 | 5.974                   | 6256.8           | 6609.5          | 5                            |
| 6      | 0.8630 | 6.904 | 6.962                   | 6935.2           | 7326.8          | 6                            |

(Verified live: a programmatic scroll to 5240 at 1024×768 glided to 5578, item 4 current.)

### 2.6 Active project at every 5 % of `P` (scrolling down from the top, first visit)

"Panel" = panel nearest the centre = `round(l) − 1` clamped 0…6 (`l` §5.1, settled);
"wall t1/t2/page" = §6.2 with `f = 8P` settled.

| P    | scrollY 1024×768 | HTML current | l     | panel | wall t1 / t2 / page |
| ---- | ---------------- | ------------ | ----- | ----- | ------------------- |
| 0.00 | 2096.8           | −1 (none)    | 0.000 | none  | – / 0 / 0.00 (off)  |
| 0.05 | 2377.1           | −1 (none)    | 0.160 | 0 (fading in) | – / 0 / 0.40 |
| 0.10 | 2657.4           | 0            | 0.920 | 0     | – / 0 / 0.80        |
| 0.15 | 2937.8           | 0            | 1.080 | 0     | 0 / 1 / 0.20        |
| 0.20 | 3218.1           | 1            | 1.840 | 1     | 0 / 1 / 0.60        |
| 0.25 | 3498.4           | 1            | 2.000 | 1     | 1 / 2 / 0.00        |
| 0.30 | 3778.7           | 1            | 2.160 | 1     | 1 / 2 / 0.40        |
| 0.35 | 4059.0           | 2            | 2.920 | 2     | 1 / 2 / 0.80        |
| 0.40 | 4339.4           | 2            | 3.080 | 2     | 2 / 3 / 0.20        |
| 0.45 | 4619.7           | 3            | 3.840 | 3     | 2 / 3 / 0.60        |
| 0.50 | 4900.0           | 3            | 4.000 | 3     | 3 / 4 / 0.00        |
| 0.55 | 5180.3           | 3            | 4.160 | 3     | 3 / 4 / 0.40        |
| 0.60 | 5460.6           | 4            | 4.920 | 4     | 3 / 4 / 0.80        |
| 0.65 | 5741.0           | 4            | 5.080 | 4     | 4 / 5 / 0.20        |
| 0.70 | 6021.3           | 5            | 5.840 | 5     | 4 / 5 / 0.60        |
| 0.75 | 6301.6           | 5            | 6.000 | 5     | 5 / 6 / 0.00        |
| 0.80 | 6581.9           | 5            | 6.160 | 5     | 5 / 6 / 0.40        |
| 0.85 | 6862.2           | 6            | 6.920 | 6     | 5 / 6 / 0.80        |
| 0.90 | 7142.6           | 6            | 7.080 | 6     | 6 / 6 / 0.20 (art fading) |
| 0.95 | 7422.9           | 6            | 7.840 | 6 (fading out) | 6 / 6 / 0.60 (fading) |
| 1.00 | 7703.2           | 6            | 8.000 | none  | off                 |

(phone 375×812: scrollY = 2211.2 + P·5927.6.) Wall t2 is the "incoming" art, wiped in from
the left as `page` grows (§6.3); at a snap stop the screen shows project k.

## 3. Works data

Order **must** match the DOM items (the served HTML comment says so). Palettes are
`[light, mid, dark]` hex.

| # | title (canvas art)   | sub (canvas art)               | palette                         | image URL                            |
| - | -------------------- | ------------------------------ | ------------------------------- | ------------------------------------ |
| 0 | `COGNEXA`            | `AI SYSTEMS + AUTOMATION`      | `#2EE6FF`, `#0E5C77`, `#05070A` | `/img/works/cognexa.jpg`             |
| 1 | `TINY HOMES SA`      | `CONFIGURATOR + PAID SEARCH`   | `#FF6A1F`, `#7A2E0C`, `#05070A` | `/img/works/kv-01.jpg?v=20261030`    |
| 2 | `OTAKU KULTURE`      | `ANIME + CAR CULTURE MERCH`    | `#2EE6FF`, `#0E5C77`, `#05070A` | `/img/works/otaku-kulture.jpg`       |
| 3 | `CAJEE BOTES`        | `BOOKINGS + LOCAL SEARCH`      | `#2EE6FF`, `#0E5C77`, `#05070A` | `/img/works/cajee-botes.jpg`         |
| 4 | `VITAL SOCKS`        | `CUSTOM SHOPIFY + SEO`         | `#2EE6FF`, `#0E5C77`, `#05070A` | `/img/works/vital-socks.jpg`         |
| 5 | `AUSTEK ENGINEERING` | `INDUSTRIAL SITE + LOCAL SEO`  | `#FF6A1F`, `#7A2E0C`, `#05070A` | `/img/works/austek-engineering.jpg`  |
| 6 | `PEAK LEADS`         | `3D SITE + SEO`                | `#2EE6FF`, `#0E5C77`, `#05070A` | `/img/works/peak-leads.jpg`          |

URLs are site-root relative (a helper prefixes `/` and collapses double slashes). The same
loader also builds 3 service items (M10; seeds 100–102), not specified here.

### 3.1 The images (client assets; we will likely use stand-ins)

| # | URL                                 | natural   | aspect | bytes   | shows |
| - | ----------------------------------- | --------- | ------ | ------- | ----- |
| 0 | `/img/works/cognexa.jpg`            | 1600×900  | 16:9   | 81,400  | Dark navy site hero, centred headline "AI business automation for South African companies" (blue accent), particle-dot globe behind, small nav and blue button. |
| 1 | `/img/works/kv-01.jpg?v=20261030`   | 1024×576  | 16:9   | 78,608  | Tiny Homes SA hero: dusk photo of a modern modular home with deck, fire pit and pool; serif headline "Prefab houses and modular tiny homes for South Africa", orange CTA. |
| 2 | `/img/works/otaku-kulture.jpg`      | 1600×900  | 16:9   | 169,972 | Otaku Kulture store: black/teal banner "WELCOME TO OTAKU KULTURE" with an anime swordswoman and cherry blossoms, "Shop Categories" row below. |
| 3 | `/img/works/cajee-botes.jpg`        | 1600×900  | 16:9   | 88,820  | Cajee Botes: pink/lilac marbled background, a robotic hand reaching to a human hand, "Orthotics, Prosthetics & Medical Compression Specialists". |
| 4 | `/img/works/vital-socks.jpg`        | 1600×900  | 16:9   | 62,720  | Vital Socks shop: bright blue hero, giant white "VITAL", cherry-print compression sock centre with four smaller socks, "SHOP THIS PAIR". |
| 5 | `/img/works/austek-engineering.jpg` | 1600×900  | 16:9   | 74,852  | Austek: dark navy hero "Welds that hold." with blue CTA, photo of a welder with sparks on the right. |
| 6 | `/img/works/peak-leads.jpg`         | 1600×900  | 16:9   | 76,960  | Peak Leads: dark site section "SEO and AI SEO that get you found, then quoted." with a big "02" and a rising particle bar chart on the left. |

Every image is drawn into a **1024×576** canvas (cover-fit, §4.2), so stand-ins only need to
be 16:9; the wall uses a 64×36 blurred copy (colour glow only).

## 4. Media loader (`gT` → our `WorksMedia`)

Built once in the stage constructor (before the wall and thumbs, which read it).

### 4.1 Per project i (0…6)

1. Canvas **1024 × 576**; paint the procedural art `drawWorkArt(ctx, 1024, 576, item, seed = i,
   time = 0)` (§4.3).
2. `tex` = `CanvasTexture(canvas)`: colour space **sRGB**, wrapS = wrapT =
   **MirroredRepeat**, anisotropy 4, default filters (mipmapped).
3. `blurTex`: a second canvas **64 × 36**, `drawImage(canvas, 0, 0, 64, 36)` (browser
   downscale = the blur); `CanvasTexture`, sRGB, **MirroredRepeat**, default filters.
4. `aspect = 1024/576 = 16/9` (constant: it is the canvas aspect, not the photo's).
5. `hasImage = false`.
6. Load the photo: `new Image()`, `crossOrigin = 'anonymous'`, `src = url`.
   - `onload`: `s = max(1024/w, 576/h)`; clear the canvas; draw the image at
     `((1024 − w·s)/2, (576 − h·s)/2, w·s, h·s)` (cover, centred); set `tex` wrapS/T to
     **ClampToEdge**, `needsUpdate`; redraw the 64×36 copy from the canvas, `needsUpdate`;
     `hasImage = true`.
   - `onerror`: `console.warn('[px] works art failed to load, keeping generated art:', url)`;
     keep the procedural art (MirroredRepeat stays).
7. Accessors: `workTexture(i)`, `workBlurTexture(i)`, `workAspect(i)` (16/9 if missing),
   `workHasImage(i)`, `count = 7`.

`media.update(t)` runs every frame but only re-paints **service** items without a photo
(every 0.12 s); works art is never re-painted. Dispose disposes both textures per item.

### 4.2 Seeded random `mulberry`-style LCG (`rng(seed)`)

```
state = uint32(seed · 2654435761 + 1013904223)
next() : state = uint32(state · 1664525 + 1013904223); return state / 4294967296
```

`uint32(x)` = the JS `x >>> 0` (exact for these magnitudes in double precision; or use
`Math.imul(state, 1664525) + 1013904223 >>> 0`, which gives the same low 32 bits). Calls
happen in exactly the order listed below; reproduce the order to get identical art.

### 4.3 Procedural art `drawWorkArt(ctx, W, H, item, seed, s = 0)` — exact

`[A, B, C] = item.pal`; `bright` = false for works. `R = rng(seed)`.

1. **Base**: linear gradient from (0,0) to (W,H): stop 0 `A`, 0.55 `B`, 1 `C`; fill the
   canvas.
2. **8 bands**, for f = 0…7:
   save; translate(`W·R()`, `H·R()`); rotate(`R()·π + s·0.1·(f odd ? 1 : −1)`);
   globalAlpha = `0.1 + R()·0.18` (bright: `0.08 + R()·0.1`);
   fill = (f odd) ? `#ffffff` : `#000000` (bright: always white);
   `h = W·(0.04 + R()·0.08)`; fillRect(−W, −h/2, 2W, h); restore.
   (Long thin stripes across the canvas: odd ones light, even ones dark.)
3. **12 triangles**, for f = 0…11:
   save; `x = W·R() + sin(s·0.7 + f)·14`; `y = H·R() + cos(s·0.5 + f·1.7)·10`; translate(x, y);
   rotate(`R()·π + s·0.15`); globalAlpha = `0.16 + R()·0.22`; fill `#ffffff`;
   `p = 22 + R()·90`; path (0, −p/2) → (p/2, p/2) → (−p/2, p/2), close, fill; restore.
   (With s = 0 the sin/cos offsets still apply: `sin(f)·14`, `cos(1.7f)·10`.)
4. **Text**: save; textAlign center; fill `#ffffff`; shadowColor `rgba(0,0,0,0.5)`,
   shadowBlur 26; font `700 ${round(H·0.18)}px "Archivo", "Helvetica Neue", sans-serif`
   (104 px) → fillText(title, W/2, H·0.52 = 299.52) (alphabetic baseline);
   globalAlpha 0.85; font `400 ${round(H·0.055)}px "IBM Plex Mono", monospace` (32 px) →
   fillText(sub, W/2, H·0.62 = 357.12); restore.
5. **Scanlines**: globalAlpha 1; fill `rgba(0,0,0,0.06)`; for y = 0, 4, 8, … < H:
   fillRect(0, y, W, 1.2).

Fonts: the art is painted at stage construction and never repainted for works, so it uses
whichever of Archivo / IBM Plex Mono is loaded at that moment (fallbacks otherwise). Our
build may wait for those two faces before painting (better) — note it as a deliberate
deviation if done.

## 5. Thumbs: the curved panels (`FT` → our `WorksPanels`)

### 5.1 Inputs (stage frame, see §10 for order)

```
o   = lerper.set('worksProgress', P, rate 1)          // smoothed P
a   = o · (count + 1)                                 // = 8·o
l   = round(a) − (round(a) − a) · 0.4                 // "magnet": 40 % of the residual
c   = lerper.set('worksIndex', l, rate 0.5)           // panel index, 1 = project 0 centred
vel = lerper.velocity('worksProgress') · 8            // (target − current) before this frame's step
thumbs.update(c, vel)
```

`round` is JS `Math.round` (half up). `l` has slope 0.4 near integers and jumps by 0.6 at
half-integers; the 0.5-rate lerp (time constant ≈ 0.2 s) turns that into a pull toward the
nearest panel while scrolling freely. Our `Lerper.velocity()` matches the original
(`target − current` taken before the step).

### 5.2 Geometry (one shared geometry)

- `BoxGeometry(7.9462, 4.4698, 0.1947, 56, 32, 1)` (16:9 face). Replace the uv of **every**
  vertex by planar coordinates over the bounding box:
  `u = (x − minX)/(maxX − minX)`, `v = (y − minY)/(maxY − minY)` (side faces get edge uvs).
- Material per panel: `ShaderMaterial`, **transparent**, side **Front**, **depthWrite
  false** (depth test on). Mesh `visible = false` initially; `userData.workIndex = i`.
- Group: position **(0, 0.05, 0)**, scale 1, the only child of `thumbsScene`; 7 meshes in
  project order.

### 5.3 Per-panel uniforms

| Uniform            | Value                                                          |
| ------------------ | -------------------------------------------------------------- |
| `uTex`             | `media.workTexture(i)` (the 1024×576 canvas texture, not blurred) |
| `uTexAspect`       | `media.workAspect(i)` = 16/9                                   |
| `uAlpha`           | per frame (§5.4)                                               |
| `uLoaded`          | 1 (never changed)                                              |
| `uScrollVelocity`  | `vel` (§5.1)                                                   |
| `uPhoto`           | `media.workHasImage(i) ? 1 : 0`, per frame                     |
| `uParallax`        | 0.055                                                          |

### 5.4 Layout per frame (`update(c, vel)`)

```
fadeIn  = min(1, c · 2)                 // whole set fades in over c 0 → 0.5
fadeOut = min(1, (count + 1 − c) · 2)   // and out over c 7.5 → 8
for i in 0..6:
    a     = i + 1 − c                   // 0 = centred; > 0 = upcoming (right, below)
    d     = |a|
    alpha = (1 − smoothstep(0.8, 2.5, d)) · fadeIn · fadeOut     // three MathUtils.smoothstep(x, min, max)
    mesh.visible = alpha > 0.004
    if visible:
        position   = (11·sin a,  −a,  5·cos a − 6)              // group adds y + 0.05
        rotation.y = 0.6 · a
        scale      = 0.9 + 0.2 · (1 − min(1, d))               // 1.1 centred, 0.9 at |a| ≥ 1
        uAlpha = alpha; uScrollVelocity = vel; uPhoto = hasImage(i)
```

Values: centred panel at (0, 0.05, −1), scale 1.1 (world 8.74 × 4.92). Neighbour at
a = ±1: (±9.26, ∓0.95, −3.30), turned ±34°, alpha ≈ 0.96. At |a| = 2: (±10.0, ∓1.95,
−8.08), alpha ≈ 0.21. Hidden beyond |a| ≈ 2.5. Upcoming projects wait to the right and
below and swing in; past ones leave to the left and up.

Render gate (stage): render `thumbsScene` into `rtThumbs` only while `0.05 < c < 7.95`;
otherwise clear it once and skip (our stage currently gates on "scene has children":
change it to this gate, exposed by the layer).

`pickAt` (raycast to a panel) exists in the original but is never called (no `onPick`), so
panels are **not clickable**. Do not implement.

### 5.5 Panel vertex shader

```
pos = position;  n = normal
pos.z *= 0.25                                   // sheet 0.0487 thick
// wrap onto a vertical cylinder, arc-length preserving
R = 21.1;  HALF_W = 3.9731
ang = pos.x / R;  ca = cos ang;  sa = sin ang
rr  = R + pos.z
pos = (sa·rr, pos.y, ca·rr − R)
pos.z += R·(1 − cos(HALF_W/R))·0.55             // = +0.2051, re-centre the bow depth
n   = (ca·n.x + sa·n.z, n.y, ca·n.z − sa·n.x)
mv  = modelView · vec4(pos, 1);  gl_Position = projection · mv

vMeshUv = uv
// contain-fit art into the 16:9 face (identity while uTexAspect = 16/9)
t = uv;  k = uTexAspect / (16/9)
if k > 1: t.y = (t.y − 0.5)·k + 0.5   else: t.x = (t.x − 0.5)/k + 0.5
vUv = t
vNormal  = normalize(normalMatrix · n)          // view space
vViewDir = normalize(−mv.xyz)                   // view space, surface → camera
```

The face-on top edge bows ≈ 1.14 % of the panel width (the radius was chosen for that).

### 5.6 Panel fragment shader

```
lensWarp(r, k) = r · (1 − k·dot(r, r))

facing = |dot(vNormal, vViewDir)|
edgeOff = −vNormal.xy · 0.5 · smoothstep(0.8, 1.0, 1 − facing)   // only near-grazing faces (sides)

N = normalize(vNormal);  V = normalize(vViewDir)
across = (V − N·dot(V, N)).xy                   // view direction along the face; 0 head-on

cuv  = vUv − 0.5
cuv *= mix(1.3, 0.88, uPhoto)                   // procedural art overscanned (mirrored); photos zoomed in
cuv.x *= mix(0.9, 1.0, uPhoto)
cuv.x += uScrollVelocity · 0.15                 // content lags/smears sideways while scrolling
cuv  -= across · uParallax · uPhoto              // content sits behind the glass

col = 0
for i in 0..3:                                   // 4 taps, chromatic barrel warp
    base = 0.1 + i/4 · 0.03
    col.r += tex(uTex, lensWarp(cuv, base + 0.10) + 0.5 + edgeOff·1.00).r
    col.g += tex(uTex, lensWarp(cuv, base + 0.12) + 0.5 + edgeOff·1.01).g
    col.b += tex(uTex, lensWarp(cuv, base + 0.14) + 0.5 + edgeOff·1.02).b
col /= 4

col *= 1 − smoothstep(0.49, 0.9, length(vMeshUv − 0.5))     // corner falloff (original writes smoothstep(0.9, 0.49, x))
col  = mix(col, vec3(smoothstep(0.0, 0.2, vViewDir.x)), 0.05)

// recess: the housing's inner edge shows on the side you look in from (photos only)
e     = vMeshUv − 0.5
q     = |e + across·0.42|
inner = 1 − smoothstep(0.28, 0.5, max(q.x, q.y))             // original: smoothstep(0.5, 0.28, ·)
col  *= mix(1, 0.58 + 0.42·inner, uPhoto)

// front sheen sweeping across as the panel turns (photos only)
sweep = dot(normalize(e + 1e-5), normalize(across + 1e-5))
col  += (1 − facing)^2.5 · smoothstep(0.15, 1.0, sweep) · 0.11 · uPhoto

// rounded corners, radius 0.05 world units, on the 7.9462 × 4.4698 face
HALF = (3.9731, 2.2349);  CORNER = 0.05
dd = |(vMeshUv − 0.5)·(7.9462, 4.4698)| − (HALF − CORNER)
sd = length(max(dd, 0)) + min(max(dd.x, dd.y), 0) − CORNER
gl_FragColor = vec4(col, uAlpha · uLoaded · (1 − smoothstep(−0.012, 0.012, sd)))
```

Texture wrap matters: procedural art is MirroredRepeat (the 1.3 overscan mirrors at the
seams), photos are ClampToEdge (0.88 keeps samples inside). The reversed-edge `smoothstep`
calls of the original are written here in the defined `1 − smoothstep(lo, hi, x)` form
(identical on real GPUs).

### 5.7 Compositing

- `rtThumbs`: full canvas size, half-float, linear, own depth buffer; cleared to
  (0, 0, 0, **0**) each rendered frame; rendered with the **main camera** (after the
  works-outro orthographic blend, M8). Panels therefore never intersect or get hidden by
  the X/wall (separate depth).
- Blending is three's default `NormalBlending` for non-premultiplied output:
  rgb = src.rgb·src.a + dst.rgb·(1 − src.a), alpha = src.a + dst.a·(1 − src.a). The target
  thus holds alpha-premultiplied colour.
- Final pass (M4, already in our stage): `col = scene + bloom·0.25; col = mix(col, thumbs.rgb,
  thumbs.a); col *= 1.3`. Thumbs skip bloom and the mix pass (no vignette, no wake), but get
  ×1.3. Because the target is premultiplied and `mix` multiplies by alpha again, a panel at
  alpha α contributes `c·α²`, so fading neighbours look darker than their alpha — keep it.
- During the loader reveal (`uLoaded < 1`) thumbs are sampled at the zoomed `sceneUv` too
  (not visible in practice).

## 6. Works art on the wall (fills the M7 gaps in M5 §4)

### 6.1 Inputs

```
o = lerper.set('worksProgress', P, 1)                      // same lerp as §5.1
f = lerper.set('bgQuadProgress', P, 0.7) · (count + 1)     // = 8 · smoothed P (slower lerp)
wall.setWorksProgress(o, f)
```

`setWorksProgress(scroll, pageF)`:

```
uScroll      = scroll
n            = floor(pageF);  uScrollPage = pageF − n
i1 = clamp(n − 1, 0, 6);  i2 = clamp(n, 0, 6)
uWorks1Tex   = media.workBlurTexture(i1);  uWorks2Tex = media.workBlurTexture(i2)   // 64×36 copies
uWorks1Loaded = n ≥ 1 ? 1 : 0
uWorks2Loaded = pageF ≥ 0.001 ? 1 : 0
uWorks1Aspect = media.workAspect(i1);  uWorks2Aspect = media.workAspect(i2)     // 16/9
```

Initial uniform values: textures = `workTexture(0)`, loaded 0, aspects 16/9, scroll/page 0
(so kv and works_intro show no art). New wall uniforms: `uScroll`, `uScrollPage`,
`uWorks1Tex`, `uWorks2Tex`, `uWorks1Loaded`, `uWorks2Loaded`, `uWorks1Aspect`,
`uWorks2Aspect`. New varyings: `vWorksUv1`, `vWorksUv2`, `vDisplayWorks` (M5 already
declares the last one as 0).

### 6.2 Vertex additions

```
// tileUv = screen position of the tile centre (M5 §4.3)
sweep         = smoothstep(0.0, 0.3, −tileUv.x + uScroll · 4 · 1.6)   // 4·1.6 = 6.4
fadeOut       = 1 − smoothstep(0.9, 1.0, uScroll)                    // original: smoothstep(1.0, 0.9, uScroll)
vDisplayWorks = sweep · fadeOut
```

The art switches on tile by tile from the left edge: a tile at screen x is fully on once
`uScroll ≥ (x + 0.3)/6.4` (x = 0 → 0.047; x = 0.5 → 0.125; x = 1 → 0.203; tiles further round
the cylinder later). It fades out for `uScroll` 0.9 → 1 (works outro, scrollY T + 5.57vh … T + 6.3vh).

After the existing UV-shift and WORKS-field code (`us` is the per-tile glitch offset that
M5 adds to `vScreenUv`):

```
wShift = (0, hash21(instanceID.yz) − 0.5)       // per-tile vertical scatter
slide  = 0.5
pg     = uScrollPage
vWorksUv1 = vScreenUv − us − wShift · pg²;        vWorksUv1.x −= pg · slide
vWorksUv2 = vScreenUv − us − wShift · (1 − pg)²;  vWorksUv2.x += (1 − pg) · slide

// cover-fit each to the screen aspect (A = uScreenAspectRatio, k = uWorksNAspect)
if A < k: uv.x = (uv.x − 0.5)·(A/k) + 0.5        // narrow screen: crop the sides
else:     uv.y = (uv.y − 0.5)/(A/k) + 0.5        // wide screen: crop top/bottom
```

The glitch shift is removed (`− us`), so art does not jump with UV-shift tiles; instead,
mid-transition every tile is offset vertically by its own random amount (up to ±0.5 at the
ends of a page), which breaks the art into staggered tiles that settle as `page` → 0 / 1.
`vScreenUv` is the half-size flat projection (M5), so the art bends with the wall.

### 6.3 Fragment additions (placed exactly where M5/M6 left "works art (M7)")

```
fragUv = gl_FragCoord.xy / uScreenResolution
t1 = texture(uWorks1Tex, vWorksUv1).rgb · uWorks1Loaded     // outgoing (project n−1)
t2 = texture(uWorks2Tex, vWorksUv2).rgb · uWorks2Loaded     // incoming (project n)
b  = 0.03
edge = uScrollPage · (1 + 2b) − b
art  = mix(t1, t2, smoothstep(fragUv.x − b, fragUv.x + b, edge))   // t2 left of the edge
art *= 0.85
art *= mix(1.0, hash21(gl_FragCoord.xy / 1000.0), 0.1)     // 10 % static grain
hsv  = rgb2hsv(art);  art = hsv2rgb(vec3(hsv.x, hsv.y · 2.0, hsv.z))   // saturation ×2, not clamped
o.rgb = mix(o.rgb, art, vDisplayWorks)
o.a   = min(o.a + vDisplayWorks, 1)                         // stays 1
```

Then the M6 finishing chain unchanged (tile falloff, `+ band·0.45`, dot matrix, wall
vignette, side faces, cursor-wake brightening). The M5 side-face glow term
`(1 − vSideFace)·0.9·vEmitSide·(0.08 + vDisplayWorks)` now grows with the art.

So: the wall's pattern/XERO glyphs are replaced (not added to) by the art where
`vDisplayWorks` = 1; a vertical wipe edge sweeps **left → right** across the screen as
`page` goes 0 → 1, revealing the incoming project on the left; the outgoing art slides by
`−page·0.5` in uv and the incoming by `+(1 − page)·0.5`, so both drift sideways (uv shift)
while the boundary moves. At a snap stop page ≈ 0.04–0.1 at both ends (stop 0: 0.096 → left
≈ 7 % of the screen already shows project 1; stop 6: page 0.904 → right ≈ 10 % still shows
project 5); at stop 3 page ≈ 0 (or ≈ 1: floating point; either way the screen shows
project 3).

`hsv2rgb(h) = ((clamp(|fract(h.x + (0, 2, 1)/3)·6 − 3| − 1, 0, 1) − 1)·h.y + 1)·h.z`;
`rgb2hsv` is the standard branch-free version (K = (0, −1/3, 2/3, −1), ε = 1e−10).
`hash21` = M5's `hash`. With S doubled beyond 1, hsv2rgb can return values below 0 for
the weakest channel; the original does not clamp.

Brightness: through the 0.5 final factor and the M4 ×1.3, the art sits at about
`0.85·0.9·0.5·1.3 ≈ 0.5` of the blurred screenshot colour at the wall centre (more under the
cursor wake), dimmed by the vignette toward the sides.

## 7. `.works-layer` HTML

### 7.1 Placement

Direct child of `body`, **after** `.content-wrap` and before `.mv--mission` (it is not in
`.content-wrap` like the M5/M6 layers). Served with `data-visible="false"`.

### 7.2 Markup (served HTML; copy is content, reproduce exactly — note the curly ’ in "Gauteng’s")

```html
<div class="works-layer" data-visible="false">
  <article class="works-item" data-work-item="0">
    <div class="works-item__info">
      <span class="works-item__result"><b>AI systems</b> <i>AUTOMATION + CUSTOM BUILDS</i></span>
    </div>
    <h2 class="works-item__title"><a href="https://www.cognexa.co.za" target="_blank" rel="noopener noreferrer">Cognexa</a></h2>
    <p class="works-item__desc">Our own AI company: the automation and custom AI builds behind the AI-search work that ships with every engagement here.</p>
    <ul class="works-item__cats"><li>automation</li><li>ai-search</li><li>custom-ai</li></ul>
  </article>
  <article class="works-item" data-work-item="1">
    <div class="works-item__info">
      <span class="works-item__result"><b>Online quotes</b> <i>CONFIGURATOR + PAID SEARCH</i></span>
    </div>
    <h2 class="works-item__title"><a href="/work#tiny-homes-sa">Tiny Homes SA</a></h2>
    <p class="works-item__desc">Prefab homes specced, priced and enquired for without a showroom visit.</p>
    <ul class="works-item__cats"><li>lead-gen</li><li>e-commerce</li><li>paid-ads</li></ul>
  </article>
  <article class="works-item" data-work-item="2">
    <div class="works-item__info">
      <span class="works-item__result"><b>Online orders</b> <i>STORE + SOCIAL DEMAND</i></span>
    </div>
    <h2 class="works-item__title"><a href="/work#otaku-kulture">Otaku Kulture</a></h2>
    <p class="works-item__desc">Anime and car-culture merch sold to a fandom that scrolls first and checks out fast.</p>
    <ul class="works-item__cats"><li>e-commerce</li><li>paid-ads</li><li>seo</li></ul>
  </article>
  <article class="works-item" data-work-item="3">
    <div class="works-item__info">
      <span class="works-item__result"><b>WhatsApp bookings</b> <i>LOCAL SEO + BOOKING</i></span>
    </div>
    <h2 class="works-item__title"><a href="/work#cajee-botes">Cajee Botes</a></h2>
    <p class="works-item__desc">Orthotics, prosthetics and compression care: assessments booked on WhatsApp, found locally.</p>
    <ul class="works-item__cats"><li>healthcare</li><li>local-seo</li><li>booking</li></ul>
  </article>
  <article class="works-item" data-work-item="4">
    <div class="works-item__info">
      <span class="works-item__result"><b>Online store</b> <i>CUSTOM SHOPIFY + SEO</i></span>
    </div>
    <h2 class="works-item__title"><a href="/work#vital-socks">Vital Socks</a></h2>
    <p class="works-item__desc">Compression socks for nurses, runners and long office days, with a fit finder that sizes every pair by the ankle.</p>
    <ul class="works-item__cats"><li>e-commerce</li><li>web-design</li><li>seo</li></ul>
  </article>
  <article class="works-item" data-work-item="5">
    <div class="works-item__info">
      <span class="works-item__result"><b>Quote requests</b> <i>INDUSTRIAL SITE + LOCAL SEO</i></span>
    </div>
    <h2 class="works-item__title"><a href="/work#austek-engineering">Austek Engineering</a></h2>
    <p class="works-item__desc">Coded welding and stainless steel fabrication for Gauteng’s production plants, with every service set out and a quote request one click away.</p>
    <ul class="works-item__cats"><li>industrial</li><li>web-design</li><li>local-seo</li></ul>
  </article>
  <article class="works-item" data-work-item="6">
    <div class="works-item__info">
      <span class="works-item__result"><b>Booked calls</b> <i>3D SITE + SEO</i></span>
    </div>
    <h2 class="works-item__title"><a href="/work#peak-leads">Peak Leads</a></h2>
    <p class="works-item__desc">Lead generation for South African trades: a scroll-driven 3D site, a page for every service and a call booking flow.</p>
    <ul class="works-item__cats"><li>lead-gen</li><li>web-design</li><li>seo</li></ul>
  </article>
  <div class="works-more">
    <a href="/work"><span>SELECTED WORK</span><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 12 12 2M4 2h8v8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></a>
  </div>
</div>
```

- The result's mono part and "SELECTED WORK" are upper case in the source (no
  `text-transform`); tags are lower case.
- Links: Cognexa goes off-site in a new tab; the others to the main site's `/work#…`
  anchors and `/work` (same product decision as the M5/M6 links: absolute
  positionxero.com links or placeholders).
- Script additions at runtime (§8): inline `style="opacity: 0"` on every article,
  `data-current="true|false"`, `tabindex="-1"` on non-current title links and on the
  "SELECTED WORK" link while hidden, and the title split into characters.

### 7.3 Title character split (SplitText `type: chars, smartWrap: true` on the `<a>`)

Runtime DOM of a title link, which our own splitter must reproduce in effect:

```html
<a href="/work#tiny-homes-sa" aria-label="Tiny Homes SA">
  <span style="white-space: nowrap;">
    <div aria-hidden="true" style="position: relative; display: inline-block;">T</div> … per char
  </span> <span style="white-space: nowrap;">…Homes…</span> <span style="white-space: nowrap;">…SA…</span>
</a>
```

Each word is a no-wrap `span` of per-character `inline-block`, `position: relative` boxes
(aria-hidden), words separated by plain spaces, and the link gets `aria-label` = its text.
Only the chars are animated. (We may use `span` for the chars instead of `div`; visual
result identical.)

### 7.4 CSS, base (desktop > 768 px)

Tokens: `--fg #F2F5F7`, `--heat #FF6A1F`, `--ink-05 #D6DDE3`, `--ink-15 #A3AEB8`,
`--ink-40 #4E5A65`; `--display` Archivo ("Helvetica Neue", Arial, sans-serif), `--text`
Inter, `--mono` IBM Plex Mono. Base reset gives h2/p/ul zero margins, no list style, links
`color: inherit; text-decoration: none`; body colour `--fg`, 16 px.

```
.works-layer: position fixed; inset 0; z-index 20; pointer-events none; opacity 0;
    transition opacity .5s
.works-layer[data-visible="true"]: opacity 1

.works-layer .works-item: position absolute; left 5vw; top 20vh; width min(52ch, 46vw);
    display flex; flex-direction column; align-items flex-start; opacity 0
.works-layer .works-item::before: content ""; position absolute; inset −40px −70px −36px −5vw;
    z-index −1; background radial-gradient(115% 110% at 0% 50%,
        rgba(5,7,10,.92), rgba(5,7,10,.82) 46%, rgba(5,7,10,0) 80%)

.works-item__info: display flex; align-items flex-end; gap 10px; margin-bottom 18px
.works-item__result: display flex; align-items baseline; gap 10px; padding-left 14px;
    border-left 2px solid --heat
.works-item__result b: --display 700; 34px; line-height 1; font-style normal; colour --fg
.works-item__result i: --mono 10px; letter-spacing .22em; font-style normal; colour --ink-15
.works-item__title: --display 600; 40px; line-height 1; letter-spacing −0.015em; margin-bottom 10px
.works-item__title a: pointer-events auto; transition opacity .3s;  :hover opacity .8
.works-layer .works-item[data-current="false"] .works-item__title a: pointer-events none
.works-item__desc: --text 14px; letter-spacing .005em; line-height 1.6; margin-bottom 14px; colour --ink-05
.works-item__cats: display flex; flex-wrap wrap; gap .5em (8 px)
.works-item__cats li: --mono 12px; letter-spacing .04em; line-height 1.4;
    border 1px solid --ink-40; border-radius .3em; padding .2em .8em   (colour --fg)

.works-more: position fixed; left 5vw; top calc(20vh − 34px); pointer-events auto
.works-more a: position relative; display inline-flex; align-items center; gap 5px;
    --mono 10px; letter-spacing .22em; colour --ink-15; padding-bottom 4px
.works-more a::after: content ""; position absolute; left 0; bottom 0; height 1px; width 100%;
    background --ink-15; transform scaleX(0); transform-origin right; transition transform .3s
.works-more a:hover::after: transform scaleX(1); transform-origin left    // underline draws in from the left, retracts to the right
.works-more svg: 12 × 12

body.js-enabled:not(.no-3d) .works-layer[data-visible="false"] .works-more: pointer-events none
body[data-gl-ready="false"] .works-more: opacity 0 !important
```

No keyframes, no `data-*` transitions besides the layer's 0.5 s opacity; all item motion is
script tweens (§8).

No-3D (`body:is(.no-3d, :not(.js-enabled))`): `.works-layer` `position: relative; inset:
auto; opacity: 1; pointer-events: auto; overflow: visible; padding: 9vh 5vw`;
`.works-item` and `.works-more` `position: static; inset: auto; transform: none; opacity: 1;
width: auto; max-width: 68ch`; `.works-item { margin-bottom: 7vh }`; `::before` hidden;
`.works-scroll` hidden. (Inline opacity 0 is never written there, because the controller is
only created on the 3D path.)

### 7.5 Measured boxes, 1024×768 (vw = 10.24 px incl. scrollbar; layout is identical for every item except where noted)

| Element                     | x    | y     | w     | h     | Notes |
| --------------------------- | ---- | ----- | ----- | ----- | ----- |
| `.works-more`               | 51.2 | 119.6 | 123.6 | 22.3  | link 123.6 × 17 at y 124.9; svg 12 × 12 at x 162.8 |
| `.works-item`               | 51.2 | 153.6 | 471   | 184.4 | width = 46vw (471.04); top 20vh |
| `.works-item__result`       | 51.2 | 153.6 | ≤ 471 | 34    | `b` starts at x 67.2 (2 px bar + 14 px pad) |
| `.works-item__result i`     | –    | 171.6 | –     | 13    | baseline-aligned with `b`, 10 px gap |
| `.works-item__title`        | 51.2 | 205.6 | –     | 40    | one line for all 7 |
| `.works-item__desc`         | 51.2 | 255.6 | 471   | 44.8  | 2 lines × 22.4 |
| `.works-item__cats`         | 51.2 | 314.4 | –     | 23.6  | chips 23.6 tall, 8 px gaps |

Per item differences: item 3 ("WhatsApp bookings") and item 5 ("Quote requests") — the
`b` wraps to **two lines** (68 tall; the `i` then sits beside it, top 171.6), pushing title
to 239.6, desc to 289.6; item 5's desc is 3 lines (67.2), cats at 370.8. Title widths:
162.1, 274.3, 245.4, 216.2, 199.1, 351.0, 208.0. `b` widths: 178.5, 224.9, 218.3, 301.4,
196.4, 235.7, 207.9. Item heights: 184.4 ×5, 218.4 (#3), 240.8 (#5).

### 7.6 Phone (≤ 768 px) rules and 375×812 boxes

```
.works-layer .works-item: left 6vw; top 16vh; width 88vw
.works-more: left 6vw; top calc(16vh − 30px)
.works-item__title: 30px
.works-item__result: flex-wrap wrap; row-gap 4px
.works-item__result b: 26px
.works-item__result i: flex-basis 100%; 13px; letter-spacing .14em      // drops under the b
.works-item__cats li: 13px
.works-more a: 13px; letter-spacing .16em
.works-more a::before: content ""; position absolute; inset −12px −6px −11px   // bigger touch target
.works-layer .works-item::before (shared with stakes/service/outro panels):
    inset −52px −12vw −46px; background linear-gradient(rgba(5,7,10,0),
    rgba(5,7,10,.88) 16%, rgba(5,7,10,.93) 42%, rgba(5,7,10,.93) 62%, rgba(5,7,10,.88) 84%,
    rgba(5,7,10,0))
```

Measured at 375×812 (no scrollbar):

| Element               | x    | y     | w     | h     | Notes |
| --------------------- | ---- | ----- | ----- | ----- | ----- |
| `.works-more`         | 22.5 | 99.9  | 145.4 | 23.3  | link 145.4 × 21 at y 102.3 |
| `.works-item`         | 22.5 | 129.9 | 330   | 189.2–211.6 | 88vw; top 16vh |
| `.works-item__result` | 22.5 | 129.9 | 330   | 47    | `b` 26 tall at x 38.5; `i` 314 wide at y 159.9, 17 tall (item 6: 310.1 / 294.1) |
| `.works-item__title`  | 22.5 | 194.9 | –     | 30    | widths 121.6, 205.8, 184, 162.1, 149.3, 263.3, 156 |
| `.works-item__desc`   | 22.5 | 234.9 | 330   | 67.2 (3 lines) / 44.8 (2 lines: items 1, 2) | |
| `.works-item__cats`   | 22.5 | 316.1 (items 1, 2: 293.7) | – | 25.4 | chips 25.4 tall |

All 7 `b` fit on one line on the phone.

## 8. Works layer controller (`rE` → our `WorksLayer`)

State: `items` (7 articles), `layer`, `current = −1`, `visible = false`, per-item char
splits, title links, the "SELECTED WORK" link.

Constructor: split each title link into chars (§7.3); set every article's inline opacity
to 0; `syncLinks()`.

```
setVisible(v):
    visible = v; layer.dataset.visible = String(v); syncLinks()

syncLinks():
    for each item i:
        isCur = visible && i == current
        item.dataset.current = String(isCur)
        titleLink: isCur ? remove tabindex : tabindex = "-1"
    moreLink: visible ? remove tabindex : tabindex = "-1"

show(e):                                   // called on item-trigger enter only
    if e == current: return
    current = e; syncLinks()
    for every other item s: hideItem(s)    // all six, even ones already hidden
    tween item e opacity → 1, 0.3 s, power2.out, overwrite auto
    tween item e chars from {y: 10px, opacity 0} to {y: 0, opacity 1}, 0.7 s, power4.out, stagger 0.01 s
    tween item e .works-item__desc, .works-item__cats, .works-item__info from opacity 0 to 1,
        0.5 s, delay 0.3 s, default ease (power1.out)

hideItem(s):
    tween item s chars → {y: −10px, opacity 0}, 0.4 s, power2.in, stagger 0.001 s
    tween item s opacity → 0, 0.5 s, power2.inOut, overwrite auto
```

GSAP eases: power1.out `1 − (1 − t)²`; power2.out `1 − (1 − t)³`; power2.in `t³`;
power2.inOut `t < .5 ? 4t³ : 1 − (−2t + 2)³/2`; power4.out `1 − (1 − t)⁵`. `y` is a
`translateY` in px on each char box. "overwrite auto" = when the tween starts, kill the
opacity part of any running tween on the same article (so a quick back-and-forth never
fights). The `fromTo` calls restart from their "from" values each time (chars jump to
+10 px / transparent, then rise).

Net effect of a project change (e.g. 3 → 4): the old block fades out over 0.5 s while its
letters lift 10 px and vanish (0.4 s, almost simultaneously); the new block fades in over
0.3 s, its title letters rise 10 px into place one after another (10 ms apart, each 0.7 s,
"Austek Engineering" finishes ≈ 0.87 s), and its result line, description and tags fade in
from 0.3 s to 0.8 s. Both blocks occupy the same spot (cross-fade, no slide).

Note: the desc/cats/info of a hidden item are left at opacity 1 (only the article fades),
and `setVisible(false)` does not touch `current` or the inline opacities; layer-level
visibility is purely the CSS 0.5 s transition on `data-visible`.

Main loop: the controller does no per-frame work.

## 9. Glass X in the works section (M5 row, restated)

`changeSection('works' | 'works_outro')` → `glassX.setSection('works')`:
intensity 1, baseSpeed 0.5, returnForce **0.1**, scrollSpin 0.001, hoverMult 0.2. With
`worksRotate` = 1 (already reached in works_intro): continuous spin about the parent Y at
−0.5 rad/s plus `−0.001·lenisVel` rad per frame (lenisVel lerped, clamped ±30), return
slerp `min(1, dt·0.1·(1 − 0.8)) = 0.02·dt` (barely any pull upright), hover impulse ×0.2,
pitch ×0.3. Position (0, −0.15, 0), scale 4·3, no dive/tilt. `kvZoom` 0 (camera z 10,
fov base), wordmark alpha 0. Our `glass-x.ts` already has this row.

What the X looks like here: it refracts `rtBack`, which now contains the art-washed wall,
so the X glows in the project's colours; the panels are composited on top of it (§5.7), so
only the parts of the X outside the panel silhouette are seen.

## 10. Stage frame: everything that uses `worksProgress`

In `_frame()` order (only the M7 parts; the rest as M4–M6):

1. `animator.update(dt)`, `lerper.update(dt)` (velocities are computed here).
2. `o = lerper.set('worksProgress', P, 1)`; `a = 8·o`; `l = magnet(a)`;
   `c = lerper.set('worksIndex', l, 0.5)`; `vel = lerper.velocity('worksProgress')·8`;
   `f = lerper.set('bgQuadProgress', P, 0.7)·8`.
   (`worksOutro`, `camWorksOutro` lerps belong to M8.)
3. Noise, wake, camera rig (M4/M5), glass X update (§9).
4. `media.update(t)` (service art only).
5. `wall.setWorksTitleProgress(wt)` (M6), `wall.setWorksProgress(o, f)` (§6.1),
   `wall.update(t)`.
6. `thumbs.update(c, vel)` (§5.4).
7. Render main (+ glass second pass), mission, service as before; then **thumbs**: if
   `0.05 < c < 7.95` or not yet cleared → bind `rtThumbs`, clear colour (0,0,0,0), render
   the thumbs scene with the main camera when inside the range, restore clear colour
   (0,0,0,1), remember whether it was cleared empty; then mix → bloom → final.

The page feeds `worksProgress` raw each animation frame through `setScrollState` (our
`ScrollState.worksProgress` already exists; compute it per §2.2 in `main.ts`).

Lerp feel at 60 fps: `o` closes 1/6 of its gap per frame (≈ 0.1 s), `f` 0.117 (≈ 0.14 s),
`c` 1/12 of the gap to `l` per frame (≈ 0.2 s). So panels trail the scroll slightly and
settle on the snap; wall art trails a little more.

## 11. What differs on phone (375×812)

- Layout §7.6: blocks 88vw from 6vw at 16vh; the result's mono line drops under the bold
  words at 13 px; title 30 px; tags 13 px; "SELECTED WORK" 13 px with a larger touch area;
  vertical band backdrop instead of the radial one.
- Runway 6.3 × 812 = 5115.6 px (lvh); stops every 717.3 px (§2.5 table).
- 3D code is identical; no panel or layout scaling for portrait. With fov
  `35 + 18/aspect` ≈ 74° and the panel at distance 11, the visible width there is ≈ 7.7
  units, so the centred panel (8.74 wide) **overflows both screen edges** (≈ 114 % of the
  width) and sits at about 42–65 % of the screen height, under the text block (observed).
  Neighbours are off-screen except when moving.
- Wall art cover-fit: `A < 16/9` → crops the art's sides (shows its middle). WORKS words
  are irrelevant here (band off).

## 12. Build map (suggested, our code)

- `src/content/works.ts`: the 7 records (§3) + the HTML copy (§7.2) in one place.
- `src/gl/works/media.ts`: `WorksMedia` (§4) with `drawWorkArt` and `rng`.
- `src/gl/works/panels.ts`: geometry, shaders, `update(c, vel)` (§5); a stage layer that
  adds its group to `stage.thumbsScene` and exposes the render gate.
- `src/gl/hero/wall.ts`: `setWorksProgress(scroll, pageF)`, uniforms, varyings, shader
  terms (§6); add `rgb2hsv/hsv2rgb` to the shared GLSL chunk.
- `src/gl/stage.ts`: the `worksProgress`/`worksIndex`/`bgQuadProgress` lerps (§10), thumbs
  render gate.
- `src/ui/works.ts`: `WorksLayer` (§8) + the item-trigger logic (§2.4) on our scroll
  engine (entered = viewport centre inside item d; act on entry only); GSAP for the tweens
  (already a dependency) and our own char splitter.
- `src/styles/works.css`; markup in `index.html` after `.content-wrap`.
- `main.ts`: `setVisible(section ∈ {works, works-outro})` on section change (our section
  ids use hyphens).

## 13. Verification checklist

1. Runway = 6.3 × innerHeight (4838.4 at 768, 5115.6 at 812); top 2864.8 / 3023.2.
2. `P` = 0 at scrollY T − vh, 1 at T + 6.3vh (2096.8 / 7703.2 at 1024×768).
3. Snap: released inside the gallery, scroll glides to one of the 7 stops of §2.5 (±1 px).
4. Active item: probe scrollY at every 0.05 of `P` (§2.6): `data-current="true"` on the
   listed item (and none before `P = 0.0685` on a fresh load from the top). Scrolling up
   reproduces the same boundaries (centre-line rule).
5. `data-visible="true"` exactly in sections works and works_outro; layer opacity
   transitions 0.5 s; "SELECTED WORK" not clickable / not focusable while hidden; non-current
   titles not clickable and `tabindex=-1`.
6. Text diff of `.works-layer` against §7.2 (curly apostrophe, `+`, case).
7. Boxes within ±1 px of §7.5 (1024×768) and §7.6 (375×812) with fonts loaded.
8. Switching projects: old block fades 0.5 s with letters lifting; new title letters rise
   from +10 px with 10 ms stagger over ≈ 0.7–0.9 s; desc/tags/result fade in 0.3 → 0.8 s.
9. WebGL at a stop (1024×768): centred curved panel ≈ 65 % width × 50 % height, centre a
   little below mid-screen (observed ≈ x 173–835, y 189–570 px incl. bow), top edge bowed,
   corners rounded, lens-warped image with RGB fringes on the side faces; neighbours peek
   in at the left (above) and right (below) edges, turned inward.
10. While scrolling between stops: incoming panel swings in from right/below, outgoing
    leaves left/up; content smears sideways with scroll speed; panels pull toward the
    nearest index (magnet) before the snap lands.
11. Wall: art fills in from the left edge over the first ≈ 20 % of `P`; at each stop the
    wall glows with the current project's colours (blurred, saturated, grainy, dot
    matrix); between stops a soft vertical edge sweeps left → right with tiles scattered
    vertically; art fades out over `P` 0.9 → 1.
12. Glass X keeps spinning (≈ 0.5 rad/s, faster while scrolling down), drawn behind panels.
13. Procedural fallback: block the `/img/works/*` requests → panels and wall show the
    gradient/stripe/triangle art with the white title and mono sub (§4.3), mirrored
    overscan on panels; no console errors other than the warning.
14. Phone: panel overflows both edges, below the text block; text per §7.6.
15. `body.no-3d`: works items in normal flow, all visible, no backdrops, runway items hidden.

## 14. UNKNOWN

- **Live timing on device** (lerp feel, snap glide, tween overlap) is read from code; the
  pane was hidden (rAF throttled), so screenshots were taken after settling, not as motion
  probes.
- **Reversed-edge `smoothstep`** (wall fade-out, panel corner falloff, recess, corner mask)
  is undefined in GLSL; we specify the `1 − smoothstep(lo, hi, x)` reading, which matches
  what common GPUs do. Not verified on every GPU.
- **Fonts in the procedural art**: painted once at stage construction, possibly before
  Archivo / IBM Plex Mono load; which font the original actually shows there depends on
  load timing (not observed because every photo loaded).
- **Unclamped saturation** (`S·2` in hsv2rgb) can push a channel below 0 on the wall; exact
  visual impact on very saturated art not checked.
- **What the SplitText `smartWrap` does in edge cases** (e.g. very long words at narrow
  widths) beyond the observed no-wrap word spans — not needed at measured sizes.
- **lvh vs vh** for the works items on real phones with a collapsing toolbar was not
  observed (emulation has lvh = vh); M2's "630 vh" should read 7 × 90lvh.
- Exact on-screen panel pixel bounds are from one screenshot at stop 3 (scaled 800 px
  capture), ±10 px; the camera follows the pointer (M4), so bounds shift slightly with it.
- Whether ScrollTrigger fires the intermediate items' `onEnter`s during a long jump (it
  ends on the right item either way, but intermediate `show()` calls may start and then
  overwrite tweens) was not traced.
