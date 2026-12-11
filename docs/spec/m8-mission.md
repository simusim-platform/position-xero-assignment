# M8 spec: works outro, mission ("POSITION ZERO") and the light theme

Read from the original's running page, its served HTML, its CSS rules and its shipped bundle
(`/assets/experience-Dig7yGHz.js`, browser pane, 11 Dec 2026) at 1024×768 desktop and
375×812 phone emulation. Numbers are the original's; the code that implements them is ours.
Builds on M2 (runways, sections, snap, rail), M4 (stage, lerper, mix pass, ortho camera),
M5 (glass X, grid), M6 and M7 (works). Nothing there is redefined except where this spec
says so.

## 1. What M8 is

| Piece                              | Kind                                                                    | Driven by                                   |
| ---------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------- |
| `works-outro` runway (140lvh)      | empty `section`                                                         | `worksOutro` progress (§2)                  |
| **Ortho blend** of the main camera | projection matrix lerp perspective → orthographic                       | lerped `worksOutro` (§4)                    |
| **Pointer follow off**             | camera stops drifting toward the pointer                                | `1 − lerp(worksOutro, 0.5)` (§4)            |
| `mission-in` (100lvh), `mission` (210vh) runways | empty `section`s                                          | `missionIn` progress, section names (§2)    |
| **Diagonal wipe** dark → light     | mix pass (M4), uniforms `uVisibleMission` / `uMissionBlur`              | lerped `missionIn` (§5)                     |
| **Mission scene** (light 3D)       | `#EAF2F5` background, dark flat grid, X outline group                   | page scroll, glass X transform (§6, §7)     |
| `.mv--mission` layer               | fixed HTML: SVG "POSITION ZERO" + 3 numbered lines + one sentence       | `missionIn`, `calcIn` (§8, §9)              |
| **Theme switch**                   | `body[data-light="true"]` + CSS rules for header, logo, hamburger, rail | section change (§10)                        |

There is **no tile geometry and no "split" in the works outro**. `PLAN.md` describes it as
"X splits into teal glass tiles"; reading every use of `worksOutro` in the bundle (scroll
trigger, scroll state, stage frame) shows the outro does only three things: blend the main
camera to orthographic, cancel the pointer follow, and (through the section change) let the
glass X stop spinning. What reads as "teal glass tiles" is the M5 noise wall seen flat: its
quadtree tiles (1/4 and 1/8 of the wall) become big flat squares, the wall shows whichever
noise pattern is up (often the cyan one, M5 §4.5) once the works art has faded (M7: art
fades out over `P` 0.9 → 1), and the X refracts them. The glass X's "split" (`setDive`,
`uSplit`) belongs to service-in (M10) and is 0 throughout M8.

Reference frames (1024×768):

- **works outro p ≈ 0.25** (scrollY ≈ 7204): Peak Leads panel still on screen but drawn with
  the half-blended projection (stretched, flattened); X spinning; wall dark.
- **p ≈ 0.75** (7741): panels gone; the X, still spinning, looks like flat slabs (ortho-ish
  view of its faces) with rainbow refraction; wall tiles flat and dark.
- **snap stop works-outro top + 0.5 vh** (8087, `missionIn` = 0.1): X upright and face-on,
  flat (orthographic), ≈ 499 px wide; flat wall tiles in teal/grey behind and through it;
  faint white grid lines and `+` marks; a small **white triangle in the bottom-left
  corner** (the wipe has begun). Header logo already dark (light theme is on, see §10).
- **missionIn ≈ 0.5** (8394): a straight diagonal edge from mid-left to right side splits the
  screen; below-left is white, above-right still the dark teal X/wall; the mission text
  is visible only inside the white part (its own CSS mask follows the wipe).
- **mission top** (9546, rest): near-white screen with a cool light-blue vignette at the
  corners, faint grey `+` crosses every ≈ 158 px, an almost invisible fine grid; top-left
  "POSITION ZERO" (solid dark, ≈ 53 px), three ruled lines "03 / 02 / 01 …", a small grey
  sentence. Header logo and hamburger dark, nav grey; rail with dark lines, orange active
  line on POSITION ZERO.

## 2. Scroll: runways, progress values, sections, snap

### 2.1 Runway markup (served HTML)

```html
<section class="runway runway--works-outro" data-top-section="works_outro"></section>
<section class="runway runway--mission-in" data-top-section="mission_in"></section>
<section class="runway runway--mission" data-top-section="mission"></section>
<section class="runway runway--calc" data-top-section="calc"></section>
```

Heights (M2, already in `runways.css`): works-outro `140lvh` (min-height 0), mission-in
`100lvh`, mission `210vh` (min-height 0), calc `260vh` (min-height 0).

Measured tops / heights:

| Runway      | 1024×768 top | height  | 375×812 top | height  |
| ----------- | ------------ | ------- | ----------- | ------- |
| works-outro | 7703.2       | 1075.2  | 8138.8      | 1136.8  |
| mission-in  | 8778.4       | 768     | 9275.6      | 812     |
| mission     | 9546.4       | 1612.8  | 10087.6     | 1705.2  |
| calc        | 11159.2      | 1996.8  | 11792.8     | 2111.2  |

(Document height 28 428 at 1024×768, 36 569 at 375×812.)

### 2.2 Progress values (ScrollTrigger semantics, raw, clamped 0…1)

| Name         | Trigger element | start → end            | Formula (`y` = scroll position, `vh` = innerHeight)            | Used by                     |
| ------------ | --------------- | ---------------------- | -------------------------------------------------------------- | --------------------------- |
| `worksOutro` | works-outro     | "top bottom" → "bottom bottom" | `clamp((y − (WO − vh)) / (1.4·vh))`                    | stage (§4)                  |
| `missionIn`  | mission-in      | "top bottom" → "top top" | `clamp((y − (MI − vh)) / vh)`                                 | stage wipe (§5), mv layer (§9) |
| `missionRaw` | mission         | "top bottom" → "bottom bottom" | computed by the original, **never read** — skip          | –                           |
| `calcIn`     | calc            | "top bottom" → "top top" | `clamp((y − (CA − vh)) / vh)`                                 | mv layer fade-out (§9); M9  |

`WO`, `MI`, `CA` = runway tops. Note `MI − vh = WO + 0.4·vh`, so `worksOutro` reaches 1
at exactly the scroll position where `missionIn` starts. `y` is the smoothed (Lenis)
scroll position, like every other progress value (M2).

