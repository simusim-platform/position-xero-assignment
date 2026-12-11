/**
 * The stage's per-frame inputs and the contract scene layers implement. Kept apart from the
 * renderer so the UI controllers and scenes can share them without pulling in the stage itself.
 */
import type { Lerper } from './lerper';
import type { Animator } from './animator';
import type { Stage } from './stage';

/** Scroll-driven inputs, each 0–1, set by the page each frame. */
export interface ScrollState {
  worksTitle: number;
  worksProgress: number;
  worksOutro: number;
  missionIn: number;
  /** Calculator entry; passed through for later scenes, not read by the stage. */
  calcIn: number;
  vision: number;
  serviceIn: number;
  serviceProgress: number;
  cognexaIn: number;
  cognexa: number;
  /** Scroll position in viewport heights. */
  page: number;
  /** Smooth-scroll velocity (px per frame). */
  velocity: number;
}

/** Smoothed works-gallery motion, derived from `ScrollState.worksProgress` (spec m7 §10). */
export interface WorksMotion {
  /** Smoothed progress through the gallery runway (0–1). */
  progress: number;
  /** Panel index, magnet-pulled toward whole values: 1 = first project centred. */
  index: number;
  /** How fast `progress` is moving, in panels (drives the panels' sideways smear). */
  velocity: number;
  /** Wall art page: a slower-smoothed progress × (count + 1). */
  page: number;
}

/**
 * Smoothed vision, service and Cognexa motion (spec m10 §6.1, m11 §4), derived from the scroll
 * state in the original's lerp order.
 */
export interface DiveMotion {
  /** Vision tilt of the glass (rate 0.5). */
  visionRot: number;
  /** Dive progress: camera zoom, split, screen and cover (rate 1). */
  serviceRot: number;
  /** Service list entry: panel wave and fade (rate 0.6). */
  listIn: number;
  /** Panel scroll position: 0.5 before the runway, 1 = first panel centred, up to 4. */
  thumbScroll: number;
  /** `thumbScroll` magnet-pulled toward whole values and smoothed (rate 0.5), at most 4. */
  thumbIndex: number;
  /** The reel centring and flattening (rate 0.7). */
  cognexaIn: number;
  /** The reel's peel into a full-screen quad: half from the panel index, half from cognexaIn. */
  cognexaView: number;
  /** The reel fading to black, full from cognexa progress 0.25. */
  cognexaFade: number;
}

/**
 * Which draws the stage skips this frame (spec m11 §6). Each leaves the on-screen pixels as
 * they would be: A, the service scene covers the screen, so the main and light scenes are
 * hidden; B, the reel has peeled to full screen and faded to black, so the service target is
 * cleared to black instead of drawn; C, the stage has scrolled off-screen, so nothing is drawn.
 */
export interface RenderGates {
  serviceOpaque: boolean;
  blackOut: boolean;
  offScreen: boolean;
}

export interface FrameContext {
  dt: number;
  time: number;
  scroll: Readonly<ScrollState>;
  works: Readonly<WorksMotion>;
  lerper: Lerper;
  animator: Animator;
  stage: Stage;
}

/** A scene module plugged into the stage (hero, works, mission, …). */
export interface StageLayer {
  update?(frame: FrameContext): void;
  resize?(width: number, height: number, pixelWidth: number, pixelHeight: number): void;
  section?(name: string): void;
  dispose?(): void;
}
