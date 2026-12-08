# M5 spec: KV hero (first screen after the loader)

Read from the original's running page and its shipped bundle (device browser, 8 Dec 2026),
at 1024×768 desktop and 375×812 phone emulation. Numbers below are the original's; the code
that implements them is ours. Everything plugs into the M4 stage (`src/gl/stage.ts`): the
noise texture, cursor wake, animator, lerper, camera rig and post chain described in
`docs/spec/m4-webgl.md` are reused, not redefined.

## 1. What the hero is

| Piece            | Kind                           | Lives in                              | Section-dependence                          |
| ---------------- | ------------------------------ | ------------------------------------- | ------------------------------------------- |
| Noise texture    | 64² GPU texture, every frame   | shared input                          | always                                      |
| Environment map  | 6 × 512² canvases → cube map   | shared input (glass X)                | always                                      |
| XERO texture     | 1204 × 250 canvas, blocky font | shared input (wall + 2D wordmark)     | always                                      |
| Noise **wall**   | instanced tiles on a half cylinder | main scene, renderOrder −1000     | always (later sections add works art to it) |
| **Grid tunnel**  | two planes bent onto the cylinder | main scene, −999 / −998            | always                                      |
| **2D wordmark**  | flat 28-wide plane, bright white | main scene, −900                    | alpha 1 in kv, 0 elsewhere (0.5 s)          |
| **Glass X mark** | two extruded halves, refraction | main scene, drawn in a second pass   | reused by every later section               |
| `.kv-intro`      | fixed HTML text block          | `.content-wrap`                       | fades out over the first 3.5 % of works-intro |
| `.news-hud`      | fixed HTML aside, 3 posts      | `.content-wrap`                       | visible only in section `kv`; hidden ≤ 949 px |
| `.scroll-hint`   | fixed HTML label + animated line | `.content-wrap`                     | visible only in section `kv`                |

Main scene contents are exactly: wall mesh, grid group, wordmark plane, X mark (no other
object is ever added to the main scene). Background `#000`.

Reference frame (1024×768, kv, at rest): a dark curved wall of square tiles with faint
grid lines and small `+` crosses curving away at the sides; a huge bright white **XERO**
across the middle (glyphs ≈ 75 % of the width, centre ≈ 6 % above screen centre); a big
dark glassy **X** (≈ 50 % of the width) centred just below the middle, through which the
wordmark and wall are seen (brightened, slightly torn/frosted, with thin rainbow fringes
on bevelled edges); the intro text bottom-left, the news panel bottom-right, the scroll
hint bottom-centre.

## 2. Camera, timing and inputs (kv values)

Everything here is already in the M4 stage; listed so the hero can be checked against it.

- Camera: perspective, base fov `35 + 18 / aspect`, at `z = 10 − 0.5·kvZoom`, fov
  `base − 4·kvZoom`, looks at the origin, offset toward the pointer by
  `pointerNdc · 0.5 · follow` (lerp factor `min(3·dt, 1)`). In kv, `kvZoom = 1` → z 9.5,
  fov `base − 4`. `follow = 1 − lerp(worksOutro)` = 1 in kv.
- Time `t` = stage clock elapsed seconds (starts at the first drawn frame); `dt ≤ 1/30`.
- `pointerNdc` from `pointermove` (`clientX/innerWidth·2−1`, `−(clientY/innerHeight)·2+1`).
  On touch screens only drags produce it; there is no other phone-specific GL code.
- Section names and switch points: M2. kv → works_intro when works-intro's top passes the
  viewport bottom (scrollY > 100 px at any size, since kv is `100svh` + 100 px margin);
  back to kv when scrolling above that.
- On every section change (`changeSection(name)`), in this order:
  1. `glassX.setSection(map(name))`, map: `kv→kv`, `works_intro→works_intro`,
     `works|works_outro→works`, `mission_in|mission|calc→mission`,
     `vision|vision_out|service_in→vision`, `service|cognexa→service`, else `default`.
  2. animate `kvZoom` → `name == 'kv' ? 1 : 0` over **1 s**.
  3. animate `wordmark2D` → `name == 'kv' ? 1 : 0` over **0.5 s**.
  Both use the animator's default ease (normalised tanh S-curve, k = 6; M4). Register
  `wordmark2D` with initial value 1.
- Scroll values fed per frame (M4 `ScrollState`): `pageScroll = lenis.scroll / innerHeight`
  (our `page`), `lenisVelocity = lenis.velocity` (our `velocity`). The stage lerps them:
  `missionScroll = lerp('missionScroll', pageScroll, rate 0.5)`,
  `lenisVel = lerp('lenisVel', clamp(lenisVelocity, −30, 30), rate 0.5)`.

### Per-frame order (hero-relevant parts)

1. animator.update, lerper.update; read lerped values above.
2. `noise.render(t)`; cursor wake update.
3. Camera rig (M4).
4. `glassX.hover(pointerNdc)`; `glassX.update(dt, lenisVel)`; glass uniforms
   `uVisionRotate`, `uServiceRotate` (0 in kv); `glassX.setDive(serviceRot)` (0 in kv).
5. `wall.setWorksTitleProgress`, `wall.setWorksProgress` (0 in kv), `wall.update(t)`.
6. `grid.setScroll(missionScroll · 0.1)`.
7. `wordmark.uAlpha = animator.wordmark2D`.
8. Render (section 8).

## 3. Shared inputs

### 3.1 Noise texture (`noise`)

Full-screen pass into a **64 × 64** half-float target, linear filtering, **repeat** wrap,
re-rendered every frame with `uTime = t`; `uScreenAspectRatio` = canvas aspect (set on
resize). Uses standard 3D simplex noise (Ashima/McEwan `snoise`, output ≈ −1…1).

