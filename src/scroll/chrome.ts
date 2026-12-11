/**
 * Scroll-driven chrome: body state attributes (current section, light theme), header
 * visibility and compact state, and the section rail. Rules follow the original
 * (docs/spec/m2-scroll.md).
 */
import type { ScrollEngine } from './engine';
import type { RunwayRegistry } from './registry';
import { RAIL_ORDER, RUNWAY_ROLES, railTicks, serviceItemSpan, type RailKey } from './sections';

/** Scroll distance in one direction before the header hides or reappears. */
const HEADER_HIDE_DELTA = 8;

export interface ChromeState {
  section: string;
  light: boolean;
  railKey: RailKey | null;
  ticks: number;
}

/** Snap lands within a pixel or two of a stop; treat that as on the stop. */
const EDGE = 2;

/**
 * A runway becomes the current section as soon as its top enters the bottom of the viewport.
 * Once the ledger enters, the section is `footer`. Names use underscores, as on the original.
 * Cognexa starts early, when the third service item enters (spec m11 §2.3).
 */
export function readState(
  y: number,
  vh: number,
  runways: RunwayRegistry,
  ticks: number[] = railTicks(runways, vh),
): ChromeState {
  const lit = ticks.filter((t) => y >= t - EDGE).length;
  if (runways.ledgerStart < y + vh - EDGE) {
    return { section: 'footer', light: false, railKey: null, ticks: lit };
  }
  const probe = y + vh - EDGE;
  let runway = runways.at(probe) ?? 'kv';
  if (runway === 'service' && probe >= serviceItemSpan(runways, 2).start) runway = 'cognexa';
  const role = RUNWAY_ROLES[runway];
  return { section: runway.replace(/-/g, '_'), light: role.light, railKey: role.rail, ticks: lit };
}

export function initScrollChrome(engine: ScrollEngine, root: Document = document): () => void {
  const body = root.body;
  const header = root.querySelector<HTMLElement>('.header');
  const rail = root.querySelector<HTMLElement>('.rail');
  const items = RAIL_ORDER.map((key) =>
    root.querySelector<HTMLElement>(`.rail__item[data-rail="${key}"]`),
  );
  const subs = Array.from(root.querySelectorAll<HTMLElement>('.rail__sub'));

  let anchorY = window.scrollY;
  let prevY = window.scrollY;
  let ticks: number[] = [];
  let ticksVersion = -1;
  let ticksVh = 0;
  let anchorDir = 0;
  let scrollingDown = false;

  const setAttr = (el: HTMLElement | null, name: string, value: string) => {
    if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
  };

  return engine.subscribe((frame, runways) => {
    const y = frame.y;
    const vh = window.innerHeight;
    if (runways.version !== ticksVersion || vh !== ticksVh) {
      ticks = railTicks(runways, vh);
      ticksVersion = runways.version;
      ticksVh = vh;
    }
    const state = readState(y, vh, runways, ticks);

    setAttr(body, 'data-section', state.section);
    // The light theme is the 3D wipe's backdrop; the static (no-3D) layout stays dark. Reduced
    // motion is checked too, since the first call runs before the fallback class is set.
    const static3d =
      body.classList.contains('no-3d') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setAttr(body, 'data-light', String(state.light && !static3d));

    // Over the 3D scenes the header stays put. From Cognexa on it hides while scrolling down
    // and returns on the way back up.
    // The turn happened at the previous position, so measure travel from there.
    if (frame.direction !== 0 && frame.direction !== anchorDir) {
      anchorDir = frame.direction;
      anchorY = prevY;
    }
    prevY = y;
    if (Math.abs(y - anchorY) > HEADER_HIDE_DELTA) scrollingDown = anchorDir > 0;
    const hideZone = state.section === 'cognexa' || state.section === 'footer';
    const menuOpen = root.documentElement.classList.contains('menu-open');
    setAttr(body, 'data-header-hidden', String(hideZone && scrollingDown && !menuOpen));
    header?.classList.toggle('is-compact', state.section === 'footer');

    rail?.classList.toggle('is-visible', state.railKey !== null);
    items.forEach((item, i) =>
      setAttr(item, 'data-active', String(RAIL_ORDER[i] === state.railKey)),
    );
    subs.forEach((sub, i) => setAttr(sub, 'data-active', String(i < state.ticks)));
  });
}
