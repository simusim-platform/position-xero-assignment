# M3 spec: loader

Measured on the original in the device browser on 8 Dec 2026. The original's timing
constants and drawing coordinates were read from its running page and re-implemented in
our own code (`src/loader/`).

## When it plays

- Once per browser session: the first visit stores `px-intro-seen` in `sessionStorage`.
  An inline script in `<head>` adds `html.intro-seen` on later visits, which hides the
  drawing and text; the dark `.loading` screen still covers the page until it is ready.
- Never with `prefers-reduced-motion: reduce` (`.loading { display: none }`).
- Without JavaScript the loader is not shown.
- `body[data-gl-ready="false"]` hides the header and rail (and later the news HUD, scroll
  hint, works link). The original awaits the 300 ms fade, then sets it `true` 300 ms later,
  so the header appears about 600 ms after the fade starts.

## Layout

- `.loading`: fixed, full screen, `--bg`, z-index 9999; `data-done="true"` fades it out
  (opacity and visibility, 0.3 s).
- `.loading__stage`: centred, 80 % wide, full height, masked to transparent over its outer
  10 % on each side. The canvas fills it at device pixel ratio (max 2).
- `.loading__text`: IBM Plex Mono 300, `max(0.7vmax, 11px)`, line-height 1.4, `--fg`,
  centred, `bottom: max(10px, 50% - 14vmax)`, `translate(-50%, -50%)`, no wrapping.

## Drawing (2D canvas)

The drawing square is 1.25 × the canvas's shorter side, centred. All coordinates below are
fractions of that square. Black fill; the outer 10 % of the canvas width fades to black on
both sides.

Colours: dim `rgba(84,84,84,.9)`, mid `rgba(145,145,145,.9)`, logo `#bbb`. Line width
`max(1, S/2304)`; dashes `[4, 4]`.

Progress `p` eases toward the load progress: each frame `guides += (shown − guides) × 0.3`,
where `shown = min(loadProgress, elapsed / 0.25 s)`. Each element draws over its own slice
of `p` (from its start point outward):

| Element                                                                                           | Slice      | Style               |
| ------------------------------------------------------------------------------------------------- | ---------- | ------------------- |
| Centre vertical x .5, y .26→.74; verticals x .2937/.7063, y .2→.78                                | 0 – .11    | dim, dashed         |
| Six horizontal rows at y .2625, .3837, .441, .4983, .6194, .629, alternating direction, x −.1↔1.1 | .045 – .33 | first mid, rest dim |
| Outer circle r .2386 around (.5, .4610), clockwise from 12 o'clock                                | .045 – .44 | dim, dashed         |
| X arm top-right → bottom-left, 3 parallel strokes .008 apart, extended 1.9× its length both ways  | .10 – .27  | mid                 |
| X arm top-left → bottom-right, same                                                               | .24 – .44  | mid                 |
| Inner circle r .1186, width `max(1, S/1600)`                                                      | .17 – .44  | dim, dashed         |
| Two diagonals through the centre, ±.24                                                            | .19 – .41  | dim, dashed         |

Arm end points: top (.2937 or .7063, .2625), bottom (.2937 or .7063, .6194).

## Logo trace

When progress has reached 1 and the guides have settled (within .01), the X logo outline is
traced over 400 ms, eased `cubic-bezier(.53,.25,.3,.99)`, stroke `#bbb`, width
`max(1.4, S/1150)`. The crossbar starts at 25 % of the trace. The outline is centred at
(.5, .441), width .4126 (the gap between the outer verticals), height .8687 × width, with
feet .34 of the width and height (see `src/loader/geometry.ts`).

The drawing is complete about 0.9–1 s after load. The original then waits for its WebGL
scene, copies the canvas into a 2048² square texture for the hero (handoff in M4/M5), fades
the loader and stops drawing after 300 ms.

## Tagline

"Web development & SEO for service businesses." Text starts 80 ms after load. Each
character starts as a random letter of X/E/R/O at 0.3 opacity (spaces invisible), re-rolled
every 32 ms, and resolves to its real letter at full opacity 120 + 14 × index ms after the text
starts (the last at 736 ms after the text starts, about 816 ms after load).