```
p      = vUv * vec2(aspect, 1) - 0.5
q      = p * 0.5
T      = uTime * 0.1
wx     = simplex(q + 1234, T)            // vec3(q.x+1234, q.y+1234, T)
wy     = simplex(q + 5678, T + 10)
w      = p * 0.6 + vec2(wx, wy) * 0.7     // warped coordinate
r      = simplex(w + 1, T)
g      = simplex(w + 2, T + 1)
b      = simplex(w + 3, T + 2)
a      = simplex(p + wx, uTime * 0.005 + 3)   // very slow channel (the "zebra" source)
out    = vec4(r, g, b, a) * 0.5 + 0.5
```

### 3.2 Environment cube map (`envMap`)

Six 512 × 512 2D canvases → `CubeTexture` in face order **+X, −X, +Y, −Y, +Z, −Z**,
colour space sRGB. Each face is painted, then every pixel gets the same random offset
`(rand − 0.5) · 8` added to R, G and B (grain). Coordinates are in px of the 512 face
(S = 512). Helpers:

- **flat(v)**: fill `rgb(v,v,v)`.
- **vgrad(top, bottom)**: vertical linear gradient grey `top` → `bottom` over the face.
- **window(cx, cy, r, divisions)**: clip to an octagon (8 vertices at angle
  `k/8·2π + π/8`, radius r); fill a radial gradient white (0) → 235 grey (0.85) → 200 (1);
  then draw a grid of `divisions` cells each way across the 2r square, lines
  `rgba(40,40,40,0.55)`, width `max(1, 2r/divisions·0.15)`.
- **glow(cx, cy, r)**: disc of radius r with radial gradient `rgba(255,255,255,1)` →
  `rgba(240,240,240,0.9)` at 0.4 → `rgba(240,240,240,0)` at 1.

| Face | Content                                                                                                                                                                                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| +X   | vgrad(208, 172); triangle `rgb(24)` (S,0)–(0.62S,0)–(S,0.3S); glow(0.94S, 0.48S, 18); strip `rgb(150)` x 0.965S…S, full height                                                                                                                                                                                |
| −X   | flat(26); rect `rgb(45)` (0.1S, 0.45S, 0.1S × 0.4S); rect `rgb(60)` (0.3S, 0.55S, 0.14S × 0.3S); triangle `rgb(190)` (0.35S,S)–(S,S)–(S,0.86S); window(0.76S, 0.22S, 0.19S, 12)                                                                                                                              |
| +Y   | flat(32); diagonal lattice: for x0 from −S to 2S step 42: lines (x0,0)→(x0+0.5S,S) and (x0,S)→(x0+0.5S,0), `rgba(20,20,20,0.6)`, width 3; glow(0.52S, 0.5S, 6)                                                                                                                                              |
| −Y   | vgrad(196, 176); triangle `rgb(28)` (0,S)–(0,0.8S)–(0.18S,S)                                                                                                                                                                                                                                                 |
| +Z   | vgrad(205, 175); dark "curtain" `rgb(28)`: path (0,0)→(276,0), cubic Bézier with controls (206, 0.35S) and (256, 0.7S) to (236, S), → (0,S), close; window(0.07S, 0.3S, 0.13S, 10); rect `rgb(205)` (0.38S, 0.3S, 0.1S × 0.42S); glow(0.27S, 0.42S, 12)                                                       |
| −Z   | flat(40); rect (0,0, 0.36S × S) filled with horizontal gradient 200 → 160 over x 0…0.4S; rect `rgb(185)` (0, 0.82S, S × 0.18S); rect `rgb(22)` (0.62S, 0.55S, 0.2S × 0.3S); rect `rgb(58,40,34)` (0.84S, 0.6S, 0.13S × 0.25S); window(0.52S, 0.16S, 0.21S, 12)                                              |

It reads as a grey studio: bright windows, light panels and dark wedges, which become the
streaks and highlights on the glass.

### 3.3 XERO texture (blocky lettering)

A 2D canvas **1204 × 250**, transparent, letters filled `#fff`. Converted to a
`CanvasTexture`: sRGB, anisotropy 4, wrapS/wrapT **repeat**, default mipmapped filtering,
flipY default (true).

Layout (`size` = 190 px letter height, `stroke = 0.22·size` = 41.8 px, `gap = 0.2·size`
= 38 px). Width factors: X 1.1, E 0.9, R 0.95, O 1.0 (others used elsewhere: A 1.15, W
1.35, M 1.3, I 0.34, L 0.82, C 0.92, H 1, K 1, S 0.92, V 1.1; unknown letters 1). Total
width = Σ(size·factor) + 3·gap = 864.5 px; first letter starts at x = (1204 − 864.5)/2,
letters top at y = (250 − 190)/2 = 30. Letter boxes (w = size·factor, h = size, stroke a):

- **X**: one 16-vertex polygon (same outline as the 3D mark, §6.1) centred in its box,
  arm width `0.34·w` horizontally and `0.34·h` vertically.
- **E**: rects (0,0,a,h), (0,0,w,a), (0,(h−a)/2, 0.82w, a), (0,h−a,w,a).
- **R**: rects (0,0,a,h), (0,0,w,a), (w−a,0,a,0.5h), (0,0.5h−a/2,w,a); leg quad
  (0.45w,0.5h)→(0.45w+a,0.5h)→(w,h)→(w−a,h).
- **O**: rects (0,0,w,a), (0,h−a,w,a), (0,0,a,h), (w−a,0,a,h).

Glyphs fill ≈ 71.8 % of the texture width (x 169.75…1034.25).

## 4. Noise wall

### 4.1 Geometry

- Base: a box 1 × 1 × 0.005 with 2 × 2 × 1 segments (position, normal, uv, index), drawn
  as an **instanced** geometry.
