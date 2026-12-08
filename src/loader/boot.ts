/**
 * Boot sequence for the loader. The construction drawing plays once per browser session;
 * later visits (and reduced motion) show a plain dark screen until the page is ready.
 * `body[data-gl-ready]` turns true 300 ms after the loader has faded, which reveals the
 * header and rail.
 */
import { FADE_OUT, Loader } from './loader';

const SEEN_KEY = 'px-intro-seen';

export interface LoaderBoot {
  /** The loader, when this visit plays it. Its `snapshot()` feeds the WebGL stage (M4). */
  loader: Loader | null;
  /** Resolves once the loading screen has gone and the page is interactive. */
  done: Promise<void>;
}

export function bootLoader(pageReady: Promise<unknown>): LoaderBoot {
  const el = document.getElementById('loading');
  const canvas = document.getElementById('loading-canvas');
  const text = document.getElementById('loading-text');
  const body = document.body;
  const reveal = () =>
    window.setTimeout(() => body.setAttribute('data-gl-ready', 'true'), FADE_OUT);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen = document.documentElement.classList.contains('intro-seen');

  if (reduced || seen || !el || !(canvas instanceof HTMLCanvasElement) || !text) {
    const done = pageReady.then(() => {
      el?.setAttribute('data-done', 'true');
      body.setAttribute('data-gl-ready', 'true');
    });
    return { loader: null, done };
  }

  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Storage can be blocked; the intro then simply plays again next time.
  }

  let loader: Loader;
  try {
    loader = new Loader(el, canvas, text);
  } catch {
    const done = pageReady.then(() => {
      el.setAttribute('data-done', 'true');
      body.setAttribute('data-gl-ready', 'true');
    });
    return { loader: null, done };
  }

  // The page's own assets are small; progress jumps to half, then completes next frame.
  loader.setProgress(0.5);
  requestAnimationFrame(() => loader.setProgress(1));

  const done = Promise.all([loader.finished, pageReady])
    .then(() => loader.hide())
    .then(() => {
      reveal();
    });
  return { loader, done };
}
