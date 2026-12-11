/**
 * Mission copy ("POSITION ZERO"): a fixed layer that draws its title outline, raises its
 * three lines and fades in its sentence with `missionIn`, then blurs and fades out with
 * `calcIn`. A CSS mask opens it from the bottom-left in step with the WebGL wipe.
 * Every value is written per animation frame; there are no CSS transitions. Spec m8 §2, §9.
 */
import type { ScrollEngine } from '../scroll/engine';
import type { Teardown } from '../util/teardown';
import type { RunwayRegistry } from '../scroll/registry';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Works outro: runway top at the viewport bottom → runway bottom at the viewport bottom. */
export function worksOutroProgress(runways: RunwayRegistry, y: number, vh: number): number {
  const { start, end } = runways.span('works-outro');
  const length = end - start;
  if (length <= 0) return y >= start - vh ? 1 : 0;
  return clamp01((y - (start - vh)) / length);
}

/** Mission in: runway top at the viewport bottom → at the viewport top. */
export function missionInProgress(runways: RunwayRegistry, y: number, vh: number): number {
  return clamp01((y - (runways.span('mission-in').start - vh)) / vh);
}

/** Calculator in: runway top at the viewport bottom → at the viewport top. */
export function calcInProgress(runways: RunwayRegistry, y: number, vh: number): number {
  return clamp01((y - (runways.span('calc').start - vh)) / vh);
}

/** Vision in: runway top at the viewport bottom → at the viewport top (M9 calc exit, M10). */
export function visionProgress(runways: RunwayRegistry, y: number, vh: number): number {
  return clamp01((y - (runways.span('vision').start - vh)) / vh);
}

/** Vision out: vision-out runway top at the viewport bottom → at the viewport top (M10). */
export function visionOutProgress(runways: RunwayRegistry, y: number, vh: number): number {
  return clamp01((y - (runways.span('vision-out').start - vh)) / vh);
}

/**
 * The reveal "magnet": below one half the shown progress trails at 70 %, from one half on it
 * jumps ahead (0.5 → 0.65), so the copy lands in two beats.
 */
export function mvMagnet(v: number): number {
  const r = Math.round(v);
  return r - (r - v) * 0.7;
}

/** Line `index` of `count`: fades and rises in over 0.1 of shown progress, eased out. */
export function lineReveal(o: number, index: number, count: number): number {
  const start = (index / count) * 0.8;
  const d = clamp01((o - start) / 0.1);
  return 1 - Math.pow(1 - d, 3);
}

/** Exit into the calculator: full until calcIn 0, gone by 0.5. */
export function mvFade(calcIn: number): number {
  return Math.max(0, 1 - 2 * calcIn);
}

/** Shown while entering and until the calculator has nearly arrived. */
export function mvVisible(enter: number, exit: number): boolean {
  return enter > 0.02 && exit < 0.98;
}

/** The mask edge trails the raw progress by 1.5 points. */
export function maskHeight(missionIn: number): number {
  return Math.max(0, missionIn * 100 - 1.5);
}

/**
 * Shared controller for the `.mv` copy layers (mission and vision): smoothed
 * entry, the magnet, title stroke and fill, staggered lines and the exit blur.
 */
export class MvLayer {
  private lines: HTMLElement[];
  private title: SVGElement | null;
  private sentence: HTMLElement | null;
  /** Smoothed entry progress and its magnet-pulled follower (the progress shown). */
  private inn = 0;
  private mag = 0;

  constructor(protected root: HTMLElement) {
    this.lines = Array.from(root.querySelectorAll<HTMLElement>('.mv__line'));
    this.title = root.querySelector<SVGElement>('.mv__ttl-text');
    this.sentence = root.querySelector<HTMLElement>('.mv__en');
    this.title?.style.setProperty('stroke-dasharray', '500');
    this.title?.style.setProperty('stroke-dashoffset', '500');
    for (const line of this.lines) {
      line.style.opacity = '0';
      line.style.transform = 'translateY(8px)';
    }
    if (this.sentence) this.sentence.style.opacity = '0';
  }

  /** Shown progress (after smoothing and the magnet). */
  get shown(): number {
    return this.mag;
  }

  /** `enter` and `exit` are raw scroll progress values; `dt` in seconds. */
  update(enter: number, exit: number, dt: number): void {
    const k = Math.min(1, 8 * dt);
    this.inn += (enter - this.inn) * k;
    this.mag += (mvMagnet(this.inn) - this.mag) * k;
    const o = this.mag;

    if (this.title) {
      this.title.style.setProperty('stroke-dashoffset', String(500 * (1 - o)));
      this.title.style.setProperty('--fill', String(Math.max(0, (o - 0.55) / 0.45)));
    }
    this.lines.forEach((line, i) => {
      const e = lineReveal(o, i, this.lines.length);
      line.style.opacity = String(e);
      line.style.transform = `translateY(${(1 - e) * 8}px)`;
    });
    if (this.sentence) this.sentence.style.opacity = String(o);

    const fade = mvFade(exit);
    const visible = mvVisible(enter, exit);
    this.root.style.filter = `blur(${(1 - fade) * 10}px)`;
    this.root.style.opacity = String(visible ? fade : 0);
    this.root.dataset.visible = String(visible);
  }
}

/** The mission layer adds the diagonal mask that follows the WebGL wipe. */
export class MissionCopy extends MvLayer {
  override update(missionIn: number, calcIn: number, dt: number): void {
    super.update(missionIn, calcIn, dt);
    this.root.style.setProperty('--mask-height', `${maskHeight(missionIn)}%`);
  }
}

/**
 * Run the mission copy every animation frame (after the scroll engine's own tick, so it
 * sees this frame's position). Only called when the 3D stage is up.
 */
export function initMission(engine: ScrollEngine, scope: Teardown): MissionCopy | null {
  const el = document.querySelector<HTMLElement>('.mv--mission');
  if (!el) return null;
  const copy = new MissionCopy(el);
  let y = window.scrollY;
  scope.subscribe(engine, (frame) => {
    y = frame.y;
  });
  let last = -1;
  scope.tick(() => {
    const now = performance.now();
    const dt = last < 0 ? 0.016 : Math.min(0.05, (now - last) / 1000);
    last = now;
    const vh = window.innerHeight;
    const runways = engine.runways;
    copy.update(missionInProgress(runways, y, vh), calcInProgress(runways, y, vh), dt);
  });
  return copy;
}

/**
 * Run the vision copy ("THE FIRST 90 DAYS") every animation frame: in with `vision`, out with
 * `visionOut`. Its columns are not `.mv__line`s, so they show with the layer (spec m10 §4).
 * Added after the calculator's ticker, so the frame order is mission → calc → vision.
 */
export function initVision(engine: ScrollEngine, scope: Teardown): MvLayer | null {
  const el = document.querySelector<HTMLElement>('.mv--vision');
  if (!el) return null;
  const copy = new MvLayer(el);
  let y = window.scrollY;
  scope.subscribe(engine, (frame) => {
    y = frame.y;
  });
  let last = -1;
  scope.tick(() => {
    const now = performance.now();
    const dt = last < 0 ? 0.016 : Math.min(0.05, (now - last) / 1000);
    last = now;
    const vh = window.innerHeight;
    const runways = engine.runways;
    copy.update(visionProgress(runways, y, vh), visionOutProgress(runways, y, vh), dt);
  });
  return copy;
}
