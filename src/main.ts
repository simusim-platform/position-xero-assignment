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

/** Without WebGL (or with reduced motion) the page drops the 3D stage for a static layout. */
function useFallback(boot: LoaderBoot): void {
  document.body.classList.add('no-3d');
  boot.abort();
}

/**
 * Entry point. Boot order follows the original: start the loader first, then the WebGL stage;
 * when both are ready, hand the loader's last frame to the stage and reveal the page. The stage
 * and its scenes load as a separate chunk, so the loader draws while three.js is parsed.
 */
function main(): void {
  const scope = new Teardown();
  const loader = bootLoader();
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
  if (reduced || !host) {
    useFallback(loader);
    booted(null);
    return;
  }
  hooks.ready = import('./gl/experience')
    .then(({ startExperience }) => startExperience(host, engine, loader, scope))
    .catch((error: unknown) => {
      console.error('[main] 3D stage failed to start', error);
      return null;
    })
    .then((stage) => {
      if (!stage) useFallback(loader);
      booted(stage);
      return stage?.ready;
    });
}

main();

interface PxHooks {
  engine: ScrollEngine;
  loader: LoaderBoot;
  /** The stage once the 3D chunk has started it (null on the static layout). */
  stage: Stage | null;
  /** Settles once the page has booted and the stage, if any, has drawn its first frame. */
  ready: Promise<unknown>;
  /** Undo every listener, subscription and ticker callback the page added. */
  teardown(): void;
}

declare global {
  interface Window {
    __px?: PxHooks;
  }
}
