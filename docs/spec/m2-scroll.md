# M2 spec: scroll engine, runways, header and rail states

Measured on the original at 1440×900 (device browser), 8 Dec 2026. Section
order, runway sizes and state attributes below are observations; the
implementation is our own.

## Runways (inside `main`, in order)

| Runway      | CSS height             | 1440×900 top / height |
| ----------- | ---------------------- | --------------------- |
| kv          | `100svh` + 100 px gap  | 0 / 900               |
| works-intro | `260lvh`               | 1000 / 2340           |
| works       | 630 vh (set by script) | 3340 / 5670           |
| works-outro | `140lvh`               | 9010 / 1260           |
| mission-in  | `100lvh`               | 10270 / 900           |
| mission     | `210vh`                | 11170 / 1890          |
| calc        | `260vh`                | 13060 / 2340          |
| vision      | `180vh`                | 15400 / 1620          |
| vision-out  | `150lvh`               | 17020 / 1350          |
| service-in  | `100lvh`               | 18370 / 900           |
| service     | 450 vh (set by script) | 19270 / 4050          |
| cognexa     | `190lvh`               | 23320 / 1710          |
| ledger      | content                | 25030 / 5942          |
| outro       | 130 vh                 | 30972 / 1170          |
| footer      | absolute, bottom 0     | 31841 / 301           |

- All runways have `min-height: 100lvh` except kv, works, works-outro, mission, calc, vision, vision-out, service, cognexa (min-height 0).
- kv uses `svh` (small viewport) and a 100 px bottom margin. Most others use `lvh` (large viewport) so phone toolbar show/hide does not resize them; mission, calc and vision use plain `vh`.
- Document height at 1440×900: 32142.
- The WebGL stage (`.gl-stage`) is absolutely positioned over the runways only (height 25030) with a sticky `100lvh` inner.

At 1024×768 every runway scales with the viewport height (works 4838, calc 1997, service 3456, cognexa 1459; ledger top 21374).

## Current section

A runway becomes the current section as soon as its top passes the bottom of the viewport
(`top < scrollY + vh`); once the ledger's top passes it, the section is `footer`. Section names
are the runway names (`kv`, `works_intro`, …, `cognexa`). At 1440×900: works_intro from 100,
works from 2440, works_outro 8110, mission_in 9370, mission 10270, calc 12160, vision 14500,
vision_out 16120, service_in 17470, service 18370, cognexa 22420, footer 24130.

| Section     | Rail item     | Light theme |
| ----------- | ------------- | ----------- |
| kv          | (rail hidden) | no          |
| works_intro | DEMAND        | no          |
| works       | PROOF         | no          |
| works_outro | PROOF         | no          |
| mission_in  | PROOF         | yes         |
| mission     | POSITION ZERO | yes         |
| calc        | CALCULATOR    | yes         |
| vision      | METHOD        | yes         |
| vision_out  | SERVICES      | yes         |
| service_in  | SERVICES      | no          |
| service     | SERVICES      | no          |
| cognexa     | (rail hidden) | no          |
| footer      | (rail hidden) | no          |

## Header

- Over the 3D scenes (kv to service) the header never hides.
- Over Cognexa and the ledger it hides while scrolling down and returns on scroll up.
- From the ledger down it is compact: 18 px vertical padding, `rgba(5,7,10,.94)`, blur 18 px, 1 px rule shadow.

## Rail ticks

Twelve ticks light cumulatively as these scroll positions are passed (1440×900 value):

| Tick | Position                                  | 1440×900 |
| ---- | ----------------------------------------- | -------- |
| 1    | works-intro top + 0.3 vh                  | 1270     |
| 2    | works top − 1 vh                          | 2440     |
| 3    | middle works stop                         | 5725     |
| 4    | works-outro top                           | 9010     |
| 5    | mission top + 0.05 vh                     | 11215    |
| 6    | calc top − 1 vh                           | 12160    |
| 7    | calc top − 0.5 vh                         | 12610    |
| 8    | calc top                                  | 13060    |
| 9    | vision top − 0.5 vh                       | 14950    |
| 10   | vision top                                | 15400    |
| 11   | vision-out top                            | 17020    |
| 12   | service-in top − 0.5 vh                   | 17920    |

Measured brackets (last unlit / first lit): 1250/1275, 2425/2450, 5700/5725, 9000/9050,
11200/11250, 12150/12200, 12575/12625, 13050/13075, 14925/14950, 15325/15400, 17000/17050, 17900/17950.

## Snapping

About 500 ms after wheel or touch input stops, the page glides to the nearest stop, but only
inside two zones. Elsewhere it scrolls freely.

1. **Works gallery**, from works top to works bottom − 1 vh: seven evenly spaced stops
   (1440×900: 3340, 4135, 4930, 5725, 6520, 7315, 8110).
2. **Scenes**, from works-outro top to ledger top − 1 vh: works-outro top + 0.5 vh (9460),
   mission-in top (10270), mission top (11170), calc top (13060), vision top (15400),
   vision bottom − 1 vh (16120), service top (19270), service top + 1.4 vh (20530),
   cognexa top + 0.71 vh (23959).

Verified at 1024×768: works-outro stop 8087 (7703 + 384), service 16458 and 17533 (+1.4 vh),
cognexa 20460 (19914 + 546 = 0.71 vh). Free stretches: kv and works-intro (0–3340), works
bottom − 1 vh to works-outro top (8110–9010), and the ledger.

## Body state attributes

The original drives CSS from `body` attributes (`data-section`, `data-light`, `data-header-hidden`).
The build sets `data-section`, `data-light` and `data-header-hidden` on `body` the same way; rail
items and ticks carry `data-active`.

## Rail styling

- `.rail` fixed left 4vw, bottom 32 px, gap 28 px; fades (0.3 s) when hidden.
- Line 56×2 `--ink-50`, active `--signal`. Label mono 9 px, 0.22em, `--ink-30`, active `--fg`.
- Ticks 26×1 `--ink-70`, gap 4, lit `--ink-30`.
- Light theme: lines and ticks `--ink-70`, active line `--heat`, label `--ink-50`, active label `--bg`.
- Phones (≤768): the rail is not shown.
