/**
 * Page sections as the chrome sees them, measured on the original (docs/spec/m2-scroll.md):
 * which rail item each runway lights, which runways use the light theme, and the scroll
 * positions at which the rail's twelve progress ticks light up.
 */
import type { RunwayName, RunwayRegistry, RunwaySpan } from './registry';

export type RailKey = 'kv' | 'works' | 'mission' | 'calc' | 'vision' | 'service';

interface RunwayRole {
  /** Rail item lit while this runway is the current section; null hides the rail. */
  rail: RailKey | null;
  light: boolean;
}

export const RUNWAY_ROLES: Record<RunwayName, RunwayRole> = {
  kv: { rail: null, light: false },
  'works-intro': { rail: 'kv', light: false },
  works: { rail: 'works', light: false },
  'works-outro': { rail: 'works', light: false },
  'mission-in': { rail: 'works', light: true },
  mission: { rail: 'mission', light: true },
  calc: { rail: 'calc', light: true },
  vision: { rail: 'vision', light: true },
  // Dark from the vision-bottom snap stop on, as the original reads scrolling down (spec m10
  // §2.3). Scrolling up the original turns light again at vision-out top; ours at its bottom.
  'vision-out': { rail: 'service', light: false },
  'service-in': { rail: 'service', light: false },
  service: { rail: 'service', light: false },
  cognexa: { rail: null, light: false },
};

export const RAIL_ORDER: readonly RailKey[] = [
  'kv',
  'works',
  'mission',
  'calc',
  'vision',
  'service',
];

/**
 * Scroll positions at which ticks 1–12 light (two per rail item). Each is a runway edge
 * offset by a fraction of the viewport height, or the middle works stop.
 */
export function railTicks(r: RunwayRegistry, vh: number): number[] {
  const top = (name: RunwayName) => r.span(name).start;
  const works = r.span('works');
  return [
    top('works-intro') + 0.3 * vh,
    top('works') - vh,
    works.start + (works.end - vh - works.start) / 2,
    top('works-outro'),
    top('mission') + 0.05 * vh,
    top('calc') - vh,
    top('calc') - 0.5 * vh,
    top('calc'),
    top('vision') - 0.5 * vh,
    top('vision'),
    top('vision-out'),
    top('service-in') - 0.5 * vh,
  ];
}

/**
 * Span of one of the three equal `.service-scroll__item`s (150lvh each), derived from the
 * service runway: start is the scroll position at which the item's top meets the viewport top.
 * Item 2 entering the viewport bottom starts the Cognexa section (spec m11 §2.3).
 */
export function serviceItemSpan(r: RunwayRegistry, i: number): RunwaySpan {
  const { start, end } = r.span('service');
  const h = (end - start) / 3;
  return { start: start + i * h, end: start + (i + 1) * h };
}
