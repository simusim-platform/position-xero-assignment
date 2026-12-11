/**
 * The sticky outro (spec m12 §5, §6): the X slides into place, then the letters E R O are
 * constructed next to it on a 2D canvas (grid lines, guides, a dashed circle, outlines, fills),
 * so the screen ends on the word XERO. Behind it a glow canvas breathes a few warm and teal
 * patches. Both run only on the 3D path; the static layout keeps the X in its CSS place.
 *
 * The pure helpers at the top (timeline, sizing, letter shapes, trigger) are exported for tests.
 * The frame loop draws only while the outro is near the viewport and the tab is visible, and
 * allocates nothing per frame.
 */
import { gsap } from 'gsap';
import type { ScrollEngine } from '../scroll/engine';
import type { Teardown } from '../util/teardown';
import { debugHooksEnabled } from '../util/debug';

/** Wait between play() and the start of the construction: the X slide plus a short pause. */
export const BUILD_DELAY_MS = 1100;
/** Length of the construction itself. */
export const BUILD_MS = 3970;
/** The trigger plays once the outro top is this far above the viewport bottom. */
export const TRIGGER_RUN = 300;
/** Word width in units of the letter height: X, gap, three letters and two gaps. */
const WORD_UNITS = 4.4785;
const MARK_ASPECT = 237 / 206;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Linear 0 → 1 of `t` across [a, b]. */
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

export interface LetterPhase {
  outline: number;
  fill: number;
}

export interface OutroPhases {
  /** Vertical grid growth. */
  o: number;
  /** Horizontal guides growth. */
  a: number;
  /** Dashed circle sweep. */
  l: number;
  /** Letter outlines (whole word, before the stagger). */
  c: number;
  /** Letter fills (whole word, before the stagger). */
  u: number;
  /** Guides opacity (1 until they fade). */
  f: number;
  /** Per-letter progress for E, R, O. */
  letters: [LetterPhase, LetterPhase, LetterPhase];
}

export function emptyPhases(): OutroPhases {
  return {
    o: 0,
    a: 0,
    l: 0,
    c: 0,
    u: 0,
    f: 1,
    letters: [
      { outline: 0, fill: 0 },
      { outline: 0, fill: 0 },
      { outline: 0, fill: 0 },
    ],
  };
}

/** Phase values at construction time `t` (0 → 1), written into `out` (no allocation). */
export function fillPhases(t: number, out: OutroPhases): OutroPhases {
  out.o = span(t, 0, 0.19);
  out.a = span(t, 0.1, 0.3);
  out.l = span(t, 0.17, 0.3);
  out.c = span(t, 0.31, 0.46);
  out.u = span(t, 0.48, 0.66);
  out.f = 1 - span(t, 0.6, 0.78);
  // Letters stagger: each runs 1/3.8 of the phase, starting 0.9/3.8 after the one before.
  for (let k = 0; k < 3; k++) {
    const letter = out.letters[k as 0 | 1 | 2];
    letter.outline = clamp01(out.c * 3.8 - 0.9 * k);
    letter.fill = clamp01(out.u * 3.8 - 0.9 * k);
  }
  return out;
}

export function outroPhases(t: number): OutroPhases {
  return fillPhases(t, emptyPhases());
}

/** Construction time 0 → 1 from the milliseconds elapsed since play(). */
export function buildProgress(msSincePlay: number): number {
  return clamp01((msSincePlay - BUILD_DELAY_MS) / BUILD_MS);
}

/** Letter (and X) height in CSS px for a canvas of `w` × `h` CSS px. */
export function markHeight(w: number, h: number): number {
  const wide = w > 768;
  return Math.min((w * (wide ? 0.59 : 0.88)) / WORD_UNITS, h * (wide ? 0.3 : 0.18));
}

/** Width of the X for a letter height `m`. */
export function markWidth(m: number): number {
  return m * MARK_ASPECT;
}

/** Where the X slides to, as a percentage of the canvas width. */
export function markTarget(w: number): number {
  return w > 768 ? 36 : 6;
}

export interface TriggerRange {
  start: number;
  end: number;
}

