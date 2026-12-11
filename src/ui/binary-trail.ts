/**
 * Binary trail: a full-screen 2D canvas over the WebGL stage on which short columns of 0/1
 * glyphs type themselves out behind the pointer, drift down and fade. Shown on every 3D
 * section, faded out over the ledger and footer. Spec m11 §7.
 *
 * Glyphs live in fixed-size typed arrays (a ring of MAX_GLYPHS slots, oldest overwritten),
 * and colours are pre-built strings with the fade applied through globalAlpha, so a frame
 * allocates nothing.
 */
import { RUNWAY_ROLES } from '../scroll/sections';

/** Most glyphs kept at once; the oldest go first. */
export const MAX_GLYPHS = 620;
const FONT = "600 12px 'IBM Plex Mono', ui-monospace, monospace";
/** Pointer moves shorter than this (px) spawn nothing. */
const MIN_MOVE = 0.8;
const LINE = 13;
const TYPE_DELAY = 26;
const DRIFT = 9;
const FLIP_CHANCE = 0.06;

const LEAD = 1;
const HEAT = 2;

/** Colours by theme: lead glyph, heat run, plain run. */
const DARK_INK = ['rgb(242,245,247)', 'rgb(255,106,31)', 'rgb(46,230,255)'] as const;
const LIGHT_INK = ['rgb(20,27,34)', 'rgb(188,68,12)', 'rgb(10,116,138)'] as const;
const CHARS = ['0', '1'] as const;

/** Section names (as in body `data-section`) that use the light theme. */
const LIGHT_SECTIONS = new Set(
  Object.entries(RUNWAY_ROLES)
    .filter(([, role]) => role.light)
    .map(([name]) => name.replace(/-/g, '_')),
);

export function isLightSection(section: string): boolean {
  return LIGHT_SECTIONS.has(section);
}

export class BinaryTrail {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  /** Fade of the whole trail, eased toward 1 on 3D sections and 0 on `footer`. */
  alpha = 0;

  // Glyph slots: position, timing (ms), char (0/1) and LEAD | HEAT flags.
  private x = new Float32Array(MAX_GLYPHS);
  private y = new Float32Array(MAX_GLYPHS);
  private born = new Float64Array(MAX_GLYPHS);
  private delay = new Float32Array(MAX_GLYPHS);
  private life = new Float32Array(MAX_GLYPHS);
  private char = new Uint8Array(MAX_GLYPHS);
  private flags = new Uint8Array(MAX_GLYPHS);
  private live = new Uint8Array(MAX_GLYPHS);
  /** Next slot to write (the oldest once the ring is full). */
  private head = 0;
  /** Number of live glyphs. */
  private count = 0;