The page feeds the raw values to the stage every animation frame (`setScrollState`) and
passes `missionIn`, `calcIn` and the frame dt to the mission layer (§9).

### 2.3 Sections (from M2, restated) and what each switch does in M8

| Section entered | when (`top` of runway passes viewport bottom) | `data-light` | rail item | glass X motion row (M5 §6.6) |
| --------------- | --------------------------------------------- | ------------ | --------- | ---------------------------- |
| `works_outro`   | `y > WO − vh`                                 | false        | PROOF     | `works` (keeps spinning)     |
| `mission_in`    | `y > MI − vh` (= `WO + 0.4vh`)                | **true**     | PROOF     | `mission` (stops, returns upright) |
| `mission`       | `y > MS − vh` (= MI)                          | true         | POSITION ZERO | `mission`                |
| `calc`          | `y > CA − vh`                                 | true         | CALCULATOR | `mission`                   |

Also on the `mission_in` switch: `worksLayer.setVisible(false)` (M7, 0.5 s CSS fade);
kvZoom stays 0, wordmark alpha stays 0.

### 2.4 Scroll map (scrollY of each event)

Desktop 1024×768 (`vh` 768):

| Event                                                    | scrollY  |
| -------------------------------------------------------- | -------- |
| section `works_outro`; `worksOutro` starts (= works snap stop 6, M7) | 6935.2 |
| `worksOutro` 0.25 / 0.5 / 0.75                           | 7204.0 / 7472.8 / 7741.6 |
| works panels fully gone (`P` = 1, M7)                    | 7703.2   |
| `worksOutro` = 1; section `mission_in`; **`data-light` → true**; `missionIn` starts | 8010.4 |
| mv mask starts opening (`missionIn` > 0.015)             | 8021.9   |
| mv layer `data-visible` → true (`missionIn` > 0.02)      | 8025.8   |
| **snap stop** works-outro top + 0.5 vh (`missionIn` 0.1) | 8087.2   |
| `missionIn` 0.5 (wipe edge through the screen centre; mv magnet jump, §9.2) | 8394.4 |
| `missionIn` = 1; section `mission`; rail POSITION ZERO; **snap stop** mission-in top | 8778.4 |
| **snap stop** mission top; rail tick 5 at +0.05 vh (9584.8) | 9546.4 |
| section `calc`; `calcIn` starts; mv starts to blur/fade  | 10391.2  |
| mv fully faded (`calcIn` 0.5)                            | 10775.2  |
| mv `data-visible` → false (`calcIn` ≥ 0.98)              | 11143.8  |
| **snap stop** calc top                                   | 11159.2  |

Phone 375×812 (`vh` 812):

| Event                                     | scrollY  |
| ----------------------------------------- | -------- |
| section `works_outro`; `worksOutro` 0     | 7326.8   |
| `worksOutro` 0.5                          | 7895.2   |
| `worksOutro` 1; `mission_in`; light on; `missionIn` 0 | 8463.6 |
| mv `data-visible` true                    | 8479.8   |
| snap works-outro top + 0.5 vh (`missionIn` 0.1) | 8544.8 |
| `missionIn` 0.5                           | 8869.6   |
| `missionIn` 1; section `mission`; snap    | 9275.6   |
| snap mission top                          | 10087.6  |
| `calcIn` 0 / 0.5 / 0.98                   | 10980.8 / 11386.8 / 11776.6 |
| snap calc top                             | 11792.8  |

General formulas: `worksOutro` p at `WO − vh + 1.4·vh·p`; `missionIn` m at `WO + 0.4vh + m·vh`;
`calcIn` c at `CA − vh + c·vh`.

### 2.5 Snap (M2, restated)

One snapper from works-outro "top top" to vision "bottom bottom" (relative heights
1.4, 1, 2.1, 2.6, 1.8 vh; scrollable span 7.9 vh): stops at `WO` + 0.5, 1.4, 2.4, 4.5,
7.1 vh, i.e. works-outro top + 0.5 vh, mission-in top, mission top, calc top, vision top.
Duration 1, not directional. Our M2 `snap.ts` already has these.

## 3. Stage frame order (original `_frame`, M8-relevant lines)

```
dt = min(clock delta, 1/30); t = elapsed
animator.update(dt); lerper.update(dt)
… works lerps (M7)
hOrtho   = lerper.set('worksOutro',    scroll.worksOutro, 1)      // ortho blend
follow   = 1 − lerper.set('camWorksOutro', scroll.worksOutro, 0.5) // pointer follow
wipeGoal = lerper.set('missionVis',    scroll.missionIn, 1.5)
visionRot = lerper.set('visionRot', scroll.vision, 0.5)            // M10, 0 here
serviceRot = lerper.set('serviceRot', scroll.serviceIn, 1)         // M10, 0 here
lenisVel = lerper.set('lenisVel', clamp(velocity, −30, 30), 0.5)
page     = lerper.set('missionScroll', scroll.page, 0.5)          // shared: hero grid ×0.1, mission grid ×1
noise, wake
camera rig with `follow` (§4); then, if hOrtho > 0.001, blend the projection (§4)
glassX.hover / update / tilt uniforms / setDive(serviceRot)        // also syncs the outline group (§7)
… wall, hero grid
missionGrid.setScroll(page)                                         // §6
thumbs, service
wipe smoothing (§5); set mix uniforms
render main (+ glass second pass)
if wipe > 0.002 or visionRot > 0.002:
    diveCamera ← copy(orthoCamera); diveCamera.zoom = 1 + serviceRot^1.2 · 7;
    diveCamera.position.y = −0.15 · serviceRot; updateProjectionMatrix
    render missionScene into rtMission with (hOrtho > 0.5 ? diveCamera : main camera)
service, thumbs, mix, bloom, final (M4)
```

Lerper semantics (M4): `set(name, target, rate)` returns the current value (first call:
current = target) and the next `update(dt)` moves `current += (target − current) ·
min(1, 10·rate·dt)`. Values set this frame are used this frame with last frame's
smoothing step, i.e. they lag by one frame. At 60 fps: `worksOutro` closes 1/6 of its gap
per frame (≈ 0.1 s), `camWorksOutro` 1/12 (≈ 0.2 s), `missionVis` 1/4 (≈ 0.07 s).

