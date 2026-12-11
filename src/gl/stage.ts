/**
 * The WebGL stage: one renderer on a sticky canvas behind the scroll runways, a camera rig
 * that follows the pointer, and the post-processing chain
 *   main / mission / service scenes → mix → bloom (threshold + 2 blurs at ¼ size) → final.
 * Scenes (M5 onward) plug in as layers. Values: docs/spec/m4-webgl.md.
 */
import type { Object3D } from 'three';
import {
  CanvasTexture,
  Clock,
  Color,
  Matrix4,
  OrthographicCamera,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  Texture,
  Vector2,
  WebGLRenderer,
  type Camera,
  type WebGLRenderTarget,
} from 'three';
import { Animator, easeOutCubic } from './animator';
import { Lerper } from './lerper';
import { NoiseField } from './noise';
import { FullscreenPass, createTarget, setHalfFloatSupport } from './pass';
import {
  BLUR_FRAGMENT,
  COPY_FRAGMENT,
  FINAL_FRAGMENT,
  MIX_FRAGMENT,
  THRESHOLD_FRAGMENT,
} from './shaders/composite';
import { CursorWake } from './wake';
import { WORKS_COUNT } from '../content/works';
import { magnet } from './works/panels';

/** The dive camera's zoom into the X for dive progress `g` (×8 at the end). */
export function diveZoom(g: number): number {
  return 1 + Math.pow(g, 1.2) * 7;
}

/** Device pixel ratio cap for the canvas and full-size buffers. */
export const MAX_PIXEL_RATIO = 1.5;
/** Longest frame step fed to animations (s), so a stall doesn't jump them. */
const MAX_STEP = 1 / 30;
/** The first frame starts after shaders compile, or after this long at most (ms). */
const COMPILE_TIMEOUT = 2500;
/** The copy of the scene that glass refracts is this size whatever the screen (soft on purpose). */
const BACK_SIZE = 512;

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

