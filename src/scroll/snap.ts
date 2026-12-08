/**
 * Scroll snapping. After wheel or touch input stops, the page settles on the nearest stop,
 * but only inside the two snapping zones the original uses:
 *  - the works gallery: seven evenly spaced stops, one per project;
 *  - from the works outro to the end of Cognexa: one stop per scene.
 * The first screen, the works intro, the gap after the gallery and the ledger scroll freely.
 * Stop positions are in docs/spec/m2-scroll.md.
 */
import type Lenis from 'lenis';
import type { RunwayRegistry } from './registry';

/** Delay after the last wheel or touch input before snapping (ms). */
export const SNAP_DEBOUNCE = 500;

export interface SnapZone {
  from: number;
  to: number;
  stops: number[];
}

export function snapZones(runways: RunwayRegistry, vh: number): SnapZone[] {
  const works = runways.span('works');
  const worksStops: number[] = [];
  const last = works.end - vh;
  for (let i = 0; i < 7; i++) worksStops.push(works.start + ((last - works.start) * i) / 6);

  const outro = runways.span('works-outro').start;
  const sceneStops = [
    outro + 0.5 * vh,
    runways.span('mission-in').start,
    runways.span('mission').start,
    runways.span('calc').start,
    runways.span('vision').start,
    runways.span('vision').end - vh,
    runways.span('service').start,
    runways.span('service').start + 1.4 * vh,
    runways.span('cognexa').start + 0.71 * vh,
  ];

  return [
    { from: works.start, to: last, stops: worksStops },
    { from: outro, to: runways.ledgerStart - vh, stops: sceneStops },
  ];
}

/** Where to settle from `y`, or null when `y` is in a free-scrolling stretch. */
export function snapTarget(y: number, zones: SnapZone[]): number | null {
  const zone = zones.find((z) => y >= z.from - 0.5 && y <= z.to + 0.5);
  if (!zone) return null;
  let best: number | null = null;
  for (const stop of zone.stops) {
    if (best === null || Math.abs(stop - y) < Math.abs(best - y)) best = stop;
  }
  return best;
}

/**
 * Settle on a stop once scrolling has been quiet for SNAP_DEBOUNCE. Every scroll movement
 * (wheel, touch momentum, keys, scrollbar) restarts the wait, so a snap never cuts into a
 * scroll that is still moving, and the snap's own glide ends on the stop it aimed for.
 */
export function initSnap(lenis: Lenis, runways: RunwayRegistry): () => void {
  let timer = 0;
  const settle = () => {
    if (lenis.isStopped) return;
    const from = lenis.targetScroll;
    const target = snapTarget(from, snapZones(runways, window.innerHeight));
    if (target !== null && Math.abs(target - from) > 1) lenis.scrollTo(target, { lock: false });
  };
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(settle, SNAP_DEBOUNCE);
  };
  const off = lenis.on('scroll', schedule);
  return () => {
    window.clearTimeout(timer);
    off();
  };
}
