/**
 * Works intro copy: the hero claim fades in over the first 8 % of the runway and out from
 * 34 %; the stakes lines fade in from 52 % and out from 86 %. Linear ramps on the raw scroll
 * progress; hidden blocks are made inert (except the hero's h1). Spec m6 §6.1.
 */
import type { ScrollEngine } from '../scroll/engine';
import { worksTitleProgress } from './kv';
import type { Teardown } from '../util/teardown';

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

/**
 * Each layer's fade window, and what turns inert while it is hidden. The hero keeps its claim
 * (the page's h1) in the accessibility tree at all times, so headings navigation always finds
 * it; only the rest of the hero, which holds its link, goes inert.
 */
const LAYERS: Array<[selector: string, window: [number, number, number, number], inert: string]> = [
  ['.hero-layer', [0, 0.08, 0.34, 0.1], '.hero__inner > :not(.hero__claim)'],
  ['.stakes-layer', [0.52, 0.08, 0.86, 0.14], ''],
];

export function initWorksIntro(engine: ScrollEngine, scope: Teardown): void {
  const layers = LAYERS.flatMap(([selector, window, inert]) => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return [];
    const targets = inert ? [...el.querySelectorAll<HTMLElement>(inert)] : [el];
    return [{ el, window, targets, last: -1 }];
  });
  if (layers.length === 0) return;
  scope.subscribe(engine, (frame, runways) => {
    const p = worksTitleProgress(runways, frame.y, window.innerHeight);
    for (const layer of layers) {
      const opacity = fadeWindow(p, ...layer.window);
      if (opacity === layer.last) continue;
      layer.last = opacity;
      layer.el.style.opacity = String(opacity);
      for (const target of layer.targets) target.toggleAttribute('inert', opacity < 0.05);
    }
  });
}
