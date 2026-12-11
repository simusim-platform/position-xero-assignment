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
import { gsap } from 'gsap';
import { initSideMenu } from './ui/side-menu';
import { createScrollEngine, type ScrollEngine } from './scroll/engine';
import { initScrollChrome, readState } from './scroll/chrome';
import { bootLoader, type LoaderBoot } from './loader/boot';
import { Stage } from './gl/stage';
import { HeroLayer } from './gl/hero/hero';
import { initKvLayers, worksTitleProgress } from './ui/kv';
import { initWorksIntro } from './ui/works-intro';
import { initWorks, worksProgress } from './ui/works';
import { WorksMedia } from './gl/works/media';
import { WorksPanels } from './gl/works/panels';
import { MissionScene } from './gl/mission/mission';
import { ServiceScene } from './gl/service/service';
import {
  calcInProgress,
  initMission,
  initVision,
  missionInProgress,
  visionProgress,
  worksOutroProgress,
} from './ui/mission';
import { initService, serviceInProgress, serviceProgress } from './ui/service';
import { initCalc, initCalcController } from './ui/calc';
import { cognexaInProgress, cognexaProgress, initCognexa } from './ui/cognexa';
import { BinaryTrail, isLightSection } from './ui/binary-trail';
import { applyCurrency } from './ui/currency';
import { applyYear, initOutro } from './ui/outro';

/** Without WebGL (or with reduced motion) the page drops the 3D stage for a static layout. */
function useFallback(boot: LoaderBoot): void {
  document.body.classList.add('no-3d');
  boot.abort();
}

/**
 * Entry point. Boot order follows the original: start the loader first, then the WebGL stage;
 * when both are ready, hand the loader's last frame to the stage and reveal the page.
 */
function main(): void {
  const loader = bootLoader();
  initSideMenu();
  const engine = createScrollEngine();
  initScrollChrome(engine);
  applyCurrency();
  // The footer year, in every layout (spec m12 §7.4).
  applyYear();
  // The calculator's maths run in every layout (deliberate fix: the original only starts
  // them with the WebGL stage, so its static page never updates the outputs). Spec m9 §8.5.
  initCalcController();

  let stage: Stage | null = null;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = document.getElementById('gl-canvas');
  if (reduced || !host) {
    useFallback(loader);
  } else {
    stage = new Stage();
    if (!stage.init(host)) {
      stage = null;
      useFallback(loader);
    } else {
      const s = stage;
      const params = new URLSearchParams(window.location.search);
      // `?no-gate` draws every scene every frame, to compare pixels with the gates on.
      s.gating = !params.has('no-gate');
      // Layers go in before the warm-up frame (next microtask) so their shaders compile too.
      // `?no-scenes` leaves them out: tests that time the loader and scroll use it.
      if (!params.has('no-scenes')) {
        // The gallery art is built first: the wall and the panels both read it.
        const media = new WorksMedia();
        s.add(media);
        const hero = new HeroLayer(s, media);
        s.add(hero);
        s.add(new WorksPanels(s, media));
        s.add(new MissionScene(s, hero.glass));
        // After the hero, so the glass has moved before the cover is worked out from it.
        s.add(new ServiceScene(s, hero.glass, media));
      }
      connectStage(s, engine);
      // Scroll-faded copy runs only with the stage; the static layout leaves it in the flow.
      initKvLayers(engine);
      initWorksIntro(engine);
      initWorks(engine);
      initMission(engine);
      // After the mission layer, so each frame updates mission then calc, as the original.
      initCalc(engine);
      // Then vision and services, still in the original's per-frame order.
      initVision(engine);
      initService(engine, s);
      // Then Cognexa and, over everything 3D, the binary trail.
      initCognexa(engine, s);
      initTrail(s);
      // The outro's X slide, XERO construction and glow: 3D path only (spec m12 §8).
      initOutro(engine);
      void loader.finish(s.ready, {
        beforeHide: (l) => s.setLoaderTexture(l.snapshot()),
        afterHide: (playedIntro) => s.onLoadingComplete(playedIntro ? 3 : 1.2),
      });
    }
  }

  // Exposed for tests and fidelity probes.
  window.__px = { engine, loader, stage };
  document.documentElement.dataset.booted = 'true';
}

/** Feed scroll position, velocity and the current section to the stage. */
function connectStage(stage: Stage, engine: ScrollEngine): void {
  engine.subscribe((frame, runways) => {
    const vh = window.innerHeight;
    stage.setScrollState({
      page: frame.y / vh,
      velocity: frame.velocity,
      worksTitle: worksTitleProgress(runways, frame.y, vh),
      worksProgress: worksProgress(runways, frame.y, vh),
      worksOutro: worksOutroProgress(runways, frame.y, vh),
      missionIn: missionInProgress(runways, frame.y, vh),
      calcIn: calcInProgress(runways, frame.y, vh),
      vision: visionProgress(runways, frame.y, vh),
      serviceIn: serviceInProgress(runways, frame.y, vh),
      serviceProgress: serviceProgress(runways, frame.y, vh),
      cognexaIn: cognexaInProgress(runways, frame.y, vh),
      cognexa: cognexaProgress(runways, frame.y, vh),
    });
    stage.changeSection(readState(frame.y, vh, runways).section);
    // Gate C: past the ledger top the sticky stage is off-screen (spec m11 §6). Resume a
    // viewport early so a frame is already drawn when the stage scrolls back into view.
    stage.setOnScreen(frame.y < runways.ledgerStart + vh);
  });
  let timer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => stage.resize(), 100);
  });
}

/**
 * The binary trail (spec m11 §7), on the 3D path only. It draws on the page ticker, after the
 * Cognexa layer, so it shares the scroll copy's frame.
 */
function initTrail(stage: Stage): BinaryTrail {
  const trail = new BinaryTrail(document.querySelector<HTMLElement>('.content-wrap') ?? undefined);
  gsap.ticker.add((_time, deltaTime) => {
    const section = stage.currentSection;
    trail.update(section, isLightSection(section), deltaTime / 1000);
  });
  window.__trail = trail;
  return trail;
}

main();

declare global {
  interface Window {
    __px?: { engine: ScrollEngine; loader: LoaderBoot; stage: Stage | null };
    /** The binary trail, when the 3D stage is up (a probe for tests). */
    __trail?: BinaryTrail;
  }
}
