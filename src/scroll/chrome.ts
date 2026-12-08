/**
 * Scroll-driven chrome: body state attributes (section, light theme), header visibility and
 * compact state, and the section rail.
 */
import type { ScrollEngine } from './engine';
import type { RunwayRegistry } from './registry';
import { RAIL_ORDER, RUNWAY_ROLES, railRunways, type RailKey, type SectionName } from './sections';

/** Scroll distance in one direction before the header hides or reappears. */
const HEADER_HIDE_DELTA = 8;
/** Below this scrollY the header is always shown. */
const HEADER_TOP_ZONE = 60;

interface ChromeState {
  section: SectionName;
  light: boolean;
  railKey: RailKey | null;
  /** Fraction (0–1) of the active rail item's runways scrolled through. */
  railProgress: number;
}

export function readState(y: number, runways: RunwayRegistry): ChromeState {
  const runway = runways.at(y);
  if (!runway) return { section: 'footer', light: false, railKey: null, railProgress: 0 };
  const role = RUNWAY_ROLES[runway];
  let railProgress = 0;
  if (role.rail) {
    const span = railRunways(role.rail);
    const first = span[0];
    const last = span[span.length - 1];
    if (first && last) {
      const start = runways.span(first).start;
      const end = runways.span(last).end;
      railProgress = end > start ? Math.min(1, Math.max(0, (y - start) / (end - start))) : 0;
    }
  }
  return { section: role.section, light: role.light, railKey: role.rail, railProgress };
}

export function initScrollChrome(engine: ScrollEngine, root: Document = document): () => void {
  const body = root.body;
  const header = root.querySelector<HTMLElement>('.header');
  const rail = root.querySelector<HTMLElement>('.rail');
  const items = RAIL_ORDER.map((key) =>
    root.querySelector<HTMLElement>(`.rail__item[data-rail="${key}"]`),
  );

  let anchorY = window.scrollY;
  let anchorDir = 0;
  let headerHidden = false;

  const setAttr = (el: HTMLElement | null, name: string, value: string) => {
    if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
  };

  return engine.subscribe((frame, runways) => {
    const y = frame.y;
    const state = readState(y, runways);

    setAttr(body, 'data-section', state.section);
    setAttr(body, 'data-light', String(state.light));

    // Header: hide while scrolling down, show on the way back up; always hidden over Cognexa.
    if (frame.direction !== 0 && frame.direction !== anchorDir) {
      anchorDir = frame.direction;
      anchorY = y;
    }
    if (y < HEADER_TOP_ZONE) headerHidden = false;
    else if (Math.abs(y - anchorY) > HEADER_HIDE_DELTA) headerHidden = anchorDir > 0;
    const forceHidden = state.section === 'cognexa';
    const menuOpen = root.documentElement.classList.contains('menu-open');
    setAttr(body, 'data-header-hidden', String((headerHidden || forceHidden) && !menuOpen));
    header?.classList.toggle('is-compact', state.section === 'footer');

    // Rail: visible over the 3D scenes it describes.
    const railVisible = state.railKey !== null;
    rail?.classList.toggle('is-visible', railVisible);
    const activeIndex = state.railKey ? RAIL_ORDER.indexOf(state.railKey) : RAIL_ORDER.length;
    items.forEach((item, i) => {
      if (!item) return;
      setAttr(item, 'data-active', String(i === activeIndex));
      item.querySelectorAll<HTMLElement>('.rail__sub').forEach((sub, j) => {
        const reached = i < activeIndex || (i === activeIndex && state.railProgress >= j / 2);
        setAttr(sub, 'data-active', String(reached));
      });
    });
  });
}
