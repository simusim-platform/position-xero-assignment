import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/header.css';
import './styles/side-menu.css';
import './styles/rail.css';
import './styles/runways.css';
import './styles/stage.css';
import './styles/loader.css';
import './styles/kv.css';
import './styles/works-intro.css';
import './styles/works.css';
import './styles/mission.css';
import './styles/calc.css';
import './styles/service.css';
import './styles/cognexa.css';
import './styles/ledger.css';
import './styles/outro.css';
import './styles/footer.css';
import { initSideMenu } from './ui/side-menu';
import { createScrollEngine, type ScrollEngine } from './scroll/engine';
import { initScrollChrome } from './scroll/chrome';
import { bootLoader, type LoaderBoot } from './loader/boot';
import type { Stage } from './gl/stage';
import { initCalcController } from './ui/calc';
import { applyCurrency } from './ui/currency';
import { applyYear } from './ui/footer';
import { Teardown } from './util/teardown';
import { debugHooksEnabled } from './util/debug';
import { webglAvailable } from './util/webgl';

/**
 * Without WebGL (or with reduced motion, or after a failed start) the page drops the 3D stage
 * for a static layout. The runways collapse with it, so they are measured again.
 */
function useFallback(boot: LoaderBoot, engine: ScrollEngine): void {
  document.body.classList.add('no-3d');
  boot.abort();
  engine.refresh();
}

/**
 * Entry point. Boot order follows the original: start the loader first, then the WebGL stage;
 * when both are ready, hand the loader's last frame to the stage and reveal the page. The stage
 * and its scenes load as a separate chunk, so the loader draws while three.js is parsed.
 */
function main(): void {
  const scope = new Teardown();
  const loader = bootLoader();
  scope.add(() => loader.dispose());
  scope.add(initSideMenu());
  const engine = createScrollEngine();
  scope.add(() => engine.destroy());
  scope.add(initScrollChrome(engine));
  applyCurrency();
  // The footer year, in every layout (spec m12 §7.4).
  applyYear();
  // The calculator's maths run in every layout (deliberate fix: the original only starts
  // them with the WebGL stage, so its static page never updates the outputs). Spec m9 §8.5.
  initCalcController();

  const debug = debugHooksEnabled();
  const hooks: PxHooks = {
    engine,
    loader,
    stage: null,
    ready: Promise.resolve(),
    teardown: () => scope.dispose(),
  };
  // Exposed for tests and fidelity probes (dev builds, `?debug` or `?capture` only).
  if (debug) window.__px = hooks;
  const booted = (stage: Stage | null) => {
    hooks.stage = stage;
    document.documentElement.dataset.booted = 'true';
  };

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = document.getElementById('gl-canvas');
  // No WebGL2: skip the 3D chunk altogether.
  if (reduced || !host || !webglAvailable()) {
    useFallback(loader, engine);
    booted(null);
    return;
  }

  // The 3D path runs in its own scope, so a start that fails part-way is undone completely
  // (stage loop, canvas, listeners, subscriptions) before the static layout takes over.
  const experience = scope.child();
  let settled = false;
  let safety = 0;
  let resolveReady: (value: unknown) => void = () => {};
  hooks.ready = new Promise((resolve) => (resolveReady = resolve));
  const settle = (stage: Stage | null): void => {
    if (settled || scope.isDisposed) return;
    settled = true;
    window.clearTimeout(safety);
    if (!stage) {
      experience.dispose();
      useFallback(loader, engine);
    }
    booted(stage);
    resolveReady(stage?.ready);
  };
  // If the chunk has not arrived and started within CHUNK_TIMEOUT, give up on it: the page must
  // not stay covered. This is longer than the loader's own safety time because it includes the
  // 3D download, which can take a while on a slow connection. A chunk that turns up later is
  // ignored.
  safety = window.setTimeout(() => {
    console.error('[main] 3D chunk did not start in time; showing the static layout');
    settle(null);
  }, CHUNK_TIMEOUT);
  scope.add(() => window.clearTimeout(safety));
  void import('./gl/experience')
    .then(({ startExperience }) =>
      settled || scope.isDisposed ? null : startExperience(host, engine, loader, experience),
    )
    .catch((error: unknown) => {
      console.error('[main] 3D stage failed to start', error);
      return null;
    })
    .then(settle);
}

/** How long the 3D chunk may take to download and start before the static layout is used. */
const CHUNK_TIMEOUT = 20_000;

main();

interface PxHooks {
  engine: ScrollEngine;
  loader: LoaderBoot;
  /** The stage once the 3D chunk has started it (null on the static layout). */
  stage: Stage | null;
  /**
   * Settles once the page has booted (on either path) and the stage, if any, has drawn its
   * first frame.
   */
  ready: Promise<unknown>;
  /** Undo every listener, subscription and ticker callback the page added. */
  teardown(): void;
}

declare global {
  interface Window {
    __px?: PxHooks;
  }
}
