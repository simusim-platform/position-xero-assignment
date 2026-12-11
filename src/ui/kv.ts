/**
 * First-screen HTML: the intro text fades out over the first 3.5 % of the works intro, and
 * the news panel and scroll hint hide as soon as the page leaves the first screen.
 * Spec m5 §9.6.
 */
import type { ScrollEngine } from '../scroll/engine';
import { readState } from '../scroll/chrome';
import type { Teardown } from '../util/teardown';

/** works-intro progress (top of runway at viewport bottom → bottom at viewport bottom). */
export function worksTitleProgress(
  runways: { progress(name: 'works-intro', y: number): number },
  y: number,
  vh: number,
): number {
  return runways.progress('works-intro', y + vh);
}

export function initKvLayers(engine: ScrollEngine, scope: Teardown): void {
  const intro = document.querySelector<HTMLElement>('.kv-intro');
  const news = document.querySelector<HTMLElement>('.news-hud');
  const hint = document.querySelector<HTMLElement>('.scroll-hint');
  let section = '';
  let introOpacity = -1;

  scope.subscribe(engine, (frame, runways) => {
    const vh = window.innerHeight;
    if (intro) {
      const opacity = Math.max(0, 1 - worksTitleProgress(runways, frame.y, vh) / 0.035);
      if (opacity !== introOpacity) {
        introOpacity = opacity;
        intro.style.opacity = String(opacity);
        intro.toggleAttribute('inert', opacity < 0.05);
      }
    }
    const next = readState(frame.y, vh, runways).section;
    if (next === section) return;
    section = next;
    const away = String(section !== 'kv');
    news?.setAttribute('data-hidden', away);
    news?.toggleAttribute('inert', section !== 'kv');
    hint?.setAttribute('data-hidden', away);
  });
}