- Instances: a random quadtree over the unit square (−0.5…0.5): start with the whole
  square at depth 1; recursively split into 4 children (offset ±size/4, size/2,
  depth + 1); a cell becomes a tile when depth ≥ 4, or at depth 3 with probability 0.5.
  So 16 cells of ¼ either stay whole or split into four ⅛ tiles (16–64 tiles). Per
  instance: `instancePosition` (x, y, 0), `instanceScale` (size, size),
  `instanceID` = 4 uniform randoms, `instanceDepth` (3 or 4). Generated once at load
  (`Math.random`, differs per visit).
- Material: ShaderMaterial, **transparent**, **double-sided**, depth test/write default
  (on). `frustumCulled = false`, `renderOrder = −1000`.

### 4.2 Uniforms and their drivers

| Uniform                  | Value / driver                                                                 |
| ------------------------ | ------------------------------------------------------------------------------ |
| `uScale` (vec3)          | (S, S, 1), S = `max(h, h·aspect)`, `h = 2·|camera.z|·tan(camera.fov/2)` at resize time (camera z is 10 at the first resize, 9.5 later in kv; fov = base fov). ≈ the visible width at the origin. |
| `uScreenResolution`      | canvas size in px (DPR-capped)                                                  |
| `uScreenAspectRatio`     | width / height                                                                 |
| `uTime`                  | t                                                                              |
| `uPointerTex`            | cursor-wake texture (M4)                                                        |
| `uPatternCurrent/Next`   | two of the three pattern textures (§4.5)                                        |
| `uPatternSelect`         | 0/1 (§4.5)                                                                     |
| `uUVShift`, `uUVShiftPower`, `uUVShiftHash` | glitch timers (§4.5)                                       |
| `uBlackOut`, `uBlackOutHash` | glitch timers (§4.5)                                                       |
| `uLogoTex`               | XERO texture                                                                   |
| `uLogoDisplayType`       | 0, 1 or 2, re-rolled by the blackout timer                                      |
| `uWorksTitleTex`, `uWorksTitleProgress` | WORKS atlas + works-intro progress (lerp rate 0.3) — 0 in kv (M6) |
| `uScroll`, `uScrollPage`, `uWorks1/2Tex`, `uWorks1/2Loaded`, `uWorks1/2Aspect` | works art (M7) — loaded = 0 in kv |

The wake quirk: the original binds the wake texture once at construction, so the wall and
mix pass read one fixed buffer of the ping-pong pair (updated every other frame). Binding
the current wake texture each frame (as our stage does) is visually equivalent.

### 4.3 Vertex shader

```
// tile shape
pos      = position
pos.xy  *= 1 - 0.003 * 2^instanceDepth          // seams: 0.976 (depth 3) / 0.952 (depth 4)
pos.xy  *= instanceScale
flatLocal = pos

// where the tile centre is on screen (for wake and works sweep)
c        = project(modelView * vec4(instancePosition * uScale, 1))   // NDC
tileUv   = c.xy * 0.5 + 0.5
wake     = texture(uPointerTex, tileUv)
vDisplayWorks = smoothstep(0, 0.3, -tileUv.x + uScroll * 4 * 1.6) * smoothstep(1, 0.9, uScroll)  // 0 in kv
vPatternSelect = step(0.5, uPatternSelect)

// bend the unit layout onto a half cylinder of radius R = S/2 around the origin
p        = pos + instancePosition                  // x, y in −0.5…0.5
theta    = p.x * PI                                // −π/2 … π/2
world.x  = R * sin(theta) + p.z * cos(theta)
world.y  = p.y * S * 1.5                           // wall is 1.5·S tall
world.z  = −R * cos(theta) + p.z * sin(theta)      // p.z = box depth (±0.0025)
gl_Position = projection * modelView * world

vSideFace = abs(normal.z)                         // 1 front/back faces, 0 box sides
vEmitSide = length(wake.xy)
vUv       = uv                                    // per-face box uv
vGlobalUv = instancePosition.xy + 0.5 + (uv − 0.5) * instanceScale   // 0…1 over the wall
vInstanceID = instanceID

// "flat" screen uv: project the UNBENT layout at half size so patterns read as flat images
flatWorld = (flatLocal + instancePosition) * vec3(S, S, 1)
f         = project(modelView * vec4(flatWorld * 0.5, 1))
vScreenUv = f.xy * 0.5 + 0.5

// per-tile UV-shift glitch (hash quantised to 5 states)
hq    = floor(uUVShiftHash * 5) / 5
shift = (vec2(hash(id.xy + hq), hash(id.xy + hq + 10)) − 0.5)
        * uUVShiftPower * step(hash(id.xy + hq), uUVShift)
vScreenUv += shift

bq        = floor(uBlackOutHash * 5) / 5
vBlackOut = step(hash(id.xy + bq), uBlackOut)
// hash(v) = fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453)

// WORKS field uv (M6) and works-art uvs (M7) are also computed here; they are not
// visible in kv. Summary: WORKS uv = rotate((vScreenUv − 0.5)·(aspect,1), −0.05 rad)
// / (4·cellW, 4·cellH), cellW = aspect/6, cellH = cellW/2.909, x += progress·0.12, + 0.5.
```

### 4.4 Fragment shader