**Our stage today** computes the camera rig from `stage.orthoBlend` / `stage.pointerFollow`
before layers update, and renders the mission scene with a 60° `missionCamera`. M8 must:
compute the three lerps inside the stage (like `updateWorksMotion`) **before** the camera
rig, and render the mission scene with the dive camera / main camera rule above. The
original's `missionCamera` (perspective 60°, z 8) is created and resized but **never used**
for rendering; drop it or leave it unused.

## 4. Works outro: camera

### 4.1 Pointer follow

```
follow = 1 − camWorksOutroLerped                // 1 before, 0 from worksOutro = 1 on
target = pointerNdc · 0.5 · follow
cameraOffset = lerp(cameraOffset, target, min(3·dt, 1))
camera.position = (offset.x, offset.y, 10 − 0.5·kvZoom)   // kvZoom = 0 here → z 10
camera.fov = baseFov − 4·kvZoom  (= baseFov);  lookAt(0, 0, 0)
```

Because `worksOutro` stays 1 below the outro, **the camera no longer follows the pointer for
the rest of the page** (mission, calc, vision, service, Cognexa); scrolling back above the
outro restores it.

### 4.2 Projection blend (exact)

After `updateProjectionMatrix()`:

```
if h > 0.001:
    for i in 0..15:  M[i] = Persp[i] + (Ortho[i] − Persp[i]) · h       // element-wise
    camera.projectionMatrix = M;  camera.projectionMatrixInverse = inverse(M)
```

- `Persp`: three's perspective, fov `baseFov = 35 + 18/aspect`, near 0.1, far 1000.
- `Ortho`: `orthoCamera` left/right `∓4·aspect`, top/bottom `±4`, near 0.1, far 100 (set on
  resize; zoom 1).
- Column-major elements that change: `[0]` f/aspect → 1/(4·aspect); `[5]` f → 0.25;
  `[10]` −1000.1/999.9 → −2/99.9; `[14]` −200/999.9 → −100.1/99.9; `[11]` −1 → 0;
  `[15]` 0 → 1 (f = 1/tan(fov/2)).
- So `clip.w = (1−h)·(−z_view) + h`. A point at view depth d (the X: d = 10; the wall's back
  centre: d ≈ 10 + R) scales on screen by `((1−h)·f + h·0.25) / ((1−h)·d + h)` (vertical
  NDC per unit). The flattening is non-linear: most of it happens in the last ≈ 20 % of h,
  and far things (wall centre) grow the most.
- Everything drawn with the main camera uses the blended matrix: wall, hero grid, wordmark
  (alpha 0), glass X (both passes), **thumbs** (the Peak Leads panel is still visible for the
  first ≈ 71 % of the outro and visibly flattens/stretches), and the mission scene while
  `h ≤ 0.5`.
- The glass X shader's `vViewPos` and normals are unaffected; `gl_FragCoord`-based
  refraction (`uBackRes`) keeps working.

Resulting sizes (CSS px, at h = 0 → h = 1):

| Viewport | baseFov | X width (5.20 units) | X height (4.52) | Wall flat tile sizes (S/4, S/8) at h = 1 |
| -------- | ------- | -------------------- | --------------- | ---------------------------------------- |
| 1024×768 | 48.50°  | 443 → 499 px         | 385 → 434 px    | S = 12.01 → 288 / 144 px (96 px/unit)    |
| 375×812  | 73.98°  | 280 → 528 px (overflows the 375 width) | 243 → 459 px | S = 15.07 → 382 / 191 px (101.5 px/unit) |

(S from M5 §4.2 with camera z 10 at the first resize. At h = 1 the ortho view shows x within
±4·aspect units: ±5.33 desktop, ±1.85 phone; the cylinder wall of radius S/2 is seen
straight on, tiles near the sides foreshortened.)

### 4.3 Glass X through the outro

- `works_outro` keeps the `works` row: spins −0.5 rad/s about Y plus `−0.001·lenisVel` per
  frame (M7 §9).
- On `mission_in` → row `mission` (intensity 0, baseSpeed 0, returnForce 2, scrollSpin 0,
  hoverMult 0): `worksRotate` eases to 0 at `min(1, 3·dt)`; slerp to identity at
  `min(1, dt·2·(1 − 0.8·worksRotate))` → upright and face-on in ≈ 1–2 s; no hover response.
- Position (0, −0.15, 0), scale 4 × 3, `uVisionRotate` = `uServiceRotate` = 0, dive 0 →
  split 0.
- Rendering unchanged (M5 §8): scene without the X → `rtBack` (512²) → X second pass.

## 5. The diagonal wipe (stage side; mix shader already exists)

Per frame, after the layers:

```
step       = wipeGoal − wipe            // wipeGoal = lerper 'missionVis' (rate 1.5)
wipeBlur  += (step − wipeBlur) · 0.5    // signed speed, smoothed
wipe      += step · 0.5                 // half the gap per frame (frame-rate dependent)
mix.uVisibleMission = wipe;  mix.uMissionBlur = wipeBlur
render missionScene only if wipe > 0.002 (or visionRot > 0.002, M10)
```

Mix shader (M4, matches our `MIX_FRAGMENT`; restated):

```
len   = length(uv − 0.5); wake = texture(uPointerTex, uv).xy; pl = length(wake)
main  = texture(uMainTex, uv + wake·0.01) · smoothstep(1.2, 0, len) · (1 + pl·0.8)
light = texture(uMissionTex, uv − wake·0.01) · smoothstep(1.5, 0.3, len) · (1 + pl·0.15)
edge  = 1/resolutionPx.y + |uMissionBlur| · 0.2
d     = 0.78·uv.y + 0.22·uv.x                         // uv origin bottom-left
inL   = smoothstep(0, edge, uVisibleMission·(1 + edge) − d)
col   = mix(main, light, inL)
col   = mix(col, service…, uVisibleService)           // M10
```

- The light region grows from the **bottom-left corner**; its edge is the line
  `0.78·v + 0.22·u = wipe·(1 + edge)`, which passes the screen centre at wipe ≈ 0.5 and the
  top-right corner at wipe ≈ 1. In pixels the edge is tilted by `atan((0.22/W)/(0.78/H))`
  from horizontal: **≈ 11.9°** at 1024×768, **≈ 31.4°** at 375×812.
