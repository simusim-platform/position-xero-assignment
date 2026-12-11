/**
 * Boot sequence for the loader. The construction drawing plays once per browser session;
 * later visits show a plain dark screen until the page is ready, and without WebGL (or with
 * reduced motion) the screen lifts at once.
 * `body[data-gl-ready]` turns true 300 ms after the 300 ms fade has finished (as on the
 * original), which reveals the header and rail. If the page never reports ready, the loader
 * still gets out of the way after SAFETY_TIMEOUT.
 */
import { FADE_OUT, Loader } from './loader';

const SEEN_KEY = 'px-intro-seen';
/** Never keep the page covered longer than this, whatever fails (ms). */
export const SAFETY_TIMEOUT = 6000;

/** Resolves when `p` settles or after `ms`, whichever comes first; never rejects. */
const settleWithin = (p: Promise<unknown>, ms: number): Promise<void> =>
  new Promise((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    p.then(
      () => resolve(),
      () => resolve(),
    ).finally(() => window.clearTimeout(timer));
  });

export interface FinishHooks {
  /** Called once the drawing and the page are ready, just before the fade (the hand-off). */
  beforeHide?: (loader: Loader) => void;
  /** Called after the fade ends (intro) or when the quick dark screen lifts (repeat visit). */
  afterHide?: (playedIntro: boolean) => void;
}

export interface LoaderBoot {
  /** The loader, when this visit plays it. Its `snapshot()` feeds the WebGL stage. */
  loader: Loader | null;
  /**
   * Hide the loading screen once `ready` settles (and the drawing, if any, is finished).
   * Resolves once the loading screen has gone. Call once.
   */
  finish(ready: Promise<unknown>, hooks?: FinishHooks): Promise<void>;
  /** Remove the loading screen at once (no WebGL: the page shows its fallback). */
  abort(): void;
  /**
   * Teardown: stop drawing, cancel the pending reveal and drop the hooks of a pending
   * `finish`. The loading screen is left as it is.
   */
  dispose(): void;
}

/** Start the loader as early as possible; tell it when the page is ready with `finish`. */
export function bootLoader(): LoaderBoot {
  const el = document.getElementById('loading');
  const canvas = document.getElementById('loading-canvas');
  const text = document.getElementById('loading-text');
  const body = document.body;
  let disposed = false;
  let revealTimer = 0;
  const reveal = () => {
    revealTimer = window.setTimeout(() => body.setAttribute('data-gl-ready', 'true'), FADE_OUT);
  };
  const liftNow = () => {
    el?.setAttribute('data-done', 'true');
    body.setAttribute('data-gl-ready', 'true');
  };

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen = document.documentElement.classList.contains('intro-seen');

  const quick = (loader: Loader | null = null): LoaderBoot => ({
    loader,
    finish: (ready, hooks) =>
      settleWithin(ready, SAFETY_TIMEOUT).then(() => {
        if (disposed) return;
        liftNow();
        hooks?.afterHide?.(false);
      }),
    abort: liftNow,
    dispose: () => {
      disposed = true;
      loader?.stop();
    },
  });

  if (reduced || seen || !el || !(canvas instanceof HTMLCanvasElement) || !text) return quick();

  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Storage can be blocked; the intro then simply plays again next time.
  }

  let loader: Loader;
  try {
    loader = new Loader(el, canvas, text);
  } catch {
    return quick();
  }

  // The page's own assets are small; progress jumps to half, then completes next frame.
  loader.setProgress(0.5);
  requestAnimationFrame(() => loader.setProgress(1));

  return {
    loader,
    finish: (ready, hooks) =>
      settleWithin(
        Promise.all([loader.finished, settleWithin(ready, SAFETY_TIMEOUT)]),
        SAFETY_TIMEOUT,
      ).then(() => {
        if (disposed) return;
        hooks?.beforeHide?.(loader);
        return loader.hide().then(() => {
          if (disposed) return;
          hooks?.afterHide?.(true);
          reveal();
        });
      }),
    abort: () => {
      void loader.hide();
      liftNow();
    },
    dispose: () => {
      disposed = true;
      window.clearTimeout(revealTimer);
      loader.stop();
    },
  };
}
