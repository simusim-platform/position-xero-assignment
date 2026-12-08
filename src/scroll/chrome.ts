/**
 * Scroll-driven chrome: body state attributes (current section, light theme), header
 * visibility and compact state, and the section rail. Rules follow the original
 * (docs/spec/m2-scroll.md).
 */
import type { ScrollEngine } from './engine';
import type { RunwayName, RunwayRegistry } from './registry';
import { RAIL_ORDER, RUNWAY_ROLES, railTicks, type RailKey } from './sections';

/** Scroll distance in one direction before the header hides or reappears. */
const HEADER_HIDE_DELTA = 8;

export type Section = RunwayName | 'footer';

export interface ChromeState {
  section: Section;
  light: boolean;
  railKey: RailKey | null;
  ticks: number;
}

/**
 * A runway becomes the current section as soon as its top enters the bottom of the viewport.
 * Once the ledger enters, the section is `footer`.
 */
export function readState(y: number, vh: number, runways: RunwayRegistry): ChromeState {
  const ticks = railTicks(runways, vh).filter((t) => y >= t).length;
  if (runways.ledgerStart < y + vh)
    return { section: 'footer', light: false, railKey: null, ticks };
  const runway = runways.at(y + vh - 1) ?? 'kv';
  const role = RUNWAY_ROLES[runway];
  return { section: runway, light: role.light, railKey: role.rail, ticks };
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
  let anchorDir = 0;
  let scrollingDown = false;

  const setAttr = (el: HTMLElement | null, name: string, value: string) => {
    if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
  };

  return engine.subscribe((frame, runways) => {
    const y = frame.y;
    const state = readState(y, window.innerHeight, runways);

    setAttr(body, 'data-section', state.section);
    setAttr(body, 'data-light', String(state.light));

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