- At rest the edge is 1 device px sharp; while it moves it softens by 0.2 × the per-frame
  change (e.g. a fast wipe moving 0.05/frame gives a 1 % of screen soft band).
- `missionIn` stays 1 below the mission-in runway, so **the light scene stays fully wiped in
  through mission, calc and vision** (and underneath service until service's own cover
  takes over, M10). Scrolling back up runs the wipe in reverse (light retreats to the
  bottom-left corner).

## 6. Mission scene

- `missionScene.background = #EAF2F5` (three `Color`, converted to linear like every other
  colour in our stage: ≈ (0.823, 0.888, 0.913)). After the mix vignette and the final ×1.3
  the centre clips to white and the corners show ≈ `rgb(199, 216, 222)`-ish light blue-grey
  (verified on screenshots: white centre, cool corners).
- Contents (in this add order): **dark flat grid** (`GridTunnel({ dark: true,
  cylinder: false })`), then the glass X **outline group** (§7). Nothing else is in the
  mission scene in M8. (The outline group also holds the service "screen" plane, M10, whose
  alpha is 0 while the split is 0.)
- Camera: the **dive camera** (a copy of `orthoCamera`: ±4 units tall, ±4·aspect wide,
  position (0, 0, 8), looking down −z, zoom 1, near 0.1, far 100) whenever `hOrtho > 0.5`
  — always the case once the wipe is visible on a normal downward scroll. With serviceRot = 0
  (all of M8) it equals `orthoCamera`. If `hOrtho ≤ 0.5` (only on fast reversals) the
  blended main camera is used instead.
- Target `rtMission`: full-size half-float with depth (M4), cleared to the background each
  time it is rendered.

### 6.1 Dark flat grid (mission instance)

Same shaders as the hero grid (M5 §5); instance values:

| Uniform     | Value                                                                 |
| ----------- | --------------------------------------------------------------------- |
| `uScale`    | **(14.8, 14.8, 1)** — the constructor default; this instance is **never resized** |
| `uCylinder` | 0 → flat plane at z = 0: `p = (x·14.8, y·14.8, 0)` for plane x, y ∈ ±0.5 |
| `uGrid`     | (64, 64)                                                              |
| `uScroll`   | `missionScroll` = lerper('missionScroll', `scrollY / innerHeight`, 0.5) — **not** ×0.1 |
| `uColor`    | (0, 0, 0)                                                             |
| `uAlpha`    | 0.1 (lines only; the crosses shader ignores `uAlpha`)                 |

Meshes: lines (plane 1×1, 64×64 segments, renderOrder −999), crosses (plane 1×1, 8×8
segments, renderOrder −998); transparent, depth test and depth write off, double-sided,
`frustumCulled = false`.

On screen (ortho, 96 px/unit at 1024×768, 101.5 at 375×812):

- Lines: 64 cells over 14.8 units = 0.231 units (≈ 22 px desktop, 23.5 px phone); colour
  black at alpha `0.1·0.2·line` = **0.02** peak — barely visible, mostly where the vignette
  darkens the corners.
- Crosses: 9 × 9 over 14.8 units = one every **1.644 units** (≈ 158 px desktop, 167 px phone),
  one centred on x = 0; black at alpha 0.3; arm half-length 0.028 cell ≈ 0.046 units
  (≈ 4.4 px), stroke ≈ 0.5 px. They read as small grey `+` marks.
- Scroll motion (from the shader maths with `uScroll = page`): the lines move **up**
  0.347 units (≈ 33 px desktop) per viewport height scrolled (`g.y −= page·1.5` cells);
  the crosses move **down** 0.164 units (≈ 16 px) per viewport height
  (`fract(v·9 + page·0.1)`). Both are subtle parallax in opposite directions; replicate the
  signs exactly by reusing the M5 shaders unchanged.
- The plane covers the whole ortho view at both sizes (14.8 > 10.67 desktop width, > 8 height).

Our `GridTunnel` already supports `{ dark: true, cylinder: false }`; its default `uScale` is
(1, 1, 1), so the mission instance must call `resize(14.8)` once and never again.

## 7. Glass X outline group (lives in the mission scene)

Built inside the glass X class (it shares the half geometries and uniforms), added by the
stage to `missionScene`.

### 7.1 Structure

```
outlineGroup (Group)                       // in missionScene
├─ outUpper (Group, scale 3)
│   ├─ base mesh  (upper extruded half, SAME geometry object as the glass upper half)  renderOrder 10
│   └─ LineSegments (upper outline geometry, §7.2)                                     renderOrder 11
├─ outLower (Group, scale 3)
│   ├─ base mesh  (lower half)                                                         renderOrder 10
│   └─ LineSegments (lower outline)                                                    renderOrder 11
└─ screenMesh (service light plane, renderOrder 12, scale 3)   — M10; alpha 0 while split = 0
```

### 7.2 Outline geometry (per half)

Half polygon `Q` (mark units, M5 §6.1): upper = P0…P8 (9 points), lower = P8…P15, P0
(9 points). With `z± = ±D/2 = ±0.053`:

```
for i in 0..n−1:  segment (Q[i], z+) → (Q[(i+1) mod n], z+)     // front contour, incl. the closing diagonal P8→P0
for i in 0..n−1:  segment (Q[i], z−) → (Q[(i+1) mod n], z−)     // back contour
for each Q[i]:    segment (Q[i], z+) → (Q[i], z−)               // depth edges
```

27 segments (54 vertices) per half, `BufferGeometry` with `position` only, drawn as
`LineSegments`. These are the **unbevelled** contour at the cap planes: the extruded half
(M5 §6.2) has its caps at ±D/2 on the original contour and its sides bulge outward by
0.9·b ≈ 0.0074 between them, so the lines sit exactly on the cap edges.

### 7.3 Materials

- **Lines**: `LineBasicMaterial({ color: 0xffffff })` — opaque, depth test/write on, 1 px.
  No tilt: it does not use the glass vertex shader.
- **Base**: `ShaderMaterial`, the **glass vertex shader** (with the vision/service tilt,
  sharing the glass uniforms object), fragment = constant
  `vec4(0.8431, 0.8588, 0.8627, 0.0)`; `transparent: true`, depth test/write on (default).
  Alpha 0 → contributes no colour; it only writes depth ("depth mask").
