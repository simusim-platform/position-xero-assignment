/**
 * Works gallery HTML: one article per project over the panels. The layer is shown in the
 * works and works-outro sections; the article on show follows the viewport's centre line
 * through the seven runway items, switching only when the line enters an item. Title
 * letters rise in on entry and lift out on exit. Spec m7 §2.4, §7, §8.
 */
import { gsap } from 'gsap';
import type { ScrollEngine } from '../scroll/engine';
import type { Teardown } from '../util/teardown';
import type { RunwayRegistry } from '../scroll/registry';
import { readState } from '../scroll/chrome';
import { WORKS_COUNT } from '../content/works';

/**
 * Split a link's text into per-letter boxes, grouped in no-wrap word spans, so letters can
 * move on their own while words still wrap whole. The link keeps its text as its label.
 */
export function splitChars(link: HTMLElement): HTMLElement[] {
  const text = (link.textContent ?? '').trim();
  const chars: HTMLElement[] = [];
  link.setAttribute('aria-label', text);
  link.textContent = '';
  text.split(/\s+/).forEach((word, i) => {
    if (i > 0) link.append(' ');
    const wrap = document.createElement('span');
    wrap.style.whiteSpace = 'nowrap';
    for (const letter of word) {
      const char = document.createElement('span');
      char.setAttribute('aria-hidden', 'true');
      char.style.position = 'relative';
      char.style.display = 'inline-block';
      char.textContent = letter;
      wrap.append(char);
      chars.push(char);
    }
    link.append(wrap);
  });
  return chars;
}

/**
 * Raw gallery progress `P` (spec m7 §2.2): 0 when the runway's top meets the viewport
 * bottom, 1 when its bottom leaves the top.
 */
export function worksProgress(runways: RunwayRegistry, y: number, vh: number): number {
  const { start, end } = runways.span('works');
  return Math.min(1, Math.max(0, (y - (start - vh)) / (end - start + vh)));
}

/**
 * The runway item that holds the viewport's centre line, or -1 above and below the
 * gallery. Items split the runway into equal parts (one per project).
 */
export function itemAtCentre(runways: RunwayRegistry, y: number, vh: number): number {
  const { start, end } = runways.span('works');
  const size = (end - start) / WORKS_COUNT;
  if (size <= 0) return -1;
  const d = Math.floor((y + vh / 2 - start) / size);
  return d >= 0 && d < WORKS_COUNT ? d : -1;
}

interface WorkItem {
  el: HTMLElement;
  link: HTMLElement | null;
  chars: HTMLElement[];
  rest: HTMLElement[];
}

export class WorksLayer {
  current = -1;
  visible = false;
  private items: WorkItem[];
  private more: HTMLElement | null;

  constructor(private layer: HTMLElement) {
    this.items = Array.from(layer.querySelectorAll<HTMLElement>('.works-item')).map((el) => {
      const link = el.querySelector<HTMLElement>('.works-item__title a');
      const rest = Array.from(
        el.querySelectorAll<HTMLElement>('.works-item__desc, .works-item__cats, .works-item__info'),
      );
      el.style.opacity = '0';
      return { el, link, chars: link ? splitChars(link) : [], rest };
    });
    this.more = layer.querySelector<HTMLElement>('.works-more a');
    this.syncLinks();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.layer.dataset.visible = String(visible);
    this.syncLinks();
  }

  /** Bring project `index` in and send every other one out (a cross-fade in place). */
  show(index: number): void {
    if (index === this.current) return;
    this.current = index;
    this.syncLinks();
    this.items.forEach((item, i) => {
      if (i !== index) this.hideItem(item);
    });
    const item = this.items[index];
    if (!item) return;
    gsap.to(item.el, { opacity: 1, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
    gsap.fromTo(
      item.chars,
      { y: 10, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.7, ease: 'power4.out', stagger: 0.01 },
    );
    gsap.fromTo(item.rest, { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 0.3 });
  }

  private hideItem(item: WorkItem): void {
    gsap.to(item.chars, { y: -10, opacity: 0, duration: 0.4, ease: 'power2.in', stagger: 0.001 });
    gsap.to(item.el, { opacity: 0, duration: 0.5, ease: 'power2.inOut', overwrite: 'auto' });
  }

  /**
   * Only the current title link (and "SELECTED WORK" while the layer shows) can be reached.
   * Hidden content is also made inert so assistive tech reads one project at a time.
   */
  private syncLinks(): void {
    this.layer.toggleAttribute('inert', !this.visible);
    this.items.forEach((item, i) => {
      const isCurrent = this.visible && i === this.current;
      item.el.dataset.current = String(isCurrent);
      item.el.toggleAttribute('inert', !isCurrent);
      if (isCurrent) item.link?.removeAttribute('tabindex');
      else item.link?.setAttribute('tabindex', '-1');
    });
    if (this.visible) this.more?.removeAttribute('tabindex');
    else this.more?.setAttribute('tabindex', '-1');
  }
}

/** Sections in which the gallery text shows (it stays up through the works outro). */
const VISIBLE_IN = new Set(['works', 'works_outro']);

export function initWorks(engine: ScrollEngine, scope: Teardown): WorksLayer | null {
  const el = document.querySelector<HTMLElement>('.works-layer');
  if (!el) return null;
  const layer = new WorksLayer(el);
  let section = '';
  let inside = -1;
  scope.subscribe(engine, (frame, runways) => {
    const vh = window.innerHeight;
    const next = readState(frame.y, vh, runways).section;
    if (next !== section) {
      section = next;
      layer.setVisible(VISIBLE_IN.has(section));
    }
    // Act on entering an item only: leaving keeps the last project on show.
    const item = itemAtCentre(runways, frame.y, vh);
    if (item !== inside) {
      inside = item;
      if (item >= 0) layer.show(item);
    }
  });
  return layer;
}