export class Stage {
  renderer!: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(45, 1, 0.1, 1000);
  /** Light-theme scene (mission, calculator, vision), revealed by the diagonal wipe. */
  readonly missionScene = new Scene();
  /** Flat camera for the light scenes; the main camera can blend toward it. */
  readonly orthoCamera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 100);
  /**
   * Draws the light scene: a per-frame copy of the ortho camera that zooms in for the
   * service dive (spec m8 §3; identical to the ortho camera until service-in).
   */
  readonly diveCamera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 100);
  /** Thumbnails drawn over everything (works gallery). */
  readonly thumbsScene = new Scene();
  /** Service scene and camera, when a layer provides them. */
  serviceView: { scene: Scene; camera: Camera } | null = null;

  readonly lerper = new Lerper();
  readonly animator = new Animator();
  wake!: CursorWake;
  /** Animated noise field shared by the scenes. */
  noise!: NoiseField;
  /**
   * An object drawn in a second pass over the main scene, after the scene without it has
   * been copied to `backTexture` (the glass X refracts that copy).
   */
  refractive: Object3D | null = null;
  readonly scroll: ScrollState = {
    worksTitle: 0,
    worksProgress: 0,
    worksOutro: 0,
    missionIn: 0,
    calcIn: 0,
    vision: 0,
    serviceIn: 0,
    serviceProgress: 0,
    cognexaIn: 0,
    cognexa: 0,
    page: 0,
    velocity: 0,
  };
  /** Resolves when the first frame has been drawn (shaders compiled). */
  ready: Promise<void> = Promise.resolve();

  /**
   * Scroll-derived blends, recomputed each frame before the camera rig (spec m8 §3–§5):
   * how strongly the camera follows the pointer (off after the works outro), the
   * perspective → orthographic projection blend, and the light-scene wipe target.
   */
  pointerFollow = 1;
  orthoBlend = 0;
  missionVisible = 0;
  /** Smoothed scroll position in viewport heights, shared by both grids. */
  missionScroll = 0;
  /** Service cross-fade (0–1), set by a layer (the dive's cover, spec m10 §6.5). */
  serviceVisible = 0;
  readonly dive: DiveMotion = {
    visionRot: 0,
    serviceRot: 0,
    listIn: 0,
    thumbScroll: 0.5,
    thumbIndex: 0.8,
    cognexaIn: 0,
    cognexaView: 0,
    cognexaFade: 0,
  };
  /** Whether the service scene was drawn on the last frame (its art animates only then). */
  serviceDrawn = false;
  /** Frames drawn into the main, light and service targets, and frames run (test probes). */
  readonly renderCounts = { main: 0, mission: 0, service: 0, frames: 0 };
  /** The render gates in force on the last frame (a probe for tests). */
  readonly gates: RenderGates = { serviceOpaque: false, blackOut: false, offScreen: false };
  /** Whether the gates apply; `?no-gate` turns them off to compare pixels. */
  gating = true;
  /** Whether the thumbs scene is drawn this frame (set by the works panels). */
  thumbsActive = false;
  readonly works: WorksMotion = { progress: 0, index: 0, velocity: 0, page: 0 };

  private container!: HTMLElement;
  private layers: StageLayer[] = [];
  private clock = new Clock(false);
  private raf = 0;
  private running = false;
  private started = false;
  private destroyed = false;
  private section = 'kv';
  private baseFov = 45;
  private pointerNdc = new Vector2();
  private cameraOffset = new Vector2();
  private cameraTarget = new Vector2();
  private blendedProjection = new Matrix4();
  private wipe = 0;
  private wipeBlur = 0;
  /** True during the warm-up frame: draw every scene so all shaders compile. */
  private warming = false;
  private thumbsCleared = false;
  private onPointer = (e: PointerEvent) => this.setPointer(e.clientX, e.clientY);
  /** Whether any of the sticky stage is on screen (gate C), set from the scroll position. */
  private onScreen = true;
  private onVisibility = () => this.setRunning(this.shouldRun());
  /** Stop drawing while the GPU context is gone (drawing then throws), resume on restore. */
  private contextLost = false;
  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.setRunning(false);
  };
  private onContextRestored = () => {
    this.contextLost = false;
    this.setRunning(this.shouldRun());
  };

  private targets!: Targets;
  private passes!: ReturnType<typeof createPasses>;

  /** Create the renderer inside `container`. Returns false when WebGL is unavailable. */
  init(container: HTMLElement): boolean {
    this.container = container;
    try {
      this.renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    } catch {
      return false;
    }
    const renderer = this.renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);
    const gl = renderer.extensions;
    setHalfFloatSupport(gl.has('EXT_color_buffer_float') || gl.has('EXT_color_buffer_half_float'));

    this.animator.register('loaded', 0);
    this.animator.register('kvZoom', 1);
    this.wake = new CursorWake(renderer);
    this.noise = new NoiseField(renderer);

    this.scene.background = new Color('#000');
    this.camera.position.set(0, 0, 10);
    this.missionScene.background = new Color('#EAF2F5');
    this.orthoCamera.position.set(0, 0, 8);

    const t = {
      main: createTarget({ depthBuffer: true }),
      mission: createTarget({ depthBuffer: true }),
      service: createTarget({ depthBuffer: true }),
      thumbs: createTarget({ depthBuffer: true }),
      mixed: createTarget(),
      bloomA: createTarget(),
      bloomB: createTarget(),
      back: createTarget(),
    };
    t.back.setSize(BACK_SIZE, BACK_SIZE);
    this.targets = t;
    this.passes = createPasses(t, this.wake.texture);

    window.addEventListener('pointermove', this.onPointer, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibility);
    renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    this.resize();

    this.ready = this.precompile()
      .then(() => {
        if (this.destroyed) return;
        this.clock.start();
        this.started = true;
        this.setRunning(this.shouldRun());
      })
      .catch((error: unknown) => console.error('[stage] first frame failed', error));
    return true;
  }

  add(layer: StageLayer): void {
    this.layers.push(layer);
    layer.resize?.(
      this.container.clientWidth,
      this.container.clientHeight,
      this.pixelSize().width,
      this.pixelSize().height,
    );
  }

  /** Reveal the scene from the loader's last frame over `seconds`. */
  onLoadingComplete(seconds = 3): void {
    void this.animator.animate('loaded', 1, seconds, easeOutCubic);
  }

  /** Use the loader's finished drawing as the frame the scene grows out of. */
  setLoaderTexture(canvas: HTMLCanvasElement): void {
    // Tagged sRGB and written out unconverted, exactly as the original does; the hand-off
    // frame then matches the 2D loader pixel for pixel (checked in review).
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.flipY = true;
    const uniform = this.passes.final.uniforms.uLoaderTex;
    uniform.value.dispose();
    uniform.value = texture;
  }

  setScrollState(state: Partial<ScrollState>): void {
    Object.assign(this.scroll, state);
  }

  /**
   * Gate C: once the sticky stage has scrolled off the top of the viewport the loop stops, as
   * for a hidden tab, and starts again when it comes back.
   */
  setOnScreen(onScreen: boolean): void {
    const value = onScreen || !this.gating;
    if (value === this.onScreen) return;
    this.onScreen = value;
    this.gates.offScreen = !value;
    this.setRunning(this.shouldRun());
  }

  changeSection(name: string): void {
    if (name === this.section) return;
    this.section = name;
    for (const layer of this.layers) layer.section?.(name);
    void this.animator.animate('kvZoom', name === 'kv' ? 1 : 0, 1);
  }

  /** The service scene as last drawn (the dive's screen shows it through the cut). */
  get serviceTexture(): Texture {
    return this.targets.service.texture;
  }

  /** The scene behind the refractive object, at BACK_SIZE². */
  get backTexture(): Texture {
    return this.targets.back.texture;
  }

  /** Field of view before the first-screen zoom narrows it (depends on the aspect ratio). */
  get baseFieldOfView(): number {
    return this.baseFov;
  }

  get currentSection(): string {
    return this.section;
  }

  setPointer(clientX: number, clientY: number): void {
    this.pointerNdc.set(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1,
    );
    this.wake.setPointer(clientX / window.innerWidth, 1 - clientY / window.innerHeight);
  }

  get pointer(): Readonly<Vector2> {
    return this.pointerNdc;
  }

  pixelSize(): { width: number; height: number } {
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    return {
      width: Math.round(this.container.clientWidth * ratio),
      height: Math.round(this.container.clientHeight * ratio),
    };
  }

  resize(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const aspect = width / height;
    this.renderer.setSize(width, height);

    // Narrow screens get a wider field of view so the scene still fits.
    this.baseFov = 35 + 18 / aspect;
    this.camera.aspect = aspect;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    const half = 4;
    this.orthoCamera.left = -half * aspect;
    this.orthoCamera.right = half * aspect;
    this.orthoCamera.top = half;
    this.orthoCamera.bottom = -half;
    this.orthoCamera.updateProjectionMatrix();

    const { width: pw, height: ph } = this.pixelSize();
    const t = this.targets;
    for (const target of [t.main, t.mission, t.service, t.thumbs, t.mixed]) target.setSize(pw, ph);
    // A resized target loses its contents; under gate B it must be cleared again.
    this.gates.blackOut = false;
    const qw = Math.max(1, Math.floor(pw / 4));
    const qh = Math.max(1, Math.floor(ph / 4));
    t.bloomA.setSize(qw, qh);
    t.bloomB.setSize(qw, qh);
    this.passes.mix.uniforms.uResolution.value.set(pw, ph);
    this.passes.final.uniforms.uScreenAspectRatio.value = aspect;
    this.wake.setAspect(aspect);
    this.noise.setAspect(aspect);
    for (const layer of this.layers) layer.resize?.(width, height, pw, ph);
  }

  destroy(): void {
    this.destroyed = true;
    this.setRunning(false);
    window.removeEventListener('pointermove', this.onPointer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    for (const layer of this.layers) layer.dispose?.();
    for (const target of Object.values(this.targets)) target.dispose();
    for (const pass of Object.values(this.passes)) pass.dispose();
    this.passes.final.uniforms.uLoaderTex.value.dispose();
    this.wake.dispose();
    this.noise.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private shouldRun(): boolean {
    return !document.hidden && !this.contextLost && this.onScreen;
  }

  private setRunning(run: boolean): void {
    // Until the first frame is compiled the loop must not be marked running, or the
    // start call after precompile would see no change and never request a frame.
    if (run && !this.started) return;
    if (run === this.running) return;
    this.running = run;
    if (run) {
      this.clock.getDelta(); // drop the time spent hidden
      this.raf = requestAnimationFrame(this.loop);
    } else if (!run) {
      cancelAnimationFrame(this.raf);
    }
  }

  private loop = (): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    // The lost event arrives a task after the loss itself; never draw in that gap.
    if (this.renderer.getContext().isContextLost()) return;
    this.frame();
  };

  /**
   * Compile every shader up front by running one frame with render() swapped for compile.
   * Resolves when done or after COMPILE_TIMEOUT. Call again after adding layers; note the
   * warm-up frame advances the clock, animator and wake by one step.
   */
  precompile(): Promise<unknown> {
    return Promise.race([
      Promise.resolve().then(() => this.compileOnce()),
      new Promise((resolve) => window.setTimeout(resolve, COMPILE_TIMEOUT)),
    ]);
  }

  private compileOnce(): Promise<unknown> {
    const renderer = this.renderer;
    const render = renderer.render.bind(renderer);
    const pending: Promise<unknown>[] = [];
    renderer.render = (scene, camera) => {
      pending.push(renderer.compileAsync(scene, camera));
    };
    this.warming = true;
    try {
      this.frame();
    } finally {
      renderer.render = render;
      this.warming = false;
    }
    return Promise.all(pending);
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), MAX_STEP);
    const time = this.clock.elapsedTime;
    this.animator.update(dt);
    this.lerper.update(dt);
    this.updateWorksMotion();
    this.updateSceneBlend();
    this.noise.render(time);
    this.wake.update();
    this.passes.mix.uniforms.uPointerTex.value = this.wake.texture;

    // Camera rig: drift toward the pointer; on the first screen sit slightly closer and tighter.
    const zoom = this.animator.get('kvZoom');
    const follow = this.pointerFollow;
    this.cameraTarget.set(this.pointerNdc.x * 0.5 * follow, this.pointerNdc.y * 0.5 * follow);
    this.cameraOffset.lerp(this.cameraTarget, Math.min(3 * dt, 1));
    this.camera.position.set(this.cameraOffset.x, this.cameraOffset.y, 10 - zoom * 0.5);
    this.camera.fov = this.baseFov - zoom * 4;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(0, 0, 0);
    if (this.orthoBlend > 0.001) {
      const a = this.camera.projectionMatrix.elements;
      const b = this.orthoCamera.projectionMatrix.elements;
      const out = this.blendedProjection.elements;
      for (let i = 0; i < 16; i++)
        out[i] = (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * this.orthoBlend;
      this.camera.projectionMatrix.copy(this.blendedProjection);
      this.camera.projectionMatrixInverse.copy(this.blendedProjection).invert();
    }

    const ctx: FrameContext = {
      dt,
      time,
      scroll: this.scroll,
      works: this.works,
      lerper: this.lerper,
      animator: this.animator,
      stage: this,
    };
    for (const layer of this.layers) layer.update?.(ctx);

    // The light-scene wipe eases in, and its edge softens with its speed.
    const step = this.missionVisible - this.wipe;
    this.wipeBlur += (step - this.wipeBlur) * 0.5;
    this.wipe += step * 0.5;
    const mix = this.passes.mix.uniforms;
    mix.uVisibleMission.value = this.wipe;
    mix.uMissionBlur.value = this.wipeBlur;
    mix.uVisibleService.value = this.serviceVisible;

    const r = this.renderer;
    const t = this.targets;
    const dive = this.dive;
    // Gates (spec m11 §6), worked out after the layers so the cover and dive are this frame's;
    // never on the warm-up frame, which must draw everything to compile it.
    const gate = this.gating && !this.warming;
    const opaque = gate && this.serviceVisible >= 1;
    const blackOut =
      opaque && dive.cognexaFade >= 1 && dive.cognexaView >= 0.995 && dive.listIn >= 0.995;
    this.gates.serviceOpaque = opaque;

    // A: the mix pass returns the service colour alone, so the scenes under it are skipped.
    if (!opaque) {
      this.renderMain();
      if (!this.warming) this.renderCounts.main++;
    }
    // The light scene is drawn only once the wipe shows it (and on the warm-up frame, so
    // its shaders are compiled before the first real frame).
    // The vision tilt keeps it drawn even if the wipe has been scrolled away.
    if (!opaque && (this.wipe > 0.002 || dive.visionRot > 0.002 || this.warming)) {
      r.setRenderTarget(t.mission);
      r.render(this.missionScene, this.orthoBlend > 0.5 ? this.updateDiveCamera() : this.camera);
      this.renderCounts.mission++;
    }
    // The service scene starts drawing well before it shows (from visionRot 0.3), so it is
    // warm and the dive's screen has a frame to show (spec m10 §6.6).
    this.serviceDrawn =
      this.serviceView !== null &&
      !blackOut &&
      (this.serviceVisible > 0.002 ||
        dive.serviceRot > 0.002 ||
        dive.visionRot > 0.3 ||
        this.warming);
    if (this.serviceView && this.serviceDrawn) {
      r.setRenderTarget(t.service);
      r.render(this.serviceView.scene, this.serviceView.camera);
      if (!this.warming) this.renderCounts.service++;
    } else if (blackOut && !this.gates.blackOut) {
      // B: the black full-screen reel would cover the target; clear it to black once instead.
      r.setRenderTarget(t.service);
      r.setClearColor(0x000000, 1);
      r.clear();
    }
    this.gates.blackOut = blackOut;
    const thumbs = this.thumbsActive;
    if (thumbs || !this.thumbsCleared) {
      r.setRenderTarget(t.thumbs);
      r.setClearColor(0x000000, 0);
      r.clear();
      if (thumbs) r.render(this.thumbsScene, this.camera);
      r.setClearColor(0x000000, 1);
      this.thumbsCleared = !thumbs;
    }

    this.passes.mix.render(r, t.mixed);
    this.passes.threshold.render(r, t.bloomA);
    this.passes.blurH.render(r, t.bloomB);
    this.passes.blurV.render(r, t.bloomA);
    this.passes.final.uniforms.uLoaded.value = this.animator.get('loaded');
    this.passes.final.render(r, null);
    if (!this.warming) this.renderCounts.frames++;
  }

  /** Gallery lerps: progress (rate 1), magnet index (0.5) and wall page (0.7). */
  private updateWorksMotion(): void {
    const raw = this.scroll.worksProgress;
    const steps = WORKS_COUNT + 1;
    const w = this.works;
    w.progress = this.lerper.follow('worksProgress', raw, 1);
    w.index = this.lerper.follow('worksIndex', magnet(w.progress * steps), 0.5);
    w.velocity = this.lerper.velocity('worksProgress') * steps;
    w.page = this.lerper.follow('bgQuadProgress', raw, 0.7) * steps;
  }

  /**
   * Works-outro and mission lerps (spec m8 §3): ortho blend (rate 1), pointer follow
   * (1 − rate 0.5), wipe target (1.5) and the shared page scroll (0.5); then the vision and
   * service lerps (spec m10 §6.1). Like every lerp they lag the scroll by one frame.
   */
  private updateSceneBlend(): void {
    const s = this.scroll;
    const l = this.lerper;
    this.orthoBlend = l.follow('worksOutro', s.worksOutro, 1);
    this.pointerFollow = 1 - l.follow('camWorksOutro', s.worksOutro, 0.5);
    this.missionVisible = l.follow('missionVis', s.missionIn, 1.5);
    this.missionScroll = l.follow('missionScroll', s.page, 0.5);

    const d = this.dive;
    d.visionRot = l.follow('visionRot', s.vision, 0.5);
    d.serviceRot = l.follow('serviceRot', s.serviceIn, 1);
    d.listIn = l.follow('serviceListIn', s.serviceIn, 0.6);
    d.thumbScroll = (l.follow('thumbScroll', s.serviceProgress, 1) * 7 + 1) / 2;
    d.thumbIndex = Math.min(4, l.follow('thumbIndex', magnet(d.thumbScroll), 0.5));
    // Cognexa (spec m11 §4): the index alone peels the reel halfway; cognexaIn completes it.
    d.cognexaIn = l.follow('cognexaIn', s.cognexaIn, 0.7);
    const view = Math.min(1, Math.max(0, Math.min(3, d.thumbIndex) - 2.5));
    d.cognexaView = l.follow('cognexaView', view, 0.7) + 0.5 * d.cognexaIn;
    d.cognexaFade = Math.min(1, l.follow('cognexaFade', s.cognexa, 0.7) / 0.25);
  }

  /** The ortho camera, zoomed and lowered by the service dive. */
  private updateDiveCamera(): OrthographicCamera {
    const dive = this.diveCamera;
    // Field-by-field rather than copy(): Object3D.copy allocates every call.
    const ortho = this.orthoCamera;
    dive.left = ortho.left;
    dive.right = ortho.right;
    dive.top = ortho.top;
    dive.bottom = ortho.bottom;
    dive.near = ortho.near;
    dive.far = ortho.far;
    dive.position.copy(ortho.position);
    dive.quaternion.copy(ortho.quaternion);
    dive.zoom = diveZoom(this.dive.serviceRot);
    dive.position.y = -0.15 * this.dive.serviceRot;
    dive.updateProjectionMatrix();
    return dive;
  }

  /** Main scene; a refractive object goes on top in a second pass over a copy of the rest. */
  private renderMain(): void {
    const r = this.renderer;
    const t = this.targets;
    const glass = this.refractive;
    if (glass) glass.visible = false;
    r.setRenderTarget(t.main);
    r.render(this.scene, this.camera);
    if (!glass) return;
    this.passes.copy.render(r, t.back);
    glass.visible = true;
    r.setRenderTarget(t.main);
    r.autoClear = false;
    r.render(glass, this.camera);
    r.autoClear = true;
  }
}