- Render order consequence (three r177): opaque objects are drawn before transparent ones
  regardless of `renderOrder`, so the white lines (opaque) are drawn **first** and the depth
  mask cannot hide the back edges; then the grid (transparent, no depth test, −999/−998)
  draws over the lines, then the invisible base. Use the same material types/flags and
  three reproduces this automatically. Face-on (the M8 state) front and back contours
  coincide anyway.

### 7.4 Per-frame sync (end of `glassX.update`)

```
outlineGroup.position = glassX.position        // (0, −0.15, 0)
outlineGroup.scale    = glassX.scale           // 4
outUpper.quaternion = outLower.quaternion = glassX.mesh.quaternion
outUpper.position = +perp · splitOffset · 3     // splitOffset = M5 §6.2 formula of dive (0 in M8)
outLower.position = −perp · splitOffset · 3
(screenMesh: M10)
```

(Note the outline offsets are applied in the unrotated parent space, while the glass halves
are offset inside the rotated mesh; they only diverge when the X is both rotated and split,
which never happens in M8.)

### 7.5 What it looks like in M8

Face-on X outline: 16-gon contour plus the diagonal cut line, centred 0.15 units below the
screen centre, 499 × 434 px at 1024×768 (≈ x 255–754 of the canvas, y 181–615), 528 × 459 px
at 375×812 (wider than the screen). **White 1 px lines on a background that clips to white
in the centre** — it is effectively invisible in the mission section (confirmed on zoomed
screenshots); only where the vignette greys the light scene could a trace show. Build it
anyway: it is the object later sections (vision tilt, service dive) need, and the
reviewers should expect "no visible X" in mission frames.

## 8. `.mv--mission` HTML and CSS

### 8.1 Placement and markup (served HTML; copy is content — note the curly ’ in "That’s")

Sibling of `.content-wrap` and `.works-layer`, directly after `.works-layer` and before
`.calc` (body order: skip-link, loading, content-wrap, works-layer, **mv--mission**, calc,
mv--vision, service-layer, cognexa, ledger, outro, footer).

```html
<div class="mv mv--mission" data-visible="false">
  <div class="mv__inner">
    <h2 class="mv__heading">
      <span class="visually-hidden">Position zero</span>
      <svg class="mv__ttl" viewBox="0 0 980 99" aria-hidden="true">
        <text x="0" y="78" class="mv__ttl-text">POSITION ZERO</text>
      </svg>
    </h2>
    <p class="mv__text">
      <span class="mv__line"><i class="mv__rank">03</i><span class="mv__row">Every enquiry is tracked.</span></span>
      <span class="mv__line"><i class="mv__rank">02</i><span class="mv__row">Reports show cost per lead.</span></span>
      <span class="mv__line"><i class="mv__rank">01</i><span class="mv__row">We judge the work by enquiries.</span></span>
    </p>
    <p class="mv__en">Position zero is the answer above the answers. That’s where we put service businesses.</p>
  </div>
</div>
```

The `.mv` block and `__inner`/`__ttl`/`__text`/`__line`/`__en` classes are shared with
`.mv--vision` (M10, which adds `.mv__cols` and `.mv__marker`s; mission has no markers).

### 8.2 CSS (desktop base)

```
.mv            position: fixed; inset: 0; z-index: 20; pointer-events: none; font-weight: 600;
               overflow: hidden; opacity: 0
.mv[data-visible="true"]  opacity: 1        (moot: the controller writes inline opacity)
.mv--mission   mask-image: linear-gradient(15deg, #000 var(--mask-height, 0%),
                                           transparent calc(var(--mask-height, 0%) + 3%))
.mv__inner     width: 90%; margin: 0 auto; padding-top: 15vh; position: relative; height: 100%
.mv__heading   font: inherit; display: block            (h2 margins 0 from the base reset)
.mv__ttl       width: 62%; display: block; overflow: visible     (.mv--vision .mv__ttl: 74%)
.mv__ttl-text  font-family: var(--display); font-weight: 600; font-size: 92px (SVG user units);
               fill: var(--ink-70); fill-opacity: var(--fill, 0);
               stroke: var(--ink-70); stroke-width: 1.2; letter-spacing: -0.01em
.mv__text      margin-top: 70px; font-family: var(--display); font-weight: 700;
               font-size: 3.2vmin; line-height: 1.5em; letter-spacing: -0.01em; color: var(--bg)
.mv__line      display: block; margin-bottom: 0.32em
.mv__rank      font-family: var(--mono); font-size: 11px; letter-spacing: 0.22em;
               color: var(--heat); font-style: normal; margin-right: 18px   (weight 700 inherited)
.mv__row       border-top: 1px solid rgba(5,7,10,.18); padding-top: 10px; display: inline-block
.mv__en        position: static; margin-top: 40px; max-width: 44ch; font-family: var(--text);
               font-weight: 400; font-size: max(1.5vmin, 12px); line-height: 1.6em;
               letter-spacing: 0.005em; color: var(--ink-50)
```

No CSS transitions or keyframes on any `.mv` element: every change is written per frame by
the controller (§9). `.visually-hidden` already exists in our `base.css`.

### 8.3 Phone (≤ 768 px)

```
.mv__rank  font-size: 13px
.mv__text  font-size: 15px          (line-height 1.5em → 22.5 px)
.mv__en    font-size: 14px
```

Everything else is the same (90 % width, 15vh top padding, 62 % title width).

### 8.4 Measured boxes (settled at mission top, fonts loaded)

1024×768 (layout width 1009 px, scrollbar 15 px; vmin = 7.68 px):

| Element         | x     | y     | w     | h     | notes |
| --------------- | ----- | ----- | ----- | ----- | ----- |
| `.mv`           | 0     | 0     | 1009  | 768   |       |
| `.mv__inner`    | 50.4  | 0     | 908.1 | 768   | padding-top 115.2 |
| `svg.mv__ttl`   | 50.4  | 115.2 | 563.0 | 56.9  | scale 563/980 = 0.5745 → 92 → 52.9 px glyphs |
| `text` bbox     | 50.5  | 113.7 | 406.2 | 57.3  | "POSITION ZERO" uses ≈ 707 of 980 user units |
| `.mv__text`     | 50.4  | 242.1 | 908.1 | 172.3 | 24.576 px / 36.864 px, ls −0.246 px |
| lines 1–3       | 50.4  | 242.1 / 302.1 / 362.2 | 908.1 | 52.2 | pitch 60.0 |
| ranks           | 50.4  | 268.4 / 328.5 / 388.5 | 18.0 | 14.3 | 11 px, ls 2.42 px |
| rows            | 86.5  | 242.1 / 302.1 / 362.2 | 279.9 / 316.2 / 358.8 | 47.9 | |
| `.mv__en`       | 50.4  | 454.4 | 340.8 | 38.4  | 12 px / 19.2 px, 2 lines (44ch binds) |

