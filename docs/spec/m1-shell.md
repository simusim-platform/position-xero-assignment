# M1 spec: design system and static shell

Measured on the live page on 8 Dec 2026, in Chromium on the owner's computer, at 1440×900 (15 px
scrollbar, so the content width is 1425), 1024×768, 920×800, 800×1024 and 390×844. Values are
computed styles and bounding boxes. Our build is measured with
`tools/reference/geometry-snippet.js`, the same script that was used on the original.

## Tokens

| Token      | Value                   | Token          | Value                   |
| ---------- | ----------------------- | -------------- | ----------------------- |
| `--bg`     | `#05070A`               | `--signal`     | `#2EE6FF`               |
| `--fg`     | `#F2F5F7`               | `--heat`       | `#FF6A1F`               |
| `--ink-05` | `#D6DDE3`               | `--ink-15`     | `#A3AEB8`               |
| `--ink-30` | `#74818C`               | `--ink-40`     | `#4E5A65`               |
| `--ink-50` | `#3A454F`               | `--ink-70`     | `#1A2129`               |
| `--rule`   | `rgba(242,245,247,.12)` | `--hover-fill` | `rgba(242,245,247,.08)` |
| `--line`   | `rgba(255,255,255,.22)` | `--heat-wash`  | `rgba(255,106,31,.06)`  |
|            |                         | `--heat-line`  | `rgba(255,106,31,.45)`  |

Fonts (self-hosted, latin subset): Inter 200/300/500/600 (there is no 400 face, so 400 text uses the 500 face), Archivo 600/700, IBM Plex Mono 300/400.
Pinned `@fontsource` versions produce font files byte-identical to the original's: their hashed
file names match, including `ibm-plex-mono-latin-400-normal-DMJ8VG8y.woff2` from `@fontsource/ibm-plex-mono@5.3.0`.

## Breakpoints

`≤ 949px` hides the news HUD (M5). `≤ 900px`: stats → 2 columns, founders → 1 column, card grids → 2 columns.
`≤ 768px` is the phone layout: hamburger and side menu, no rail, card grids → 1 column, footer grid, and larger mono sizes.

## Fluid rules derived from 3+ viewports

| Element        | Rule                                            | Check: 1440×900 / 1024×768 / 390×844         |
| -------------- | ----------------------------------------------- | -------------------------------------------- |
| ledger padding | `14vh 5vw 10vh`; phone `10vh 6vw 8vh`           | 126/72/90 · 107.5/51.2/76.8 · 84.4/23.4/67.5 |
| section gap    | `12vh`; phone `9vh`                             | 108 · 92.16 · 75.96                          |
| founders top   | `8vh`                                           | 72 · 61.44 · 67.52                           |
| ledger title   | `clamp(26px, 3.4vw, 48px)`, max-width `13.09em` | 48 · 34.8 · 26                               |
| stat number    | `clamp(26px, 3vw, 38px)`                        | 38 · 30.7 · 26                               |
| outro heading  | `clamp(28px, 2.9vw, …)`                         | 41.76 · 29.7 · 28                            |
| outro offer    | top `12vh`, left `5vw` (phone `6vw`)            | 108/72 · 92/51 · 101/23                      |
| rail           | left `4vw`, bottom `32px`                       | 57.6 · 40.96 · hidden                        |

## Reference section geometry (ledger)

Each entry gives the section's top and height relative to `section.ledger`, then the heights of its title, lede, cards and CTA row.

| Section          | 1440×900 original      | 390×844 original                 |
| ---------------- | ---------------------- | -------------------------------- |
| Founders         | 126 / 1073             | 84 / 2450                        |
| Problem          | 1307 / 437 (cards 309) | 2610 / 944 (cards 256, 286, 232) |
| What we do       | 1852 / 822 (cards 229) | 3630 / 1870                      |
| Why              | 2782 / 437             | 5576 / 893                       |
| Process          | 3328 / 474             | 6545 / 1075                      |
| Industries       | 3909 / 281 (cards 108) | 7696 / 705 (cards 108)           |
| Markets          | 4298 / 717             | 8478 / 1729                      |
| Blog             | 5123 / 730             | 10282 / 1667                     |
| **Ledger total** | **5942**               | **12017**                        |

Footer, 1440: columns at x = 36 / 180 / 316 / 541; contact block right-aligned 36 px from the edge; total height 301.
Footer, 390: link grid 2 × 171 px (gap 26/18), each link a 44 px touch target; total height 817.

## Interaction states (measured on hover)

- `.ledger-card--link:hover`: border `--signal`, background `--hover-fill`.
- `.btn-contact:hover`: background and border `--fg`. The label slides up (`translateY(-100%)`, opacity 0) and a copy slides in from below.
- Header (driven by scroll in M2): the top state has padding 40/50 and a transparent background. The compact state has padding 18/50 and `rgba(5,7,10,.94)`. Hidden is `translateY(-100%)`.

## Behaviour confirmed as original (not bugs)

- 920–1100 px: the footer's contact block wraps under the links, and the footer (about 414 px) overlaps the bottom of the outro offer when scrolled to the end. Measured on the original at 1024×768: footer 414 px, contact at (36, 263), offer bottom 522 against footer top 354.
- The footer uses pure white (`#fff`) for its column titles, and `theme-color` is `#000000`.
- The Problem card titles use straight double quotes.
- The outro reply line wraps to two lines at 1440 (35 px tall on the original).
- Phone menu: nav links are 42 px tall (10 px padding, 20 px type) and the social links 18 px, measured at 390×844. Footer links are 44 px. The build keeps these sizes.
- The page has no `<h1>` among these parts. The hero claim (M6) is the page's `h1`.

## Known gaps

- The founders photo is a placeholder: the original image is the client's own asset.
- Internal links point to the original site's absolute URLs, because only `/experience` is rebuilt.
- Prices show the USD default. Rand switching by visitor locale is part of M9.
- Text metrics differ by about 1 px per line between the owner's OS and headless Linux, so section heights land 1 to 3 px short on desktop.
