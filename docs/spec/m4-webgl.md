# M4 spec: WebGL foundation

Read from the original's running page (device browser, 8 Dec 2026) and re-implemented in
`src/gl/`. Scenes themselves (hero, works, mission, service, Cognexa) arrive in M5–M11 and
plug into the stage as layers.

## Canvas and renderer

- Markup: `.gl-stage` (absolute, `inset: 0`, z-index 0, no pointer events) spans the runways
  only; `.gl-stage__inner` is `position: sticky; top: 0; height: 100lvh; overflow: hidden`;
  `#gl-canvas` and its canvas fill it.
- three.js r177 `WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })`,
  pixel ratio `min(devicePixelRatio, 1.5)`, canvas `aria-hidden`.
- No quality tiers beyond the 1.5 pixel-ratio cap (the plan's "perf tiers" are not in the
  original).

## Boot (as the original)

1. Start the loader (first visit only).
2. Reduced motion, a missing canvas host or a WebGL failure → `body.no-3d` (static fallback),
   loader removed at once.
3. Otherwise create the stage. `ready` = shaders precompiled (`compileAsync` for every
   render call of one frame) or 2.5 s, whichever is first; then the frame loop starts.
4. Intro visit: when the drawing and `ready` are both done, copy the loader canvas into a
   2048² square texture (sRGB, flipY), fade the loader (0.3 s), then animate `loaded` 0→1
   over 3 s (ease-out cubic). Repeat visit: lift the dark screen at `ready`, `loaded` over
   1.2 s.

## Frame loop

- `dt = min(clock delta, 1/30)`. Paused while the tab is hidden (the hidden time is dropped).
- `webglcontextlost` is cancelled so the browser can restore the context.
- Animator (named tweens, default ease = normalised tanh S-curve, k = 6) and lerper (named
  values chasing targets: `current += (target − current) · min(1, dt · 10 · rate)`).
- Cursor wake: 128² half-float ping-pong field; each frame `field · 0.965 + velocity ·
exp(−70 |d|²) · 6`, `d.x` scaled by aspect.

## Camera rig

- Perspective camera, near .1, far 1000, at z 10 looking at the origin.
- Base field of view `35 + 18 / aspect` (wider on narrow screens).
- `kvZoom` = 1 on the first screen, tweened to 0 over 1 s when the section changes (and
  back): camera z `10 − 0.5 · kvZoom`, fov `base − 4 · kvZoom`.
- Offset follows the pointer: `lerp(offset, pointerNdc · 0.5 · follow, min(3 · dt, 1))`.
- The projection can blend toward an orthographic camera (±4 units tall), used by the works
  outro (M8).
- Mission camera: perspective 60°, z 8. Mission background `#EAF2F5`; main `#000`.

## Post-processing chain

All buffers are half-float, linear filtering, at canvas pixel size unless noted.

1. Main scene → `main`; mission scene → `mission` (only while its wipe is > 0.002); service
   scene → `service` (only while visible); works thumbnails → `thumbs` (transparent clear).
2. **Mix** → `mixed`: main with vignette `smoothstep(1.2, 0, r)` and cursor wake
   (`uv + wake · 0.01`, brightness `× (1 + |wake| · 0.8)`); light scene revealed by a
   diagonal wipe `d = 0.78 y + 0.22 x`, edge `1/height + |wipe speed| · 0.2`, with its own
   vignette `smoothstep(1.5, 0.3, r)`; service cross-faded on top. The wipe eases toward its
   target by half the gap each frame; its speed is smoothed the same way.
3. **Bloom**: threshold `c · smoothstep(0.95, 1.2, max(r,g,b))` → ¼-size buffer, 9-tap
   Gaussian (0.227, 0.194, 0.121, 0.054, 0.016) horizontally then vertically, step 1/256.
4. **Final** → screen: `(scene + bloom · 0.25)`, thumbnails composited by alpha, × 1.3.
   While `loaded < 1`: an expanding ring `smoothstep(0, 0.2 + 0.7 L, 1.4 L − |p|)` (p
   square-corrected) reveals the scene, which zooms from 2× to 1× (`uv · (0.5 + 0.5 L)`)
   with a sine ripple of 0.1 along the ring; outside it the loader frame shows, fitted like
   the loader's 80 %-wide stage on landscape screens.

## Fallback (`body.no-3d`)

Canvas hidden, runways collapse, rail hidden, header gets a solid `--bg` plate with a rule
and 22 px padding, ledger padding `9vh 5vw` with 9vh between sections, and a fixed backdrop
of faint 115° stripes over a radial `#101820` glow. Per-scene fallbacks arrive with each scene.

## Known limits

- Headless test browsers use software WebGL (about 11 fps at 1440×900), so animation
  timings in tests are loose; real-device performance is checked in M13 after deployment.