375×812 (no scrollbar; vmin 3.75 px):

| Element         | x    | y     | w     | h     | notes |
| --------------- | ---- | ----- | ----- | ----- | ----- |
| `.mv__inner`    | 18.8 | 0     | 337.5 | 812   | padding-top 121.8 |
| `svg.mv__ttl`   | 18.8 | 121.8 | 209.3 | 21.1  | glyphs ≈ 19.7 px tall (small heading) |
| `text` bbox     | 18.8 | 121.1 | 151.0 | 21.3  | |
| `.mv__text`     | 18.8 | 212.9 | 337.5 | 111.1 | 15 px / 22.5 px |
| lines 1–3       | 18.8 | 212.9 / 251.6 / 290.2 | 337.5 | 33.8 | |
| ranks           | 18.8 | 226.9 / 265.6 / 304.2 | 21.3 | 17.0 | 13 px, ls 2.86 px |
| rows            | 58.1 | 212.9 / 251.6 / 290.2 | 170.9 / 193.0 / 219.0 | 33.5 | |
| `.mv__en`       | 18.8 | 364.0 | 337.5 | 44.8  | 14 px / 22.4 px, 2 lines |

### 8.5 No-3D (`body.no-3d` or no `js-enabled`)

Shared fallback rules (same list M6/M7 use): `.mv` → `position: relative; inset: auto;
opacity: 1; pointer-events: auto; overflow: visible; padding: 9vh 5vw`; `.mv__inner` →
`position: static; inset: auto; transform: none; opacity: 1; width: auto; max-width: 68ch`;
`.mv__ttl-text` → `fill: currentColor; stroke: none`. No controller runs (no inline styles).

**Original bug:** the fallback does not reset `mask-image`, and `--mask-height` is unset
(0 %), so the whole mission block is masked away (only a 3 % sliver at the bottom-left
could show); also `.mv__text` stays `--bg` (dark) on the dark fallback page. Verified by
computing styles with `no-3d` applied. Recommended deliberate deviation: in our no-3D CSS set
`mask-image: none` and use light text colours (`--fg` / `--ink-15`) for `.mv--mission` — flag
it in the PR as a fix, not a fidelity miss.

## 9. Mission layer controller (per animation frame)

### 9.1 Inputs

Called from the main loop every animation frame (not only while visible):
`mission.update(missionIn, calcIn, dt)`, with `dt = min(0.05, rAF delta in s)` (0.016 on
the first frame). Raw (unsmoothed) progress values.

### 9.2 State and update (shared base for `.mv` layers, plus the mission mask)

Constructor: collect `.mv__line` (3), `.mv__marker` (none in mission), `.mv__ttl-text`,
`.mv__en`; set inline `stroke-dasharray: 500; stroke-dashoffset: 500` on the title text;
each line `opacity: 0; transform: translateY(8px)`; `.mv__en` `opacity: 0`;
`inn = 0`, `mag = 0`.

```
update(m, c, dt):
    k   = min(1, 8·dt)
    inn += (m − inn) · k                         // smoothed missionIn
    r   = round(inn)                             // JS Math.round (0.5 → 1)
    tgt = r − (r − inn) · 0.7                    // "magnet": inn<0.5 → 0.7·inn ; inn≥0.5 → 0.3 + 0.7·inn
    mag += (tgt − mag) · k
    o   = mag

    title.strokeDashoffset = 500 · (1 − o)
    title.style --fill     = max(0, (o − 0.55) / 0.45)        // fill-opacity

    for line f in 0..2 (n = 3):
        start = f/n · 0.8                        // 0, 0.2667, 0.5333
        d = clamp((o − start) / 0.1, 0, 1)
        e = 1 − (1 − d)^3                        // ease-out cubic
        line.opacity = e;  line.transform = translateY((1 − e)·8 px)
    (markers: none here; vision uses start + 0.03, ramp 0.5, ease-out quad, background-size e·100% 100%)
    en.opacity = o

    fade    = max(0, 1 − 2·c)
    visible = m > 0.02 and c < 0.98
    root.filter  = blur((1 − fade)·10 px)
    root.opacity = visible ? fade : 0
    root.data-visible = String(visible)

    // mission only:
    root.style --mask-height = max(0, m·100 − 1.5) + "%"      // raw m, not smoothed
```

Values are written as `String(number)` (e.g. `"0.65"`, `blur(0px)`). The layer never sets
`inert` (no focusable content) and has no other listeners.

### 9.3 What it does on screen

- **Mask**: the CSS mask is a 15° linear gradient (direction 15° clockwise from "to top"):
  content is shown where its position along that gradient is below `mask-height`, with a
  3 % soft edge. Gradient length `L = W·sin15° + H·cos15°` (1002.9 px at 1009×768,
  881.4 px at 375×812). It opens from the bottom-left corner in step with the WebGL wipe
  (§5) but with a fixed 15° angle (GL edge: 11.9° desktop, 31.4° phone) and 1.5 % behind the
  raw progress, while the GL wipe trails by its lerps. So the dark text appears only inside
  the white area. Desktop reveal points (raw m, first corner → last corner of each block):
  `.mv__en` ≈ 0.29–0.42, the three lines ≈ 0.38–0.62 (bottom line first), title ≈ 0.60–0.76.
- **Magnet**: `o` follows `m` at 70 % below 0.5 and jumps by 0.3 at m = 0.5 (smoothed by the
  8·dt lerps, time constant ≈ 0.125 s). Settled values: m 0.1 → o 0.07; m 0.3 → 0.21;
  m 0.5 → 0.65; m 0.75 → 0.825; m 1 → 1.
- **Title**: each glyph outline is drawn as a 500-unit dash that slides in
  (`dashoffset 500 → 0`); Chromium restarts the dash pattern per glyph contour, so at
  o ≈ 0.2 every letter shows a partial outline (observed: "POSITION ZERO" as broken
  strokes). The solid fill fades in from o 0.55 to 1 (m > 0.5).
