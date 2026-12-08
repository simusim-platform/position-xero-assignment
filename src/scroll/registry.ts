/**
 * Runway registry: where each scroll runway sits in the document, measured from the DOM
 * after layout. Fixed scenes ask the registry for their runway's progress instead of
 * measuring the DOM themselves.
 */

export const RUNWAY_NAMES = [
  'kv',
  'works-intro',
  'works',
  'works-outro',
  'mission-in',
  'mission',
  'calc',
  'vision',
  'vision-out',
  'service-in',
  'service',
  'cognexa',
] as const;

export type RunwayName = (typeof RUNWAY_NAMES)[number];

export interface RunwaySpan {
  /** Document scrollY at which the runway's top meets the top of the viewport. */
  start: number;
  /** Document scrollY at which the runway's bottom meets the top of the viewport. */
  end: number;
}

export class RunwayRegistry {
  private spans = new Map<RunwayName, RunwaySpan>();
  private ledgerTop = 0;
  /** Increments on every measure, so callers can cache values derived from positions. */
  version = 0;

  constructor(private root: ParentNode = document) {
    this.measure();
  }

  /** Re-read runway positions. Call after any layout change (resize, fonts, content). */
  measure(): void {
    const scrollY = window.scrollY;
    for (const name of RUNWAY_NAMES) {
      const el = this.root.querySelector<HTMLElement>(`[data-runway="${name}"]`);
      if (!el) continue;
      const top = el.getBoundingClientRect().top + scrollY;
      this.spans.set(name, { start: top, end: top + el.offsetHeight });
    }
    const ledger = this.root.querySelector<HTMLElement>('.ledger');
    this.ledgerTop = ledger ? ledger.getBoundingClientRect().top + scrollY : Infinity;
    this.version++;
  }

  span(name: RunwayName): RunwaySpan {
    return this.spans.get(name) ?? { start: 0, end: 0 };
  }

  /** 0 → 1 progress of `scrollY` through a runway, clamped. */
  progress(name: RunwayName, scrollY: number): number {
    const { start, end } = this.span(name);
    if (end <= start) return scrollY >= end ? 1 : 0;
    return Math.min(1, Math.max(0, (scrollY - start) / (end - start)));
  }

  /** The runway that contains `scrollY`, or null once the ledger is reached. */
  at(scrollY: number): RunwayName | null {
    if (scrollY >= this.ledgerTop) return null;
    let current: RunwayName = RUNWAY_NAMES[0];
    for (const name of RUNWAY_NAMES) {
      if (this.span(name).start <= scrollY) current = name;
    }
    return current;
  }

  get ledgerStart(): number {
    return this.ledgerTop;
  }
}