/**
 * Scroll positions where the trigger starts ("top bottom") and plays ("300px bottom"), written
 * into `out` (the scroll handler passes its own object, so nothing is allocated per update).
 */
export function triggerRange(
  outroTop: number,
  vh: number,
  out: TriggerRange = { start: 0, end: 0 },
): TriggerRange {
  out.start = outroTop - vh;
  out.end = outroTop - vh + TRIGGER_RUN;
  return out;
}

export type TriggerAction = 'play' | 'reverse' | null;

/**
 * Scroll trigger state: plays once the scroll reaches `end` (or loads below it), reverses when
 * the scroll goes back above `start` after having been at or below it.
 */
export class OutroTrigger {
  played = false;
  private wasActive = false;

  update(y: number, start: number, end: number): TriggerAction {
    let action: TriggerAction = null;
    if (y >= start) {
      this.wasActive = true;
      if (y >= end && !this.played) {
        this.played = true;
        action = 'play';
      }
    } else if (this.wasActive) {
      this.wasActive = false;
      this.played = false;
      action = 'reverse';
    }
    return action;
  }
}

export interface WordLayout {
  /** Letter width, gap between letters and bar thickness. */
  w: number;
  gap: number;
  bar: number;
  /** Letter height (equals the X height) and top. */
  m: number;
  top: number;
  /** Left edge of E, R and O. */
  x0: number;
  x1: number;
  x2: number;
}

/** Letter positions from the X's box (left, top, width, height), all in the same pixels. */
export function wordLayout(
  left: number,
  top: number,
  width: number,
  height: number,
  out: WordLayout = { w: 0, gap: 0, bar: 0, m: 0, top: 0, x0: 0, x1: 0, x2: 0 },
): WordLayout {
  const m = height;
  const w = 0.95 * m;
  out.w = w;
  out.gap = 0.22 * w;
  out.bar = 0.26 * w;
  out.m = m;
  out.top = top;
  out.x0 = left + width + 0.06 * m;
  out.x1 = out.x0 + w + out.gap;
  out.x2 = out.x1 + w + out.gap;
  return out;
}

/** Receives the parts of a letter: bars as rectangles, the R's leg as a quad. */
export interface PathSink {
  rect(x: number, y: number, w: number, h: number): void;
  quad(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    dx: number,
    dy: number,
  ): void;
}

/**
 * Trace letter `k` (0 E, 1 R, 2 O) of a `w` × `m` box at (x, y) with bars `a` thick. Every
 * part winds the same way, so a nonzero fill covers the overlaps while a stroke shows them.
 */
export function traceLetter(
  sink: PathSink,
  k: number,
  x: number,
  y: number,
  w: number,
  m: number,
  a: number,
): void {
  if (k === 0) {
    sink.rect(x, y, a, m);
    sink.rect(x, y, w, a);
    sink.rect(x, y + (m - a) / 2, 0.82 * w, a);
    sink.rect(x, y + m - a, w, a);
  } else if (k === 1) {
    sink.rect(x, y, a, m);
    sink.rect(x, y, w, a);
    sink.rect(x + w - a, y, a, 0.5 * m);
    sink.rect(x, y + 0.5 * m - a / 2, w, a);
    const legY = y + 0.5 * m + a / 2;
    sink.quad(x + 0.45 * w, legY, x + 0.45 * w + a, legY, x + w, y + m, x + w - a, y + m);
  } else {
    sink.rect(x, y, w, a);
    sink.rect(x, y + m - a, w, a);
    sink.rect(x, y, a, m);
    sink.rect(x + w - a, y, a, m);
  }
}

/** The parts of a letter as polygons (for tests and probes). */
export function letterParts(
  k: number,
  x: number,
  y: number,
  w: number,
  m: number,
): Array<Array<[number, number]>> {
  const parts: Array<Array<[number, number]>> = [];
  traceLetter(
    {
      rect: (rx, ry, rw, rh) =>
        parts.push([
          [rx, ry],
          [rx + rw, ry],
          [rx + rw, ry + rh],
          [rx, ry + rh],
        ]),
      quad: (ax, ay, bx, by, cx, cy, dx, dy) =>
        parts.push([
          [ax, ay],
          [bx, by],
          [cx, cy],
          [dx, dy],
        ]),
    },
    k,
    x,
    y,
    w,
    m,
    0.26 * w,
  );
  return parts;
}