- **Lines**: line 03 rises 8 px and fades in over o 0 → 0.1 (m 0 → 0.14), line 02 over
  o 0.267 → 0.367 (m 0.38 → snapped at 0.5), line 01 at o 0.533 → 0.633 (pops in with the
  magnet jump at m = 0.5, ≈ 0.15 s).
- **Sentence** (`.mv__en`) opacity = o.
- **Exit into calc**: as `calcIn` goes 0 → 0.5 the whole layer fades to 0 and blurs to 10 px
  (linear); `data-visible="false"` from `calcIn` 0.98. Scrolling back reverses everything.

## 10. Theme switch (`body[data-light]`)

### 10.1 Driver

Set on **section change only**: `data-light = String(section ∈ {mission_in, mission, calc,
vision, vision_out})`. (Our `scroll/chrome.ts` + `RUNWAY_ROLES.light` already produce this
set and write it each frame when it changes — equivalent.) It flips at `mission_in`, i.e.
when the wipe is still at 0: for the first part of mission_in the header logo and hamburger
are dark over the still-dark 3D (observed on both sizes; faithful, not a bug to fix).

### 10.2 Every rule keyed to it (complete list from `document.styleSheets`)

```
body[data-light="true"] .header__logo .logo-x polygon   { fill: var(--bg) }
body[data-light="true"] .header__logo .logo-word        { color: var(--bg) }
body[data-light="true"] .hamburger span                  { background: var(--bg) }
body[data-light="true"] .header__nav a                   { color: rgba(5,7,10,.55) }
body[data-light="true"] .header__nav a:hover,
body[data-light="true"] .header__nav a[aria-current="page"] { color: var(--bg) }
body[data-light="true"] .rail__line,
body[data-light="true"] .rail__sub                       { background: var(--ink-70) }
body[data-light="true"] .rail__item[data-active="true"] .rail__line  { background: var(--heat) }
body[data-light="true"] .rail__label                     { color: var(--ink-50) }
body[data-light="true"] .rail__item[data-active="true"] .rail__label { color: var(--bg) }
```

Transitions that animate the switch (base rules): logo polygon `fill 0.5s`, logo word
`color 0.5s`, hamburger spans `background 0.5s` (plus transform/opacity/width 0.3s),
`.header` `color 0.5s …`, nav links `color 0.3s`, rail line/sub `background 0.3s`, rail
label `color 0.3s`. The WhatsApp button, side menu, news HUD and scroll hint have no light
variants.

Our build: `header.css` implements the logo and hamburger with `currentColor` and a single
`body[data-light='true'] .header { color: var(--bg) }` — equivalent result as long as the
`.header` colour transition is 0.5 s (it is) and nothing else in the header inherits
`color` (the button sets its own). Check that the `aria-current` link also turns `--bg`.
`rail.css` already has the four rail rules. No change needed beyond verification.

### 10.3 Other light-theme behaviour outside CSS

- **Binary trail canvas (M11)** switches palette in the same five sections: body glyph
  `rgb(10,116,138)`, "heat" glyph `rgb(188,68,12)`, lead glyph `rgb(20,27,34)` (dark theme:
  `46,230,255` / `255,106,31` / `242,245,247`). Note it for M11; nothing to build in M8 if the
  trail does not exist yet.
- The rail keeps **PROOF** active during `mission_in` (rail group works = works,
  works_outro, mission_in) and switches to POSITION ZERO at `mission` (M2).

## 11. What keeps running through calc and vision (for M9/M10, do not specify them here)

- `missionIn` stays 1 → wipe stays 1 → the mission scene (`#EAF2F5`, dark flat grid with
  scroll parallax, invisible outline group) is rendered every frame behind the calc and
  vision layers; `data-light` stays true through vision_out.
- Main camera stays orthographic (`worksOutro` = 1) and ignores the pointer; mission scene
  uses the dive camera (zoom 1 until service_in).
- Glass X: section `calc` keeps the `mission` motion row; `vision`, `vision_out`,
  `service_in` use the `vision` row (returnForce 1.5) and `uVisionRotate` = lerp(vision, 0.5)
  tilts the glass **and the depth-mask bases** (shared vertex shader) but not the white
  outline lines (`LineBasicMaterial`); the outline quaternion follows the glass.
- The mission scene is also rendered while `visionRot > 0.002` even if the wipe were 0.
- `.mv--mission` fades out over `calcIn` 0 → 0.5; the calc layer (M9) fades in with
  `calcIn`; `.mv--vision` uses the same controller class with (`vision`, `visionOut`).
- `calcIn` is passed to the stage's scroll state by the original but **not used** by the
  stage.

## 12. What differs on phone (375×812)

- Runways scale with the 812 px viewport (§2.4); mission runway uses plain `vh`.
- Same 3D code. The X at ortho scale is **528 px wide on a 375 px screen** (≈ 141 %), the
  ortho view only shows the middle ±1.85 units of the wall (1–2 flat tiles across), and the
  wipe edge is steeper (31.4° vs 11.9°) because the diagonal is defined in uv space.
- DOM mask angle stays 15°, so the text mask and the GL edge disagree more than on desktop
  (text can show slightly outside/inside the white area near the edge).
- Typography: ranks 13 px, lines 15 px, sentence 14 px; title only 209 px wide (62 % of
  337.5), glyphs ≈ 20 px — a small heading.
- No rail (hidden ≤ 768 px), so the light theme only changes the logo, the wordmark and the
  hamburger (header nav is hidden on phones).
- Pointer follow is already off; touch drags only affect the wake.

## 13. Build map (our code)

- `src/gl/stage.ts`
  - Add `updateSceneBlend()` right after `updateWorksMotion()` (before the camera rig):
    `orthoBlend = lerper.follow('worksOutro', scroll.worksOutro, 1)`;
    `pointerFollow = 1 − lerper.follow('camWorksOutro', scroll.worksOutro, 0.5)`;
    `missionVisible = lerper.follow('missionVis', scroll.missionIn, 1.5)`. Layers stop
    setting these (or the fields become read-only outputs).
  - Make `missionScroll` (page lerp, rate 0.5) a stage value shared by the hero grid (×0.1)
    and the mission grid (×1) — today `hero.ts` owns the `'missionScroll'` key.
  - Replace the `missionCamera` render with a `diveCamera` (clone of `orthoCamera`, copied
    each frame; zoom `1 + serviceRot^1.2·7`, y `−0.15·serviceRot`, both identity in M8) used
    when `orthoBlend > 0.5`, else the main camera. Render condition `wipe > 0.002`
    (`|| visionRot > 0.002` arrives in M10).
  - `ScrollState` already has `worksOutro` and `missionIn`; add `calcIn` only if useful for
    M9 (the stage ignores it).
