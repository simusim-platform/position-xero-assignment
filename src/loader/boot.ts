/**
 * Boot sequence for the loader. The construction drawing plays once per browser session;
 * later visits (and reduced motion) show a plain dark screen until the page is ready.
 * `body[data-gl-ready]` turns true 300 ms after the 300 ms fade has finished (as on the
 * original), which reveals the header and rail. If the page never reports ready, the loader
 * still gets out of the way after SAFETY_TIMEOUT.
 */
import { FADE_OUT, Loader } from './loader';

const SEEN_KEY = 'px-intro-seen';
/** Never keep the page covered longer than this, whatever fails (ms). */
const SAFETY_TIMEOUT = 6000;

/** Resolves when `p` settles or after `ms`, whichever comes first; never rejects. */
const settleWithin = (p: Promise<unknown>, ms: number): Promise<void> =>
  new Promise((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    p.then(
      () => resolve(),
      () => resolve(),
    ).finally(() => window.clearTimeout(timer));
  });

export interface LoaderBoot {
  /** The loader, when this visit plays it. Its `snapshot()` feeds the WebGL stage (M4). */
  loader: Loader | null;
  /** Resolves once the loading screen has gone and the page is interactive. */
  done: Promise<void>;
}

export function bootLoader(ready: Promise<unknown>): LoaderBoot {
  const pageReady = settleWithin(ready, SAFETY_TIMEOUT);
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

  const done = settleWithin(Promise.all([loader.finished, pageReady]), SAFETY_TIMEOUT)
    .then(() => loader.hide())
    .then(() => {
      reveal();
    });
  return { loader, done };
}
