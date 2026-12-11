/**
 * Cognexa copy: the fixed `.cognexa` layer (shade, shrinking frame, copy) that fades in over
 * the black frame left by the reel peel, and out again into the ledger. Driven by the raw
 * cognexa progress, unsmoothed. Spec m11 §2.2, §3.2.
 */
import type { ScrollEngine } from '../scroll/engine';
import type { Teardown } from '../util/teardown';
import type { RunwayRegistry } from '../scroll/registry';
import { serviceItemSpan } from '../scroll/sections';
import type { Stage } from '../gl/stage';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Third service item: its top at the viewport bottom → its bottom at the viewport bottom. */
export function cognexaInProgress(runways: RunwayRegistry, y: number, vh: number): number {
  const item = serviceItemSpan(runways, 2);
  const h = item.end - item.start;
  if (h <= 0) return 0;
  return clamp01((y - (item.start - vh)) / h);
}

/** Cognexa runway: its top at the viewport bottom → its bottom at the viewport bottom. */
export function cognexaProgress(runways: RunwayRegistry, y: number, vh: number): number {
  const { start, end } = runways.span('cognexa');
  const h = end - start;
  if (h <= 0) return 0;
  return clamp01((y - (start - vh)) / h);
}

/** Layer opacity: in over 0.18 → 0.6, out over 0.92 → 1, forced off on `footer`. */
export function cognexaOpacity(progress: number, section: string): number {
  if (section === 'footer') return 0;
  return clamp01((progress - 0.18) / 0.42) * clamp01((1 - progress) / 0.08);
}

export class CognexaLayer {
  private frame: HTMLElement | null;
  private visible: boolean | null = null;
  private opacity = -1;

  constructor(private root: HTMLElement) {
    this.frame = root.querySelector<HTMLElement>('.cognexa__frame');
  }

  /** Raw cognexa progress and the current section; called every animation frame. */
  update(progress: number, section: string): void {
    const s = cognexaOpacity(progress, section);
    if (s !== this.opacity) {
      this.opacity = s;
      const value = String(s);
      this.root.style.opacity = value;
      // The frame's size follows the layer's opacity: it closes in as the copy fades in.
      this.frame?.style.setProperty('--progress', value);
    }
    const visible = s > 0.01;
    if (visible !== this.visible) {
      this.visible = visible;
      this.root.dataset.visible = String(visible);
      // Hidden links must not take focus.
      this.root.inert = !visible;
    }
  }
}

/**
 * Run the Cognexa layer every animation frame, after the service copy. Only called when the 3D
 * stage is up: on the static page the layer stays in the flow.
 */
export function initCognexa(
  engine: ScrollEngine,
  stage: Stage,
  scope: Teardown,
): CognexaLayer | null {
  const root = document.querySelector<HTMLElement>('.cognexa');
  if (!root) return null;
  const layer = new CognexaLayer(root);
  let y = window.scrollY;
  scope.subscribe(engine, (frame) => {
    y = frame.y;
  });
  scope.tick(() => {
    layer.update(cognexaProgress(engine.runways, y, window.innerHeight), stage.currentSection);
  });
  return layer;
}