- `src/gl/hero/glass-x.ts`: build the outline group (§7: shared half geometries, base
  ShaderMaterial with the glass vertex shader + constant fragment, `LineSegments` with an
  outline geometry builder, scale 3 groups) and sync it at the end of `update()`; expose
  `outlineGroup`. Leave a hook for the M10 screen plane and dive.
- New `src/gl/mission/mission.ts`: `MissionLayer` (StageLayer) — creates
  `GridTunnel({ dark: true, cylinder: false })`, `resize(14.8)` once (ignore stage resizes),
  adds it and `glass.outlineGroup` to `stage.missionScene`; `update()` sets
  `grid.setScroll(stage missionScroll)`. Or fold this into `HeroLayer`, which owns the glass.
- `src/gl/hero/hero.ts`: use the shared `missionScroll`.
- New `src/ui/mission.ts`: `MvLayer` base (§9.2) + mission subclass (mask). Progress helpers
  `worksOutroProgress`, `missionInProgress`, `calcInProgress` from the runway registry (§2.2).
  dt from `performance.now()` deltas, capped 0.05.
- `src/main.ts`: feed `worksOutro`, `missionIn` (and `calcIn`) to `stage.setScrollState`
  each frame; call `missionLayer.update(missionIn, calcIn, dt)` each frame; add the mission
  stage layer; `initMission(engine)` only when the stage runs (like works).
- New `src/styles/mission.css` (`.mv` shared rules + mission + phone + no-3D incl. the mask
  fix) and import it in `main.ts`.
- `index.html`: `.mv--mission` markup after `.works-layer`.
- `src/styles/header.css`: verify light rules (§10.2); optional: hamburger
  `background` transition is implicit through `currentColor` + `.header` colour transition.
- Tests: extend the Playwright probes with the §14 checks.

## 14. Verification checklist

1. Runway tops/heights per §2.1 at both sizes (±1 px).
2. Probe raw progress at the §2.4 scroll positions: `worksOutro`, `missionIn`, `calcIn` equal
   the formulas (±0.005).
3. `data-section` / `data-light`: works_outro from 6935.2, mission_in + light at 8010.4,
   mission at 8778.4, calc at 10391.2 (1024×768; phone 7326.8 / 8463.6 / 9275.6 /
   10980.8). Light theme flips at the same scrollY as the original ±1 % (PLAN M8 gate).
4. Snap: released near them, the page settles on 8087.2, 8778.4, 9546.4, 11159.2
   (phone 8544.8, 9275.6, 10087.6, 11792.8).
5. Camera: at worksOutro 0 the X is 443 px wide (desktop), at 1 → 499 px, upright,
   centred 14 px below mid-screen; moving the pointer no longer shifts the scene after the
   outro; scrolling back above it restores drift and perspective.
6. Works outro frames (0.25 / 0.75): flattened Peak Leads panel then flat spinning slabs; at
   the snap stop a face-on flat X over flat wall tiles, plus a small white bottom-left
   triangle.
7. Wipe: edge from bottom-left; passes the centre at missionIn ≈ 0.5; edge angle ≈ 12° on
   desktop, ≈ 31° on phone; hard edge at rest, soft while moving; reverses on scroll up.
8. Mission rest frame: white centre, light-blue corners, grey `+` every ≈ 158 px (desktop) /
   167 px (phone), one cross on the vertical centre line, no visible X outline, almost
   invisible grid; crosses drift down and lines drift up slightly while scrolling.
9. DOM text diff of `.mv--mission` vs §8.1 (curly ’, "03/02/01" order).
10. Boxes ±1 px vs §8.4 at both sizes (fonts loaded, settled at mission top).
11. Motion probe of the controller (step `missionIn` 0 → 1 in 0.05 steps, wait to settle):
    title dashoffset `500·(1 − o)`, `--fill`, line opacities/transforms, en opacity,
    `--mask-height = max(0, 100m − 1.5)%` per §9.2 (±0.02); the magnet jump at m = 0.5.
12. calcIn 0.25 → layer opacity 0.5, blur 5 px; calcIn 0.5 → 0 / 10 px; `data-visible` false
    from 0.98.
13. Light theme: logo polygon + word `rgb(5,7,10)`, hamburger spans `rgb(5,7,10)`, nav
    `rgba(5,7,10,.55)`, rail per §10.2; transitions 0.5 s / 0.3 s; everything returns when
    scrolling back into works_outro.
14. Mission scene keeps rendering through calc and vision (frame shows the light scene
    behind calc/vision copy) and the camera stays ortho.
15. No-3D: mission block visible in the flow with readable colours (our deliberate fix,
    §8.5); no console errors.

## 15. UNKNOWN

- **"Teal glass tiles"**: no tile/split code exists for the outro (all `worksOutro` uses
  were read). We are confident the look comes from the ortho-flattened wall (§1); if the
  reviewers expected a separate effect, it does not exist in this bundle build.
- **Live timing** (lerp feel, wipe speed, X settling) is read from code; frames were taken
  with a scroll "hold" to defeat the snap, not as continuous motion probes.
- **SVG stroke-dash per glyph**: Chromium restarts the 500-unit dash on every glyph contour
  (observed). Firefox/WebKit may dash the text differently; not checked.
- **Outline visibility**: white lines on a white-clipping background make the outline
  invisible in mission; whether that is intended (it matters later, in vision/service) is
  not knowable from the page.
- **No-3D mask bug** (§8.5): original hides the mission block in the fallback; we propose
  fixing it — product decision.
- **DOM mask vs GL wipe angle** differ (15° fixed vs uv-space diagonal); the mismatch is the
  original's, most visible on phones. We replicate it.
- **Colour pipeline** of the light background (linear clear colour written unconverted,
  ×1.3 in the final pass) follows M4; the exact corner tint was only compared by eye.
- Tablet / short-landscape layouts of `.mv` (only the 768 px breakpoint exists) were not
  captured (M13).