```
o = vec4(0, 0, 0, 1)
bandVis = smoothstep(0.1, 0.3, worksTitle) * smoothstep(1, 0.9, worksTitle)   // 0 in kv

// pattern
o.rgb  = mix(texture(uPatternCurrent, vScreenUv), texture(uPatternNext, vScreenUv), vPatternSelect).rgb
o.rgb *= 1 − bandVis * 0.5
o.rgb *= 1 − vBlackOut

// XERO tiling (texture aspect k = 1204/250 = 4.816)
if displayType == 0:            // 2 rows per wall, rows wobble sideways
    u = vGlobalUv − 0.5;  u.y *= k;  u += 0.5
    tile = u * 2
    tile.x += sin(floor(tile.y) * 3 + uTime) * 0.1
    logoUv = fract(tile) * 1.3
else if displayType == 1:       // rows scroll in opposite directions, centre row empty
    u = (vGlobalUv − 0.5);  u.y *= k;  u *= 1.1;  u += 0.5
    u.x += uTime * 0.05 * sign(floor(u.y))
    logoUv = fract(u)
    if floor(u.y) == 0: logoUv = (0, 0)
else:                           // per tile: the X glyph alone, scrolling up, random size/speed
    u = vUv − 0.5;  u.x /= k;  u += 0.5
    u.y = fract(u.y − uTime * 0.5 * id.x)
    u = (u − 0.5) * (1.3 + id.z * 5) + 0.5
    u.x −= 0.38
    if u.x > 0.23 or u.x < 0 or u.y outside 0…1: u = (0, 0)
    logoUv = u
logo     = texture(uLogoTex, logoUv)
logoMask = step(0.5, logo.a) * step(0, logoUv.y) * step(logoUv.y, 1)
o.rgb   += logoMask * 0.2 * (1 − bandVis)

// works art (M7): mixed in by vDisplayWorks (0 in kv); WORKS band (M6) added below

o.rgb *= smoothstep(1.9, 0.1, length(vUv − 0.5))                  // per-tile falloff
o.rgb += worksBand * 0.45                                          // 0 in kv
dots   = smoothstep(0.5, 0.2, length(fract(vGlobalUv * 414) − 0.5))  // 1800·0.23 = 414 dots across
o.rgb *= mix(dots, 1, 0.6) * 0.9                                   // dot-matrix screen
o.rgb *= smoothstep(0.55, 0.05, length(vGlobalUv − 0.5))           // wall vignette

o.rgb *= vSideFace
o.rgb *= 1 + min(vEmitSide * 2.2, 1.4)                             // tiles brighten in the cursor wake
o.rgb += (1 − vSideFace) * 0.9 * vEmitSide * (0.08 + vDisplayWorks) // box sides glow (sides are 0.005 thick, barely visible)
o.rgb *= 0.5
gl_FragColor = o                                                   // alpha 1
```

### 4.5 Patterns and glitch timers

Three full-screen passes reading the noise texture at their own `vUv` (0…1), each into a
half-float, linear, **repeat**-wrapped target sized
`round(canvasPx · 0.5 · ratio)` (re-sized on resize). Both the current and next pattern
are re-rendered every frame.

| #   | Name    | ratio | Colour (n = noise sample)                                                                                                                         |
| --- | ------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | cyan    | 0.3   | `(smoothstep(0.5,1,n.r)·0.10, smoothstep(0.2,1,n.g)·0.66, smoothstep(0,1,n.b)·0.90)` — deep teal/blue clouds                                     |
| 1   | zebra   | 0.8   | `step(0.5, fract(n.a · 9))` — black/white contour bands                                                                                          |
| 2   | palette | 0.8   | start `(0.020,0.027,0.039)`; mix to `(0.180,0.902,1.000)` by `smoothstep(0.42,0.92,n.a)`; mix to `(1.000,0.416,0.122)` by `smoothstep(0.82,1,n.g)` |

Glitch parameters by the **displayed** pattern (`next`): #0 → blackOut 0, blackOutRandom 0,
uvShift 0; #1 and #2 → blackOut 0, blackOutRandom 0.5, uvShift 0.5.

State at start: current = 2, next = 1, `uPatternSelect = 0` (so the palette pattern
shows first). Timers (in stage seconds): `nextPatternAt = 1.5`, `nextBlackoutAt = 1`,
`nextUvShiftAt = 0.5`. Each `wall.update(t)`:

1. **Pattern switch** when `t ≥ nextPatternAt`: current ← next; next ← random of 3, bumped
   to `(i+1) mod 3` if equal to current; bind textures; set `uPatternSelect = 0`, then set
   it to 1 after a 16 ms timeout; `nextPatternAt = t + 1 + rand`. Net effect: a hard cut
   to a different pattern every 1–2 s (the very first switch shows zebra for one frame).
2. **Blackout** when `t ≥ nextBlackoutAt`: `uBlackOut = blackOut + rand·blackOutRandom`
   (fraction of tiles blacked out, 0–0.5); animate `uBlackOutHash` from its value to a new
   random over 0.3 s; `uLogoDisplayType = floor(rand·3)`; `nextBlackoutAt = t + 1 + rand`.
3. **UV shift** when `t ≥ nextUvShiftAt`: `uUVShift = uvShift` (0 or 0.5 = fraction of
   tiles shifted); animate `uUVShiftPower` to a new random (0–1) over 0.8 s and
   `uUVShiftHash` to a new random over 0.3 s; `nextUvShiftAt = t + 0.1 + rand·5`.
4. Tween evaluation each frame: `from + (to − from)·(1 − (1 − s)³)`,
   `s = min(1, (t − t0)/dur)`. Hash values are quantised to 5 levels in the shader, so tiles
   change in jumps.

## 5. Grid tunnel

Group of two meshes sharing one uniform set; both ShaderMaterial, transparent, depth test
and depth write **off**, double-sided, `frustumCulled = false`.

| Mesh    | Geometry               | renderOrder | Shader  |
| ------- | ---------------------- | ----------- | ------- |
| lines   | plane 1 × 1, 64 × 64 segments | −999 | lines   |
| crosses | plane 1 × 1, 8 × 8 segments   | −998 | crosses |

Uniforms (hero instance: light, cylinder): `uScale` (S, S, 1) computed exactly like the
wall's, `uCylinder = 1`, `uGrid = (64, 64)`, `uScroll = missionScroll · 0.1`,
`uColor = (1, 1, 1)`, `uAlpha = 0.5`. (A dark, flat instance with `uColor = 0`,
`uAlpha = 0.1`, scroll = missionScroll is used by the mission scene, M8.)