/** Backing size for a canvas of `css` CSS px: half the device resolution, capped at 1×. */
export function backingSize(css: number, dpr: number): number {
  return Math.max(2, Math.trunc(css * Math.min(dpr, 2) * 0.5));
}

/** Small seeded PRNG (mulberry32), for repeatable glow blobs under `?capture`. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const BLOB_COUNT = 7;
const WARM_HUE = 24;
const TEAL_HUE = 189;
/** Sprite size for the pre-rendered blob gradients. */
const SPRITE = 256;

/**
 * The glow behind the word: seven slowly drifting radial blobs, added together over a black
 * base, under a vignette. Gradients are pre-rendered (one sprite per hue, one vignette per size),
 * so a frame only draws images.
 */
class OutroGlow {
  private ctx: CanvasRenderingContext2D | null;
  private bx = new Float32Array(BLOB_COUNT);
  private by = new Float32Array(BLOB_COUNT);
  private br = new Float32Array(BLOB_COUNT);
  private phase = new Float32Array(BLOB_COUNT);
  private sprites: HTMLCanvasElement[] = [];
  private vignette: CanvasGradient | null = null;
  private cleared = true;

  constructor(
    readonly canvas: HTMLCanvasElement,
    random: () => number,
  ) {
    this.ctx = canvas.getContext('2d');
    for (let i = 0; i < BLOB_COUNT; i++) {
      this.bx[i] = 0.2 + random() * 0.6;
      this.by[i] = 0.25 + random() * 0.5;
      this.br[i] = 0.18 + random() * 0.22;
      this.phase[i] = random() * Math.PI * 2;
    }
    for (const hue of [WARM_HUE, TEAL_HUE]) this.sprites.push(blobSprite(hue));
  }

  /** Rebuild the size-dependent vignette (after a backing resize). */
  resize(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const { width: w, height: h } = this.canvas;
    const g = ctx.createRadialGradient(
      w / 2,
      h / 2,
      0.1 * Math.min(w, h),
      w / 2,
      h / 2,
      0.7 * Math.max(w, h),
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.9)');
    this.vignette = g;
    this.cleared = true;
  }

