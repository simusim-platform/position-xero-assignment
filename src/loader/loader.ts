/**
 * First-visit loader: a construction drawing (guides, circles, the X's arms) draws itself on
 * a 2D canvas while a scrambled tagline resolves letter by letter; the X logo is then traced
 * over the guides. When both the drawing and the page are ready, the loader fades out and
 * hands its last frame to the WebGL stage (from M4).
 * Timings and geometry: docs/spec/m3-loader.md.
 */
import { cubicBezier } from './easing';
import {
  ARM_EXTEND,
  ARM_SPACING,
  ARM_TOP,
  CENTER,
  DIAGONAL_HALF,
  GUIDE_ROWS,
  INNER_RADIUS,
  LEFT,
  OUTER_RADIUS,
  RIGHT,
  logoOutline,
} from './geometry';

export const TAGLINE = 'Web development & SEO for service businesses.';
const SCRAMBLE_GLYPHS = ['X', 'E', 'R', 'O'];

/** Seconds for the drawing's progress cap to reach 1. */
const GUIDE_RAMP = 0.25;
/** Per-frame easing of the drawn guides toward the displayed progress. */
const GUIDE_FOLLOW = 0.3;
/** Milliseconds to trace the logo once the guides have settled. */
const LOGO_TRACE = 400;
/** Milliseconds of the fade-out (matches the CSS opacity transition). */
export const FADE_OUT = 300;
const TEXT_DELAY = 80;
const SCRAMBLE_TICK = 32;
const CHAR_FIRST = 120;
const CHAR_STEP = 14;

const DIM = 'rgba(84,84,84,0.9)';
const MID = 'rgba(145,145,145,0.9)';
const LOGO = '#bbb';
const DASH = [4, 4];
const logoEase = cubicBezier(0.53, 0.25, 0.3, 0.99);

interface Char {
  ch: string;
  span: HTMLSpanElement;
  at: number;
  done: boolean;
}

export class Loader {
  /** Resolves when the logo has been traced (the drawing is complete). */
  readonly finished: Promise<void>;

  private ctx: CanvasRenderingContext2D;
  private target = 0;
  private shown = 0;
  private guides = 0;
  private logoStart = -1;
  private logo = -1;
  private start = performance.now();
  private raf = 0;
  private scramble = 0;
  private textTimer = 0;
  private stopped = false;
  private resolveFinished!: () => void;
  private readonly shape = logoOutline();
  private readonly onResize = () => this.resize();

  constructor(
    private el: HTMLElement,
    private canvas: HTMLCanvasElement,
    private text: HTMLElement,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.finished = new Promise((resolve) => (this.resolveFinished = resolve));
    this.resize();
    window.addEventListener('resize', this.onResize);
    this.raf = requestAnimationFrame(this.frame);
    this.textTimer = window.setTimeout(() => this.startText(), TEXT_DELAY);
  }

  /** Report page-load progress (0–1). Progress never goes backwards. */
  setProgress(value: number): void {
    this.target = Math.max(this.target, Math.min(1, value));
  }