```
// vertex
theta = position.x * PI
if uCylinder: p = vec3(sin(theta)*0.5*S, position.y*S*1.5, −cos(theta)*0.5*S) * 0.985   // just inside the wall
else:         p = vec3(position.x*S, position.y*S, 0)

// lines fragment
g     = vUv * uGrid;  g.y −= uScroll * 1.5
cell  = fract(g)
line  = max(smoothstep(0.46, 0.5, |cell.x − 0.5|), smoothstep(0.46, 0.5, |cell.y − 0.5|))
out   = vec4(uColor, uAlpha * line * 0.2)                 // peak alpha 0.1

// crosses fragment
p     = fract(vUv * 9 + vec2(0, uScroll * 0.1)) − 0.5
armH  = smoothstep(0.003, 0.0015, |p.y|) * step(|p.x|, 0.028)
armV  = smoothstep(0.003, 0.0015, |p.x|) * step(|p.y|, 0.028)
out   = vec4(uColor, max(armH, armV) * 0.3)
```

64 × 64 cells over the half cylinder; 9 × 9 small `+` marks. Scroll moves the lines by
0.15 cells per viewport height scrolled (negligible inside kv).

## 6. Glass X mark

### 6.1 Outline

Mark-local units: width `W = 0.4333`, height `H = 0.3764`, thickness `D = 0.106`.
`hw = W/2`, `hh = H/2`, arm widths `ax = 0.34·W`, `ay = 0.34·H`. Inner notch offsets:

```
k1 = (hw − ax) / (2hw − ax);   ny = hh − k1·(2hh − ay)   // top/bottom notch depth (≈ 0.12798)
k2 = (hh − ay) / (2hh − ay);   nx = hw − k2·(2hw − ax)   // side notch depth (≈ 0.14732)
```

16 vertices, clockwise from top-left:

```
P0 (−hw,  hh)   P1 (−hw+ax,  hh)  P2 (0,  ny)   P3 (hw−ax,  hh)
P4 ( hw,  hh)   P5 ( hw,  hh−ay)  P6 (nx, 0)    P7 (hw, −hh+ay)
P8 ( hw, −hh)   P9 ( hw−ax, −hh)  P10 (0, −ny)  P11 (−hw+ax, −hh)
P12 (−hw, −hh)  P13 (−hw, −hh+ay) P14 (−nx, 0)  P15 (−hw, hh−ay)
```

The mark is **split along its top-left → bottom-right diagonal** (P0–P8) into two closed
halves: upper = P0…P8, lower = P8…P15, P0. Split direction (unit normal of that diagonal,
pointing up-right): `perp = (hh, hw) / hypot(hh, hw)`.

### 6.2 Meshes

- Each half: `ExtrudeGeometry(shape, { depth: D − 2b, bevelEnabled: true,
  bevelThickness: b, bevelSize: 0.9·b, bevelSegments: 3, curveSegments: 8 })` with
  `b = 0.019·W` (≈ 0.00823), then translated so it is centred on z = 0. UVs are replaced
  by planar ones over the full mark box for every vertex: `u = (x + hw)/W`,
  `v = (y + hh)/H`.
- Hierarchy: `glassX` (Object3D) — scale **4**, position **(0, −0.15, 0)**, added to the
  main scene. Child `mesh` (Group) — scale **3**, its quaternion is the animated rotation.
  Children: upper and lower half meshes, both `renderOrder 101`, one shared material.
  World size: 5.20 wide × 4.52 tall × 1.27 deep, centred at y −0.15.
- Half offsets (mesh-local): upper at `+perp·split`, lower at `−perp·split`,
  `split = ss(0, 0.45, dive)·0.085 + ss(0.4, 1, dive)^1.5 · 1.15` (ss = smoothstep);
  0 in kv (dive = 0).
- Material: ShaderMaterial, transparent (output alpha is 1), depth test/write on.

### 6.3 Uniforms

| Uniform              | Value                                                     |
| -------------------- | --------------------------------------------------------- |
| `uBackTex`           | `rtBack` (scene without the mark, 512 × 512, §8)          |
| `uBackRes`           | canvas size in px (so `gl_FragCoord / uBackRes` is 0…1)   |
| `uNoiseTex`          | noise texture (§3.1)                                      |
| `uEnvMap`            | env cube (§3.2)                                           |
| `uRoughness`         | 0.1                                                       |
| `uNoiseScale`        | 9                                                         |
| `uMaterialColor`     | (255, 255, 255) — divided by 255 in the shader            |
| `uVisionRotate`      | lerp(vision, rate 0.5) — 0 in kv                          |
| `uServiceRotate`     | lerp(serviceIn, rate 1) — 0 in kv                         |
| `uScreenAspectRatio` | canvas aspect (declared, not used by the shader)          |

### 6.4 Vertex shader

```
tiltA = (uVisionRotate * 0.12 + uServiceRotate * 0.1) * PI/2
pos.xz = rotate(pos.xz, tiltA)          // GLSL idiom: v.xz *= mat2(c, s, −s, c)
pos.yz = rotate(pos.yz, −0.08*uVisionRotate − 0.05*uServiceRotate)
mv = modelView * pos
gl_Position = projection * mv
vUv = uv;  vNormal = normalMatrix * normal (NOT rotated by the tilt);  vViewPos = −mv.xyz
```

(`rotate` here means the row-vector product `v * mat2(cos a, sin a, −sin a, cos a)`, i.e.
`(x cos a + y sin a, −x sin a + y cos a)`.)

### 6.5 Fragment shader

