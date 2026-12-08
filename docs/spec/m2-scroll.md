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

## Body state attributes (drive CSS)

`body[data-page="top"]`, `data-section` (`kv`, …, `mission`, `calc`, `service_in`, `service`, `cognexa`, `footer`), `data-light` (true in the mission/calc light theme), `data-header-hidden`, `data-menu-open`, `data-gl-ready`.

- Header hidden: `transform: translateY(-100%)`.
- Header compact (`data-section="footer"`, i.e. the ledger and below): background `rgba(5,7,10,.94)`, `backdrop-filter: blur(18px)`, `box-shadow: 0 1px 0 var(--rule)`, padding 18 px vertical. Transition 0.5 s on color, transform, opacity, padding, background.
- Light theme: logo and nav switch to `--bg` colours; nav links `rgba(5,7,10,.55)`.
- Phone (≤768): header padding 30px 16px; when not at top a gradient plate (`--bg` to transparent, extends 18 px below).

## Rail

Six items: DEMAND (kv), PROOF (works), POSITION ZERO (mission), CALCULATOR (calc), METHOD (vision), SERVICES (service). Each has two sub ticks (12 total).

- `.rail` fixed left 4vw, bottom 32 px, gap 28 px; `data-hidden="true"` → opacity 0 (0.3 s).
- Line 56×2 `--ink-50`, active `--signal`. Label mono 9 px, 0.22em, `--ink-30`, active `--fg`.
- Sub ticks 26×1 `--ink-70`, gap 4; a tick is active (`--ink-30`) once its part of the page is reached (cumulative progress).
- Light theme: lines and ticks `--ink-70`, active line `--heat`, label `--ink-50`, active label `--bg`.
- Hidden during cognexa and the ledger/footer; also hidden before the 3D stage is ready.

## Sampled states at 1440×900 (scrollY → section, header hidden, light, rail hidden, active item, ticks)

Partial; the sampler lagged behind Lenis in the first half (rows before 9900 were stale). To re-sample:

- 9900–12150: mission, header shown, light, rail visible, POSITION ZERO, 5 ticks.
- 12600–16200: calc, light, CALCULATOR, 6 → 8 ticks.
- 16552–18000: service_in, dark, SERVICES, 10 → 12 ticks.
- 18450–20700: service, SERVICES, 12 ticks.
- 21150–25650: cognexa, header hidden, rail hidden.
- 26100+: footer state, header hidden while scrolling down.