  /** A square copy of the finished drawing, for the WebGL stage to continue from. */
  snapshot(size = 2048): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = out.height = size;
    const side = Math.min(this.canvas.width, this.canvas.height);
    out
      .getContext('2d')
      ?.drawImage(
        this.canvas,
        (this.canvas.width - side) / 2,
        (this.canvas.height - side) / 2,
        side,
        side,
        0,
        0,
        size,
        size,
      );
    return out;
  }

  /** Fade out, then stop drawing. */
  hide(): Promise<void> {
    this.el.dataset.done = 'true';
    return new Promise((resolve) =>
      window.setTimeout(() => {
        this.stop();
        resolve();
      }, FADE_OUT),
    );
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.textTimer);
    window.clearInterval(this.scramble);
    window.removeEventListener('resize', this.onResize);
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.canvas.width = Math.round(this.canvas.clientWidth * dpr);
    this.canvas.height = Math.round(this.canvas.clientHeight * dpr);
    // Resizing clears the canvas; repaint so a finished drawing (and its snapshot) survives.
    this.draw();
  }

  private startText(): void {
    const glyph = () => SCRAMBLE_GLYPHS[Math.floor(Math.random() * SCRAMBLE_GLYPHS.length)] ?? 'X';
    this.text.textContent = '';
    const chars: Char[] = [...TAGLINE].map((ch, i) => {
      const span = document.createElement('span');
      span.className = 'loading__char';
      const space = ch === ' ';
      span.textContent = space ? ' ' : glyph();
      span.style.opacity = space ? '0' : '0.3';
      this.text.appendChild(span);
      return { ch, span, at: CHAR_FIRST + i * CHAR_STEP, done: space };
    });
    const t0 = performance.now();
    this.scramble = window.setInterval(() => {
      const elapsed = performance.now() - t0;
      let all = true;
      for (const c of chars) {
        if (c.done) continue;
        if (elapsed >= c.at) {
          c.span.textContent = c.ch;
          c.span.style.opacity = '1';
          c.done = true;
        } else {
          c.span.textContent = glyph();
          all = false;
        }
      }
      if (all) window.clearInterval(this.scramble);
    }, SCRAMBLE_TICK);
  }

  private frame = (now: number): void => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.frame);
    const cap = Math.min(1, (now - this.start) / 1000 / GUIDE_RAMP);
    this.shown = Math.min(this.target, cap);
    this.guides += (this.shown - this.guides) * GUIDE_FOLLOW;

    const settled =
      this.target >= 0.999 && cap >= 0.999 && Math.abs(this.shown - this.guides) < 0.01;
    if (this.logo < 0 && settled) {
      this.logoStart = now;
      this.logo = 0;
    }
    if (this.logo >= 0 && this.logo < 1) {
      this.logo = Math.min(1, (now - this.logoStart) / LOGO_TRACE);
      if (this.logo >= 1) {
        this.draw();
        this.resolveFinished();
        return;
      }
    }
    this.draw();
  };

  private draw(): void {
    const { ctx } = this;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const size = Math.min(w, h) * 1.25;
    const ox = (w - size) / 2;
    const oy = (h - size) / 2;
    const X = (u: number) => ox + u * size;
    const Y = (v: number) => oy + v * size;
    const g = this.guides;
    const phase = (from: number, to: number) => Math.max(0, Math.min(1, (g - from) / (to - from)));

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = Math.max(1, size / 2304);

    const line = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      t: number,
      color: string,
      dash?: number[],
    ) => {
      if (t <= 0) return;
      ctx.save();
      if (dash) ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
      ctx.stroke();
      ctx.restore();
    };
    const arc = (r: number, t: number, width?: number) => {
      if (t <= 0) return;
      ctx.save();
      ctx.strokeStyle = DIM;
      ctx.setLineDash(DASH);
      if (width) ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(X(CENTER.x), Y(CENTER.y), r * size, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    // 1. Vertical guides: centre line and the two outer verticals, drawn top to bottom.
    const verticals = phase(0, 0.11);
    line(X(0.5), Y(0.26), X(0.5), Y(0.74), verticals, DIM, DASH);
    for (const u of [LEFT.x, RIGHT.x]) line(X(u), Y(0.2), X(u), Y(0.78), verticals, DIM, DASH);

    // 2. Horizontal rows, alternating direction; the top row is brighter.
    const rows = phase(0.045, 0.33);
    GUIDE_ROWS.forEach((v, i) => {
      const fromLeft = i % 2 === 1;
      const a = fromLeft ? X(-0.1) : X(1.1);
      const b = fromLeft ? X(1.1) : X(-0.1);
      line(a, Y(v), b, Y(v), rows, i === 0 ? MID : DIM);
    });

    // 3. Outer dashed circle, clockwise from 12 o'clock.
    arc(OUTER_RADIUS, phase(0.045, 0.44));

    // 4. The X's two arms, each three parallel strokes extended far past the mark.
    const arms = [
      { a: { x: LEFT.x, y: ARM_TOP }, b: RIGHT, t: phase(0.24, 0.44) },
      { a: { x: RIGHT.x, y: ARM_TOP }, b: LEFT, t: phase(0.1, 0.27) },
    ];
    for (const arm of arms) {
      const ax = X(arm.a.x);
      const ay = Y(arm.a.y);
      const dx = X(arm.b.x) - ax;
      const dy = Y(arm.b.y) - ay;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (let k = -1; k <= 1; k++) {
        const off = k * size * ARM_SPACING;
        line(
          ax - dx * ARM_EXTEND + nx * off,
          ay - dy * ARM_EXTEND + ny * off,
          ax + dx * (1 + ARM_EXTEND) + nx * off,
          ay + dy * (1 + ARM_EXTEND) + ny * off,
          arm.t,
          MID,
        );
      }
    }

    // 5. Inner dashed circle, slightly heavier.
    arc(INNER_RADIUS, phase(0.17, 0.44), Math.max(1, size / 1600));

    // 6. Dashed diagonals through the centre.
    const diag = phase(0.19, 0.41);
    const cx = X(CENTER.x);
    const cy = Y(CENTER.y);
    const d = DIAGONAL_HALF * size;
    line(cx - d, cy - d, cx + d, cy + d, diag, DIM, DASH);
    line(cx + d, cy - d, cx - d, cy + d, diag, DIM, DASH);

    // 7. Trace the logo over the finished guides.
    if (this.logo >= 0) {
      const e = logoEase(this.logo);
      ctx.save();
      ctx.strokeStyle = LOGO;
      ctx.lineWidth = Math.max(1.4, size / 1150);
      this.tracePath(this.shape.outline, e, size, ox, oy);
      this.tracePath(this.shape.bar, Math.max(0, (e - 0.25) / 0.75), size, ox, oy);
      ctx.restore();
    }

    // 8. Fade both edges to black.
    const edge = w * 0.1;
    const left = ctx.createLinearGradient(0, 0, edge, 0);
    left.addColorStop(0, 'rgba(0,0,0,1)');
    left.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = left;
    ctx.fillRect(0, 0, edge, h);
    const right = ctx.createLinearGradient(w, 0, w - edge, 0);
    right.addColorStop(0, 'rgba(0,0,0,1)');
    right.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = right;
    ctx.fillRect(w - edge, 0, edge, h);
  }

  /** Stroke the first `fraction` of a polyline's total length. */
  private tracePath(
    points: Array<[number, number]>,
    fraction: number,
    size: number,
    ox: number,
    oy: number,
  ): void {
    if (fraction <= 0) return;
    const { ctx } = this;
    const pt = (i: number): [number, number] => {
      const p = points[i] ?? [0, 0];
      return [ox + p[0] * size, oy + p[1] * size];
    };
    const lengths: number[] = [];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = pt(i - 1);
      const [x1, y1] = pt(i);
      const l = Math.hypot(x1 - x0, y1 - y0);
      lengths.push(l);
      total += l;
    }
    let left = total * fraction;
    const [sx, sy] = pt(0);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    for (let i = 1; i < points.length && left > 0; i++) {
      const l = lengths[i - 1] ?? 0;
      const k = l > 0 ? Math.min(1, left / l) : 1;
      const [x0, y0] = pt(i - 1);
      const [x1, y1] = pt(i);
      ctx.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
      left -= l;
    }
    ctx.stroke();
  }
}