```
screenUv = gl_FragCoord.xy / uBackRes

// patchy frost
n1    = texture(uNoiseTex, vUv * uNoiseScale)
n2    = texture(uNoiseTex, vUv + (n1.xy − 0.5) * 2)
rough = smoothstep(0.3, 0.8, n2.g) * uRoughness           // 0…0.1

N    = normalize(vNormal)
bend = N.xy * (1 − N.z * 0.7)                              // ≈ 0 on the flat faces, strong on bevels/sides

// 8-tap chromatic refraction of the scene behind
acc = 0
for i in 0..7:
    slide   = 0.010 + hash(screenUv + i*0.2) * 0.012
    scatter = (vec2(hash(screenUv + i*0.1), hash(screenUv + i*0.2)) − 0.5) * rough * 0.3
    r = texture(uBackTex, screenUv + scatter − bend*(0.1 + slide    )).r
    g = texture(uBackTex, screenUv + scatter − bend*(0.1 + slide*2.0)).g
    b = texture(uBackTex, screenUv + scatter − bend*(0.1 + slide*4.0)).b
    acc += vec3(r, g, b) * 0.9
col = acc / 8

V = normalize(vViewPos)                // surface → camera, view space
L = normalize(vec3(−1, 0.8, −1))
Hv = normalize(V + L)
col += ggx(dot(N, Hv), 0.003 + rough * 0.4)
       // ggx(d, r): a = r²; a2 = a²; if d² ≤ 0 → 0; den = d²(a2 − 1) + 1; return a2 / (PI·den²)
F   = 0.1 + 0.9 * (1 − dot(V, N))^5    // Schlick, f0 = 0.1
env = textureCube(uEnvMap, reflect(V, N)).rgb     // view-space direction, no inverse view rotation
col += mix(col, env, F*0.9) * (1 − F)
col += env * 0.06
col *= 1.2
col *= uMaterialColor / 255
gl_FragColor = vec4(col, 1)
```

Face-on (F ≈ 0.1) this gives roughly `1.2·(1.82·background + 0.14·env)`: the glass shows the
wall and wordmark brighter than around it, with env-map streaks, a sharp specular glint and
RGB-split fringes along the bevels.

### 6.6 Motion (all sections)

Per-section table (`intensity`, `baseSpeed`, `returnForce`, `scrollSpin`, `hoverMult`):

| Section      | intensity | baseSpeed | returnForce | scrollSpin | hoverMult |
| ------------ | --------- | --------- | ----------- | ---------- | --------- |
| default      | 0         | 0         | 2           | 0          | 0         |
| **kv**       | 0         | 0         | 2           | 0          | **1**     |
| works_intro  | 1         | 0.5       | 0.4         | 0.001      | 0.2       |
| works        | 1         | 0.5       | 0.1         | 0.001      | 0.2       |
| mission      | 0         | 0         | 2           | 0          | 0         |
| vision       | 0         | 0         | 1.5         | 0          | 0         |
| service      | 0         | 0         | 1.8         | 0          | 1         |

`setSection(s)` stores s and sets `worksRotateTarget = intensity`.

`hover(x, y)` every frame with the pointer NDC (skipped on the very first call, which only
stores the position):

```
cfg = table[section]
s   = 0.01 * max(0, 1 − 1.5*min(1, hypot(x, y))) * cfg.hoverMult   // only near the centre (|p| < 0.667)
dx  = (x − prevX) * 10;  dy = (y − prevY) * 10                      // per-frame pointer delta
euler.x −= dy * s * (1 − worksRotate*0.7)
euler.y += dx * s
prev = (x, y)
```

`update(dt, lenisVel)` every frame:

```
worksRotate += (worksRotateTarget − worksRotate) * min(1, 3*dt)
euler.xy    *= (1 − dt)                                  // angular velocity decays (~1 s)
mesh.quaternion = quat(euler, order XYZ) * mesh.quaternion          // premultiply
spin = −dt*cfg.baseSpeed*worksRotate − lenisVel*cfg.scrollSpin
if spin ≠ 0: mesh.quaternion = axisAngle(Y, spin) * mesh.quaternion
mesh.quaternion = slerp(mesh.quaternion, identity, min(1, dt*cfg.returnForce*(1 − worksRotate*0.8)))
if quaternion.w < 0: negate it
// dive / split / unfold (service, §6.7) — all 0 in kv
```

So in kv the X sits upright and still; dragging the cursor across the middle of the screen
flicks it around X/Y (an angular impulse proportional to pointer speed), it spins on a
little, then springs back to face the camera (return factor `2·dt` per frame).

### 6.7 Other sections (brief; specified in later milestones)

- works_intro / works: the X spins continuously about Y (−0.5 rad/s once `worksRotate`
  reaches 1) plus `0.001 · lenisVel` rad per frame, weak return and hover.
- vision: tilt via `uVisionRotate`; service_in: `uServiceRotate` and `setDive(serviceRot)`
  — halves part along `perp`, a light "screen" plane between them unfolds and grows to
  cover the screen (`uCover`), revealing the service scene (M10).
- An **outline group** (same halves as white `LineSegments` of front/back edges and
  vertical edges, plus depth-only bases coloured `(0.8431, 0.8588, 0.8627, 0)`, and the
  screen plane) lives in the **mission scene**, copies the mark's position, scale and
  rotation each frame, and is what the light sections show (M8/M10).

## 7. 2D wordmark plane

- Plane geometry **28 × 28·(250/1204) = 28 × 5.814**, at **(0, 1, −15)**,
  `renderOrder = −900`, ShaderMaterial transparent, depth test and depth write **off**.
- Shader: `gl_FragColor = vec4(vec3(1.5), texture(uTex, vUv).a * uAlpha)` with the XERO
  texture; `uAlpha` = animator `wordmark2D` (1 in kv; 0.5 s to 0 on leaving, 0.5 s back).
  The 1.5 white (× 1.3 in the final pass) exceeds the bloom threshold, so XERO glows.
