/**
 * The 3D path: the WebGL stage, its scene layers and the scroll-driven copy that only runs over
 * the stage. main.ts loads this module on demand, so three.js and the scenes arrive in their own
 * chunk and the loader starts drawing before they are parsed.
 */
import type { LoaderBoot } from '../loader/boot';
import type { ScrollEngine } from '../scroll/engine';
import { readState } from '../scroll/chrome';
import type { Teardown } from '../util/teardown';
import { debugHooksEnabled } from '../util/debug';
import { Stage } from './stage';
import { HeroLayer } from './hero/hero';
import { WorksMedia } from './works/media';
import { WorksPanels } from './works/panels';
import { MissionScene } from './mission/mission';
import { ServiceScene } from './service/service';
import { initKvLayers, worksTitleProgress } from '../ui/kv';
import { initWorksIntro } from '../ui/works-intro';
import { initWorks, worksProgress } from '../ui/works';
import {
  calcInProgress,
  initMission,
  initVision,
  missionInProgress,
  visionProgress,
  worksOutroProgress,
} from '../ui/mission';
import { initCalc } from '../ui/calc';
import { initService, serviceInProgress, serviceProgress } from '../ui/service';
import { cognexaInProgress, cognexaProgress, initCognexa } from '../ui/cognexa';
import { BinaryTrail, isLightSection } from '../ui/binary-trail';
import { initOutro } from '../ui/outro';

/**
 * Create the stage in `host` and start every 3D-only controller, registering each in `scope`.
 * Returns null (having touched nothing) when WebGL is unavailable, so the caller can fall back
 * to the static layout. If it throws, the caller disposes `scope` to undo a partial start.
 */
export function startExperience(
  host: HTMLElement,
  engine: ScrollEngine,
  loader: LoaderBoot,
  scope: Teardown,
): Stage | null {
  const stage = new Stage();
  if (!stage.init(host)) return null;
  scope.add(() => stage.destroy());

  // Test flags work only alongside the debug hooks (`?debug`), never for production visitors.
  const debug = debugHooksEnabled();
  const params = new URLSearchParams(window.location.search);
  const flag = (name: string) => debug && params.has(name);
  // `?debug&no-gate` draws every scene every frame, to compare pixels with the gates on.
  stage.gating = !flag('no-gate');
  // Layers go in before the warm-up frame (next microtask) so their shaders compile too.
  // `?debug&no-scenes` leaves them out: tests that time the loader and scroll use it.
  if (!flag('no-scenes')) {
    // The gallery art is built first: the wall and the panels both read it.
    const media = new WorksMedia();
    stage.add(media);
    const hero = new HeroLayer(stage, media);
    stage.add(hero);
    stage.add(new WorksPanels(stage, media));
    stage.add(new MissionScene(stage, hero.glass));
    // After the hero, so the glass has moved before the cover is worked out from it.
    stage.add(new ServiceScene(stage, hero.glass, media));
  }
  connectStage(stage, engine, scope);
  // Scroll-faded copy runs only with the stage; the static layout leaves it in the flow.
  initKvLayers(engine, scope);
  initWorksIntro(engine, scope);
  initWorks(engine, scope);
  initMission(engine, scope);
  // After the mission layer, so each frame updates mission then calc, as the original.
  initCalc(engine, scope);
  // Then vision and services, still in the original's per-frame order.
  initVision(engine, scope);
  initService(engine, stage, scope);
  // Then Cognexa and, over everything 3D, the binary trail.
  initCognexa(engine, stage, scope);
  initTrail(stage, scope);
  // The outro's X slide, XERO construction and glow: 3D path only (spec m12 §8).
  initOutro(engine, scope);
  // `?debug&fail-start` makes a controller throw once everything above is running, to test
  // that a failed start is undone before the static layout takes over.
  if (flag('fail-start')) throw new Error('fail-start: forced failure (test flag)');
  void loader.finish(stage.ready, {
    beforeHide: (l) => {
      if (!scope.isDisposed) stage.setLoaderTexture(l.snapshot());
    },
    afterHide: (playedIntro) => {
      if (!scope.isDisposed) stage.onLoadingComplete(playedIntro ? 3 : 1.2);
    },
  });
  return stage;
}

/** Feed scroll position, velocity and the current section to the stage. */
function connectStage(stage: Stage, engine: ScrollEngine, scope: Teardown): void {
  scope.subscribe(engine, (frame, runways) => {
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
  scope.listen(
    window,
    'resize',
    scope.debounce(() => stage.resize(), 100),
  );
}

/**
 * The binary trail (spec m11 §7), on the 3D path only. It draws on the page ticker, after the
 * Cognexa layer, so it shares the scroll copy's frame.
 */
function initTrail(stage: Stage, scope: Teardown): BinaryTrail {
  const trail = new BinaryTrail(document.querySelector<HTMLElement>('.content-wrap') ?? undefined);
  scope.add(() => trail.destroy());
  scope.tick((_time, deltaTime) => {
    const section = stage.currentSection;
    trail.update(section, isLightSection(section), deltaTime / 1000);
  });
  if (debugHooksEnabled()) window.__trail = trail;
  return trail;
}

declare global {
  interface Window {
    /** The binary trail, when the 3D stage is up (a probe for tests). */
    __trail?: BinaryTrail;
  }
}
