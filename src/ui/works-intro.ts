/**
 * Works intro copy: the hero claim fades in over the first 8 % of the runway and out from
 * 34 %; the stakes lines fade in from 52 % and out from 86 %. Linear ramps on the raw scroll
 * progress; hidden blocks are made inert. Spec m6 §6.1.
 */
import type { ScrollEngine } from '../scroll/engine';
import { worksTitleProgress } from './kv';

/** 0 → 1 over [inStart, inStart + inLength], then 1 → 0 over [outStart, outStart + outLength]. */
export function fadeWindow(
  p: number,
  inStart: number,
  inLength: number,
  outStart: number,
  outLength: number,
): number {
  const fadeIn = Math.min(1, Math.max(0, p - inStart) / inLength);
  const fadeOut = Math.max(0, 1 - Math.max(0, p - outStart) / outLength);
  return fadeIn * fadeOut;
}

const LAYERS: Array<[selector: string, window: [number, number, number, number]]> = [
  ['.hero-layer', [0, 0.08, 0.34, 0.1]],
  ['.stakes-layer', [0.52, 0.08, 0.86, 0.14]],
];

export function initWorksIntro(engine: ScrollEngine): void {
  const layers = LAYERS.flatMap(([selector, window]) => {
    const el = document.querySelector<HTMLElement>(selector);
    return el ? [{ el, window, last: -1 }] : [];
  });
  if (layers.length === 0) return;
  engine.subscribe((frame, runways) => {
    // The static (no-3D) layout shows both blocks in the flow; leave them alone there.
    if (document.body.classList.contains('no-3d')) return;
    const p = worksTitleProgress(runways, frame.y, window.innerHeight);
    for (const layer of layers) {
      const opacity = fadeWindow(p, ...layer.window);
      if (opacity === layer.last) continue;
      layer.last = opacity;
      layer.el.style.opacity = String(opacity);
      layer.el.toggleAttribute('inert', opacity < 0.05);
    }
  });
}