type Targets = Record<
  'main' | 'mission' | 'service' | 'thumbs' | 'mixed' | 'bloomA' | 'bloomB' | 'back',
  WebGLRenderTarget
>;

function createPasses(t: Targets, wakeTexture: Texture) {
  return {
    mix: new FullscreenPass(MIX_FRAGMENT, {
      uMainTex: { value: t.main.texture },
      uMissionTex: { value: t.mission.texture },
      uServiceTex: { value: t.service.texture },
      uPointerTex: { value: wakeTexture },
      uResolution: { value: new Vector2(1, 1) },
      uVisibleMission: { value: 0 },
      uMissionBlur: { value: 0 },
      uVisibleService: { value: 0 },
    }),
    copy: new FullscreenPass(COPY_FRAGMENT, { uTex: { value: t.main.texture } }),
    threshold: new FullscreenPass(THRESHOLD_FRAGMENT, { uTex: { value: t.mixed.texture } }),
    blurH: new FullscreenPass(BLUR_FRAGMENT, {
      uTex: { value: t.bloomA.texture },
      uDir: { value: new Vector2(1 / 256, 0) },
    }),
    blurV: new FullscreenPass(BLUR_FRAGMENT, {
      uTex: { value: t.bloomB.texture },
      uDir: { value: new Vector2(0, 1 / 256) },
    }),
    final: new FullscreenPass(FINAL_FRAGMENT, {
      uSceneTex: { value: t.mixed.texture },
      uBloomTex: { value: t.bloomA.texture },
      uThumbsTex: { value: t.thumbs.texture },
      uLoaderTex: { value: new Texture() },
      uLoaded: { value: 0 },
      uScreenAspectRatio: { value: 16 / 9 },
    }),
  };
}