  private seeded = false;
  private lastX = 0;
  private lastY = 0;
  /** Whether anything is on the canvas (skips clearing an already clear canvas). */
  private dirty = false;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(parent: HTMLElement = document.body) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'binary-trail';
    this.canvas.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointermove', this.onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', this.onLeave);
    window.addEventListener('blur', this.onLeave);
  }

  /** Glyphs alive now (a probe for tests). */
  get glyphCount(): number {
    return this.count;
  }

  /** Backing store at min(2, DPR), in CSS pixels through the transform. */
  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    // Resizing resets the context state, so set it up again.
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = FONT;
    ctx.textBaseline = 'top';
    this.dirty = false;
  }

  /** Spawn glyph runs behind a pointer move to (x, y); `now` in ms. */
  move(x: number, y: number, now = performance.now()): void {
    if (!this.seeded) {
      this.seeded = true;
      this.lastX = x;
      this.lastY = y;
      return;
    }
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    this.lastX = x;
    this.lastY = y;
    const d = Math.hypot(dx, dy);
    if (d < MIN_MOVE || this.alpha < 0.05) return;
    // Unit vectors behind the motion and across it.
    const bx = -dx / d;
    const by = -dy / d;
    const sx = dy / d;
    const sy = -dx / d;
    const runs = Math.min(4, 1 + Math.floor(d / 16));
    for (let r = 0; r < runs; r++) {
      const back = 16 + Math.random() * 52;
      const side = (Math.random() - 0.5) * 46;
      this.spawnRun(x + bx * back + sx * side, y + by * back + sy * side, now);
    }
  }

  /**
   * Draw one frame. `section` is the stage's current section, `light` whether it uses the light
   * theme, `dt` the frame step (s), `now` the clock (ms).
   */
  update(section: string, light: boolean, dt: number, now = performance.now()): void {
    // Nothing to do while the tab is hidden (the ticker usually stops too) or with reduced
    // motion turned on after load (the CSS hides the canvas as well).
    if (document.hidden || this.reduced.matches) return;
    const target = section === 'footer' ? 0 : 1;
    this.alpha += (target - this.alpha) * Math.min(1, 4 * Math.min(0.05, dt));

    const ctx = this.ctx;
    if (!ctx) return;
    if (this.dirty) {
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.dirty = false;
    }
    if (this.alpha < 0.01) {
      this.clear();
      return;
    }
    if (this.count === 0) return;

    const ink = light ? LIGHT_INK : DARK_INK;
    for (let i = 0; i < MAX_GLYPHS; i++) {
      if (!this.live[i]) continue;
      const u = (now - (this.born[i] ?? 0) - (this.delay[i] ?? 0)) / (this.life[i] ?? 1);
      if (u >= 1) {
        this.live[i] = 0;
        this.count--;
        continue;
      }
      if (u < 0) continue;
      // Pops in over the first 5 % of its life, then fades out.
      const a = (u < 0.05 ? u / 0.05 : 1 - (u - 0.05) / 0.95) * this.alpha;
      if (a <= 0) continue;
      if (Math.random() < FLIP_CHANCE) this.char[i] = (this.char[i] ?? 0) ^ 1;
      const f = this.flags[i] ?? 0;
      ctx.fillStyle = f & LEAD ? ink[0] : f & HEAT ? ink[1] : ink[2];
      ctx.globalAlpha = a;
      ctx.fillText(CHARS[this.char[i] ?? 0] ?? '0', this.x[i] ?? 0, (this.y[i] ?? 0) + DRIFT * u);
      this.dirty = true;
    }
    ctx.globalAlpha = 1;
  }

  /** Drop every glyph. */
  clear(): void {
    this.live.fill(0);
    this.count = 0;
  }

  destroy(): void {
    window.clearTimeout(this.resizeTimer);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onMove);
    document.documentElement.removeEventListener('pointerleave', this.onLeave);
    window.removeEventListener('blur', this.onLeave);
    this.canvas.remove();
  }

  /** A column of 4–9 glyphs typing downward from (x, y), one every TYPE_DELAY ms. */
  private spawnRun(x: number, y: number, now: number): void {
    const n = 4 + Math.floor(Math.random() * 6);
    const heat = Math.random() < 0.12 ? HEAT : 0;
    for (let k = 0; k < n; k++) {
      const i = this.head;
      this.head = (this.head + 1) % MAX_GLYPHS;
      if (!this.live[i]) this.count++;
      this.live[i] = 1;
      this.x[i] = x;
      this.y[i] = y + LINE * k;
      this.born[i] = now;
      this.delay[i] = TYPE_DELAY * k;
      this.life[i] = 900 + Math.random() * 700;
      this.char[i] = Math.random() < 0.5 ? 0 : 1;
      this.flags[i] = (k === 0 ? LEAD : 0) | heat;
    }
  }

  private onMove = (e: PointerEvent) => this.move(e.clientX, e.clientY);
  /** Leaving the window un-seeds, so re-entering elsewhere draws no long streak. */
  private onLeave = () => {
    this.seeded = false;
  };
  private resizeTimer = 0;
  private onResize = () => {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => this.resize(), 100);
  };
}