  /** Draw at glow time `time` (s) with visibility `vis`. */
  draw(time: number, vis: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const { width: w, height: h } = this.canvas;
    if (vis < 0.01) {
      if (!this.cleared) {
        ctx.clearRect(0, 0, w, h);
        this.cleared = true;
      }
      return;
    }
    this.cleared = false;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = vis;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    // The gradient's own alpha scales with vis as well, so blobs peak at 0.26·vis².
    ctx.globalAlpha = vis * vis;
    const short = Math.min(w, h);
    for (let i = 0; i < BLOB_COUNT; i++) {
      const p = this.phase[i] ?? 0;
      const cx = ((this.bx[i] ?? 0) + 0.06 * Math.sin(0.23 * time + p)) * w;
      const cy = ((this.by[i] ?? 0) + 0.05 * Math.cos(0.19 * time + 1.7 * p)) * h;
      const r = (this.br[i] ?? 0) * short * (1 + 0.15 * Math.sin(0.31 * time + p));
      const sprite = this.sprites[i % 2];
      if (sprite) ctx.drawImage(sprite, cx - r, cy - r, 2 * r, 2 * r);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = vis;
    if (this.vignette) {
      ctx.fillStyle = this.vignette;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 1;
  }

  clear(): void {
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.cleared = true;
  }
}

/** One blob's radial gradient at full strength, drawn once into a small canvas. */
function blobSprite(hue: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SPRITE;
  c.height = SPRITE;
  const ctx = c.getContext('2d');
  if (ctx) {
    const half = SPRITE / 2;
    const g = ctx.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, `hsla(${hue}, 85%, 42%, 0.26)`);
    g.addColorStop(1, 'hsla(196, 90%, 18%, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

const GUIDE_INK = 'rgba(145,145,145,0.8)';
/** Pre-built letter colours by alpha step, so a frame builds no strings. */
const WHITE_STEPS = 64;
const WHITE = Array.from(
  { length: WHITE_STEPS + 1 },
  (_, i) => `rgba(255,255,255,${(i / WHITE_STEPS).toFixed(4)})`,
);
const white = (alpha: number) => WHITE[Math.round(clamp01(alpha) * WHITE_STEPS)] ?? '#fff';
const DASH = [5, 5];
const SOLID: number[] = [];

/**
 * The XERO construction on `#outro-canvas`, drawn in backing pixels from the X's position.
 */
class OutroBuild {
  private ctx: CanvasRenderingContext2D | null;
  private phases = emptyPhases();
  private word = wordLayout(0, 0, 0, 0);
  private sink: PathSink;

  constructor(readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    this.ctx = ctx;
    this.sink = {
      rect: (x, y, w, h) => ctx?.rect(x, y, w, h),
      quad: (ax, ay, bx, by, cx, cy, dx, dy) => {
        if (!ctx) return;
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineTo(cx, cy);
        ctx.lineTo(dx, dy);
        ctx.closePath();
      },
    };
  }

  /** Draw construction time `t` with the X at (left, top, width, height) in backing px. */
  draw(t: number, left: number, top: number, width: number, height: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (t <= 0) return;
    const p = fillPhases(t, this.phases);
    const word = wordLayout(left, top, width, height, this.word);
    const m = word.m;

    // Guides: invisible once faded, so skipped then.
    if (p.f > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.f + 0.001) * 0.9;
      ctx.strokeStyle = GUIDE_INK;
      ctx.lineWidth = Math.max(0.5, W / 2200);
      if (p.o > 0) {
        ctx.beginPath();
        const y0 = (H * (1 - p.o)) / 2;
        const y1 = (H * (1 + p.o)) / 2;
        for (let j = 0; j < 12; j++) {
          const x = W * (0.06 + (0.88 * j) / 11);
          ctx.moveTo(x, y0);
          ctx.lineTo(x, y1);
        }
        ctx.stroke();
      }
      if (p.a > 0) {
        ctx.beginPath();
        const x0 = (W * (1 - p.a)) / 2;
        const x1 = (W * (1 + p.a)) / 2;
        // Letter top, middle and baseline, 0.3 m above and below, and the screen middle.
        this.hLine(x0, x1, top);
        this.hLine(x0, x1, top + m / 2);
        this.hLine(x0, x1, top + m);
        this.hLine(x0, x1, top - 0.3 * m);
        this.hLine(x0, x1, top + 1.3 * m);
        this.hLine(x0, x1, H / 2);
        ctx.stroke();
      }
      if (p.l > 0) {
        ctx.beginPath();
        ctx.setLineDash(DASH);
        ctx.lineWidth = Math.max(1, W / 1100);
        const start = -Math.PI / 2;
        ctx.arc(left + width / 2, H / 2, 0.42 * H, start, start + p.l * Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash(SOLID);
      }
      ctx.restore();
    }

    const outlineWidth = Math.max(1, W / 1500);
    for (let k = 0; k < 3; k++) {
      const letter = p.letters[k as 0 | 1 | 2];
      const x = k === 0 ? word.x0 : k === 1 ? word.x1 : word.x2;
      if (letter.outline > 0) {
        ctx.beginPath();
        traceLetter(this.sink, k, x, top, word.w, m, word.bar);
        ctx.strokeStyle = white(0.9 * letter.outline);
        ctx.lineWidth = outlineWidth;
        ctx.stroke();
      }
      if (letter.fill > 0) {
        ctx.beginPath();
        traceLetter(this.sink, k, x, top, word.w, m, word.bar);
        ctx.fillStyle = white(letter.fill);
        ctx.fill('nonzero');
      }
    }
  }

  private hLine(x0: number, x1: number, y: number): void {
    this.ctx?.moveTo(x0, y);
    this.ctx?.lineTo(x1, y);
  }

  clear(): void {
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}

export interface OutroState {
  played: boolean;
  t: number;
  vis: number;
  /** Frames drawn so far (glow or construction), for the gating checks. */
  frames: number;
  /** Mark left as a percentage of the canvas width (NaN until the script first moves it). */
  markLeft: number;
}

/**
 * Wires the trigger, the X tween, the construction clock and both canvases to the scroll
 * engine and the GSAP ticker.
 */
export class OutroScene {
  private trigger = new OutroTrigger();
  private range: TriggerRange = { start: 0, end: 0 };
  private glow: OutroGlow;
  private build: OutroBuild;
  /** Tweened mark position, % of the canvas width (NaN until first moved). */
  private mark = { left: NaN };
  private markTween: gsap.core.Tween | null = null;
  /** performance.now() at play(), or null when not played. */
  private playedAt: number | null = null;
  private t = 0;
  private drawnT = -1;
  private vis = 0;
  private target = 0;
  private frames = 0;
  private sizeDirty = true;
  /** Outro top and height in document px, re-measured on runway changes. */
  private top = 0;
  private height = 0;
  private version = -1;
  private y = 0;
  /** CSS size of the canvases and the X's cached box (top, width, height relative to them). */
  private cssW = 0;
  private cssH = 0;
  private markTop = 0;
  private markW = 0;
  private markH = 0;
  private paused = false;

  constructor(
    private root: HTMLElement,
    private markEl: SVGElement,
    glowCanvas: HTMLCanvasElement,
    buildCanvas: HTMLCanvasElement,
    private options: { capture: boolean },
  ) {
    this.glow = new OutroGlow(glowCanvas, options.capture ? seeded(7) : Math.random);
    this.build = new OutroBuild(buildCanvas);
    this.resize();
  }

  /** Canvas backing sizes and the X's width (on load and on window resize). */
  resize(): void {
    const canvas = this.build.canvas;
    this.cssW = canvas.clientWidth || window.innerWidth;
    this.cssH = canvas.clientHeight || window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    for (const c of [this.glow.canvas, this.build.canvas]) {
      c.width = backingSize(this.cssW, dpr);
      c.height = backingSize(this.cssH, dpr);
    }
    this.glow.resize();
    const m = markHeight(this.cssW, this.cssH);
    this.markEl.style.width = `${markWidth(m)}px`;
    this.measureMark();
    this.sizeDirty = true;
  }

  /** The X's box relative to the canvas; its left comes from the tween state instead. */
  private measureMark(): void {
    const c = this.build.canvas.getBoundingClientRect();
    const r = this.markEl.getBoundingClientRect();
    this.markTop = r.top - c.top;
    this.markW = r.width;
    this.markH = r.height;
    if (Number.isNaN(this.mark.left)) this.cssMarkLeft = r.left - c.left;
  }

  /** The X's CSS-placed left (px), used until the script first moves it. */
  private cssMarkLeft = 0;

  private markLeftPx(): number {
    return Number.isNaN(this.mark.left) ? this.cssMarkLeft : (this.mark.left / 100) * this.cssW;
  }

  /** Scroll update: re-measure when the layout changed, then run the trigger. */
  onScroll(y: number, version: number): void {
    this.y = y;
    if (version !== this.version) {
      this.version = version;
      const r = this.root.getBoundingClientRect();
      this.top = r.top + window.scrollY;
      this.height = r.height;
      this.measureMark();
    }
    // Reduced motion (switched on at runtime) freezes the outro where it is.
    if (this.paused) return;
    const range = triggerRange(this.top, window.innerHeight, this.range);
    const action = this.trigger.update(y, range.start, range.end);
    if (action === 'play') this.play();
    else if (action === 'reverse') this.reverse();
  }

  private play(): void {
    this.target = 1;
    this.playedAt = performance.now();
    this.slideTo(markTarget(this.cssW));
  }

  private reverse(): void {
    // The pending construction start is dropped too (the original's timer would still fire).
    this.playedAt = null;
    this.t = 0;
    this.target = 0;
    this.slideTo(50);
  }

  private slideTo(percent: number): void {
    if (Number.isNaN(this.mark.left)) {
      this.mark.left = this.cssW > 0 ? (this.cssMarkLeft / this.cssW) * 100 : percent;
    }
    this.markTween?.kill();
    this.markTween = gsap.to(this.mark, {
      left: percent,
      duration: 1,
      ease: 'power2.inOut',
      onUpdate: this.applyMark,
    });
  }

  private applyMark = (): void => {
    this.markEl.style.left = `${this.mark.left}%`;
  };

  /** Jump the construction to time `t` (tests): played, X in its slot, glow fully up. */
  seek(t: number): void {
    this.trigger.played = true;
    this.markTween?.kill();
    this.markTween = null;
    if (Number.isNaN(this.mark.left)) this.measureMark();
    this.mark.left = markTarget(this.cssW);
    this.applyMark();
    this.target = 1;
    this.vis = 1;
    this.playedAt = performance.now() - BUILD_DELAY_MS - clamp01(t) * BUILD_MS;
    this.drawnT = -1;
  }

  /** Per animation frame: lerp the glow, advance the clock and redraw while near. */
  tick(time: number, dtSeconds: number): void {
    if (document.hidden || this.paused) return;
    const vh = window.innerHeight;
    const rectTop = this.top - this.y;
    const rectBottom = rectTop + this.height;
    if (!(rectTop <= 1.5 * vh && rectBottom >= -0.5 * vh)) return;

    this.vis += (this.target - this.vis) * (1 - Math.pow(0.96, dtSeconds * 60));
    if (Math.abs(this.target - this.vis) < 1e-4) this.vis = this.target;
    this.glow.draw(this.options.capture ? 0 : time, this.vis);

    this.t = this.playedAt === null ? 0 : buildProgress(performance.now() - this.playedAt);
    const sliding = this.markTween?.isActive() ?? false;
    if (this.t !== this.drawnT || this.sizeDirty || sliding) {
      const d = this.build.canvas.width / (this.cssW || 1);
      this.build.draw(
        this.t,
        this.markLeftPx() * d,
        this.markTop * d,
        this.markW * d,
        this.markH * d,
      );
      this.drawnT = this.t;
      this.sizeDirty = false;
    }
    this.frames++;
  }

  /**
   * Reduced motion switched on at runtime: the trigger stops, a running X slide jumps to its end
   * and both canvases are blanked. Switching it off again lets the next scroll update resume.
   */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.markTween?.progress(1);
      this.markTween?.kill();
      this.markTween = null;
      this.glow.clear();
      this.build.clear();
      this.drawnT = -1;
    }
  }

  /** Stop the X tween (the page's teardown). */
  destroy(): void {
    this.markTween?.kill();
    this.markTween = null;
    this.paused = true;
  }

  state(): OutroState {
    return {
      played: this.trigger.played,
      t: this.t,
      vis: this.vis,
      frames: this.frames,
      markLeft: this.mark.left,
    };
  }
}

/**
 * Start the outro on the 3D path: scroll trigger from the engine, drawing on the GSAP ticker.
 * `?capture` seeds the glow and freezes its drift, for repeatable screenshots.
 */
export function initOutro(engine: ScrollEngine, scope: Teardown): OutroScene | null {
  const root = document.getElementById('outro');
  const mark = document.getElementById('outro-mark');
  const glow = document.getElementById('outro-glow');
  const build = document.getElementById('outro-canvas');
  if (
    !root ||
    !(mark instanceof SVGElement) ||
    !(glow instanceof HTMLCanvasElement) ||
    !(build instanceof HTMLCanvasElement)
  ) {
    return null;
  }
  const capture = new URLSearchParams(window.location.search).has('capture');
  const scene = new OutroScene(root, mark, glow, build, { capture });
  scope.listen(window, 'resize', () => scene.resize());
  scope.subscribe(engine, (frame, runways) => scene.onScroll(frame.y, runways.version));
  scope.tick((time, deltaTime) => scene.tick(time, deltaTime / 1000));
  scope.media('(prefers-reduced-motion: reduce)', (reduced) => scene.setPaused(reduced));
  scope.add(() => scene.destroy());
  if (debugHooksEnabled()) {
    window.__outro = {
      state: () => scene.state(),
      seek: (t: number) => scene.seek(t),
    };
  }
  return scene;
}

declare global {
  interface Window {
    /** Outro probe for tests, present only on the 3D path. */
    __outro?: { state(): OutroState; seek(t: number): void };
  }
}