- Scale (on resize): landscape (`aspect ≥ 1`) 1. Portrait:
  `halfW = (9.5 − (−15)) · tan((baseFov − 4)/2) · aspect`,
  `scale = min(1, halfW · 2 · 0.92 / 28)` — the plane spans 92 % of the visible width at
  its depth (the glyphs, 71.8 % of the plane, ≈ 66 % of the screen on a 375 × 812 phone).
- Because the wall is drawn first and the wordmark ignores depth, the wordmark sits in
  front of the wall even though it is physically behind it.

## 8. Render order and targets (one frame)

1. `glassX.mesh.visible = false`; render the main scene to `rtMain` (clear, with depth):
   wall (−1000) → grid lines (−999) → grid crosses (−998) → wordmark (−900). All are
   transparent, so they are drawn in renderOrder with normal alpha blending.
2. Copy `rtMain` → `rtBack` with a full-screen copy pass. `rtBack` is **512 × 512**
   (half-float, linear) regardless of screen size — the refraction is deliberately soft.
3. `glassX.mesh.visible = true`; render **only the glassX object** with the main camera into
   `rtMain` with `autoClear = false` (colour and the wall's depth are kept), then restore
   `autoClear = true`.
4. Mission/service/thumb targets as M4 (all idle in kv), then mix → bloom → final (M4).

Our stage needs for this: an `rtBack` target and copy pass (`COPY_FRAGMENT` exists),
a hook to render a layer's object in a second pass after the copy, and the `wordmark2D`
animator value.

## 9. HTML layers

All three live inside `.content-wrap` (position relative, z auto), after the rail, in this
DOM order: `.hero-layer` (M6), `.news-hud`, `.kv-intro`, `.scroll-hint`. Body starts with
`data-section="kv" data-gl-ready="false"`. Colour tokens are those in `tokens.css`.

### 9.1 Markup (copy is content, reproduce exactly)

```html
<aside class="news-hud" aria-label="Latest news">
  <div class="news-hud__title">News</div>
  <div class="news-hud__item">
    <span class="news-hud__date">2026 12.08</span>
    <a href="/blog/pay-monthly-website-south-africa">Paying for your website monthly: what to check before you sign</a>
  </div>
  <div class="news-hud__item">
    <span class="news-hud__date">2026 12.02</span>
    <a href="/blog/move-website-domain-email">Changing web designers? How to move your website, domain and email</a>
  </div>
  <div class="news-hud__item">
    <span class="news-hud__date">2026 11.25</span>
    <a href="/blog/website-or-facebook-page">Do I need a website if I already have a Facebook page?</a>
  </div>
</aside>

<div class="kv-intro">
  <div class="kv-intro__inner">
    <p class="kv-intro__eyebrow">Specialists in</p>
    <p class="kv-intro__line"><span>Web design</span> <span>and SEO.</span></p>
    <p class="kv-intro__sub">Websites that bring in enquiries, and search work that gets you found.</p>
    <a class="kv-intro__cta" href="/packages">See the packages</a>
  </div>
</div>

<div class="scroll-hint" aria-hidden="true">
  <span class="scroll-hint__label">Scroll to explore</span>
  <span class="scroll-hint__track"></span>
</div>
```

The news items are static in the served HTML (no script fills or animates them); dates use
the format `YYYY MM.DD`. Blog links point to the main site (our build may keep them as
absolute links to positionxero.com or as placeholders — product decision).

### 9.2 `.kv-intro` (desktop, > 768 px)

- Block: `position: fixed; left: 4vw; bottom: 46px; z-index: 21; width: min(30rem, 36vw);
  pointer-events: none`.
- Backdrop `::before`: `content: ""; position: absolute; inset: −60px −90px −46px −4vw;
  z-index: −1; background: radial-gradient(110% 100% at 0% 70%, rgba(5,7,10,.92),
  rgba(5,7,10,.8) 45%, rgba(5,7,10,0) 80%)`.
- `__eyebrow`: inline-block; `padding-top: 10px; margin-bottom: 16px;
  border-top: 1px solid var(--heat)`; mono 11 px, weight 400, letter-spacing 0.22em,
  uppercase, `--ink-05`.
- `__line`: display font (Archivo) 700, `clamp(36px, 3.7vw, 60px)`, line-height 1,
  letter-spacing −0.02em, `--fg`, `text-shadow: 0 2px 30px rgba(5,7,10,.75)`; each span
  `display: block`; second span `--signal`. (p margins are 0 from the base reset.)
- `__sub`: `margin-top: 16px; max-width: 34ch`; Inter 15 px, line-height 1.6, `--ink-05`,
  `text-shadow: 0 1px 16px rgba(5,7,10,.9)`.
- `__cta`: `display: none` on desktop.
- Measured at 1024 × 768: box x 41, y 541, 369 × 181; eyebrow 126 × 25; line 37.9 px font,
  76 px tall; sub 329 × 48.

### 9.3 `.kv-intro` (≤ 768 px)

- `left: 6vw; bottom: 100px; width: 88vw`; `::before` inset `−50px −6vw −40px`.
- `__eyebrow` 13 px, letter-spacing 0.18em; `__sub` 14 px (line-height 1.6).
- `__cta`: `display: inline-flex; align-items: center; justify-content: center;
  min-height: 44px; margin-top: 18px; padding: 0 22px; border-radius: 999px;
  background: var(--heat); color: var(--bg)`; mono 14 px, letter-spacing 0.06em;
  `pointer-events: auto; transition: background .3s, color .3s`; hover: background
  `--fg`, colour `--bg`; `pointer-events: none` while `data-gl-ready="false"`.
- `≤ 768 px and max-height ≤ 700px`: eyebrow margin-bottom 10 px, sub margin-top 10 px,
  CTA margin-top 14 px.
- Measured at 375 × 812: box x 23, y 473, 330 × 239; line 36 px; sub 307 × 45; CTA
  192 × 44 at y 668.

### 9.4 `.news-hud` (≥ 950 px only)

- `position: fixed; right: 4vw; bottom: 30px; z-index: 100; max-width: 360px;
  padding: 16px; border-radius: 2px; border-left: 1px solid var(--ink-70);
  background: rgba(5,7,10,.78)`; Inter, colour `--ink-15`; `transition: opacity .5s`.
- `[data-hidden="true"]`: `opacity: 0; pointer-events: none`.
- `__title`: 14 px, 700, uppercase, letter-spacing 0.22em, margin-bottom 12 px, `--signal`.
- `__item`: flex column, gap 4 px, padding-bottom 8 px, margin-bottom 12 px,
  border-bottom `1px solid rgba(255,255,255,.08)`; last item: no border, margin 0.
- `__date`: mono 11 px, 500 (colour inherits `--ink-15`).
- `__item a`: 13 px, 500, line-height 1.4, `--fg`, no underline,
  `transition: opacity .4s`; hover opacity 0.6.
- `max-width: 949px` → `display: none`.
- Measured at 1024 × 768: x 608, y 463, 360 × 275.

### 9.5 `.scroll-hint`

- `position: fixed; left: 50%; bottom: 22px; z-index: 100; transform: translate(−50%);
  display: flex; flex-direction: column; align-items: center; gap: 12px`; mono 11 px,
  letter-spacing 0.22em, uppercase, `--ink-05`, `white-space: nowrap;
  pointer-events: none; transition: opacity .6s .3s` (shows after a 0.3 s delay).
- `[data-hidden="true"]`: `opacity: 0; transition-delay: 0s` (hides at once).
- `__track`: `position: relative; overflow: hidden; width: 1px; height: 44px;
  background: var(--ink-40)`. `::after`: absolute, left/top 0, width 100 %, height 40 %,
  `--signal`, starts at `translateY(−100%)`, animation `px-scroll-cue 1.8s
  cubic-bezier(.6,0,.4,1) infinite`: 0 % `translateY(−100%)` → 70 % `translateY(250%)` →
  100 % `translateY(250%)` (a cyan dash drops through the line, then a pause).
- Reduced motion: no animation, `transform: none; height: 100%; opacity: .6` (moot: reduced
  motion takes the no-3D path, which hides the hint).
- ≤ 768 px: `bottom: 20px`, and the later rule `font-size: 13px; letter-spacing: 0.18em`
  wins over the `10px` in the same block. Measured: 1024 × 768 → 153 × 70 at y 676;
  375 × 812 → 172 × 73 at y 719 (it sits just under the CTA).

### 9.6 Behaviour

- **Intro reveal**: `body[data-gl-ready="false"] .kv-intro__inner { opacity: 0;
  transform: translateY(14px) }`; `.kv-intro__inner { transition: opacity .9s,
  transform .9s cubic-bezier(.2,.7,.2,1) }`. When `data-gl-ready` becomes `true`
  (first visit: 300 ms after the loader fade, alongside the M4 ring reveal; repeat visit:
  when the stage is ready) the text rises 14 px and fades in over 0.9 s. News HUD and scroll
  hint are forced to `opacity: 0 !important` until then, then use their own transitions.
- **Scroll fade** (every animation frame, main loop):
  `kvIntro.style.opacity = max(0, 1 − worksTitle / 0.035)`; `inert` toggled on when
  opacity < 0.05. `worksTitle` = ScrollTrigger progress of the works-intro runway from
  "top bottom" to "bottom bottom" (so the text is gone ≈ 0.091 vh after scrollY 100 px,
  ≈ 182 px at 1440 × 900).
- **Section toggle** (on section change only): `news-hud` gets `data-hidden = (section
  ≠ 'kv')` and the `inert` attribute when hidden; `scroll-hint` gets the same
  `data-hidden`. Neither has the attribute in the served HTML (visible at kv).
- `body.no-3d` or no `js-enabled` → all three `display: none`.

## 10. Phone differences (375 × 812)

- Same 3D, same shaders; DPR cap 1.5 (M4). Field of view widens (`35 + 18/aspect` ≈ 74°),
  so the X fills ≈ 85 % of the width and the wall/grid curve more visibly; the wordmark is
  scaled to fit (§7) and appears ≈ 66 % of the width, seen mostly through the glass.
- Pointer: only touch drags move the camera/wake/X.
- News HUD hidden (≤ 949 px); kv-intro moves up to `bottom: 100px`, gains the orange CTA;
  scroll hint 13 px at `bottom: 20px`.

## 11. Verification checklist

- 1024 × 768 at rest: XERO glyph span ≈ 75 % of width, centre ≈ 6 % above middle; X ≈ 50 %
  of width, centred at y −0.15 world; news panel x 608 / y 463; intro x 41 / y 541.
- Wall cuts to a different pattern every 1–2 s; tile blackouts and tile UV jumps occur
  irregularly; small XERO / X glyphs at 20 % brightness drift on the tiles.
- Moving the cursor brightens the tiles under it (wake) and, near the centre, flicks the X,
  which returns to rest within ~1–2 s.
- Scrolling past 100 px: news + hint hide instantly, intro fades by ~180 px, wordmark fades
  in 0.5 s, camera eases back over 1 s; scrolling back restores all of it.

## 12. UNKNOWN

- How the original picks/refreshes the three news items (static in the served HTML; likely
  regenerated at build time from the blog — not observable).
- Live timing of the glitch cadence and pointer response was not measured on device (the
  browser pane was hidden, so rAF was paused); all timings here are read from code.
- `uScreenAspectRatio` is passed to the glass X material but its shaders do not use it;
  purpose unknown (no visible effect).
- Exact pixels of the wall are random per visit (`Math.random` quadtree, pattern order,
  glitch timing), so frame comparisons can only be qualitative (as M4 already notes).
