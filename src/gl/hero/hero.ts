/**
 * The hero scene (first screen): noise wall, grid tunnel, XERO wordmark and the glass X,
 * assembled into the stage's main scene. Spec: docs/spec/m5-kv.md.
 */
import type { CanvasTexture, CubeTexture } from 'three';
import type { FrameContext, Stage, StageLayer } from '../stage';
import { createStudioEnvMap } from '../textures/envmap';
import { createXeroTexture } from '../textures/lettering';
import { createWorksAtlas } from '../textures/works-atlas';
import type { WorksMedia } from '../works/media';
import { GlassX, glassSection } from './glass-x';
import { GridTunnel } from './grid';
import { NoiseWall } from './wall';
import { Wordmark } from './wordmark';

export class HeroLayer implements StageLayer {
  readonly wall: NoiseWall;
  readonly grid: GridTunnel;
  readonly wordmark: Wordmark;
  readonly glass: GlassX;
  private xero: CanvasTexture;
  private worksAtlas: CanvasTexture;
  private envMap: CubeTexture;

  /** `works` supplies the gallery art the wall shows in the works section (spec m7 §6). */
  constructor(
    private stage: Stage,
    works: WorksMedia,
  ) {
    this.xero = createXeroTexture();
    this.worksAtlas = createWorksAtlas();
    this.envMap = createStudioEnvMap();
    this.wall = new NoiseWall(stage.renderer, {
      noise: stage.noise.texture,
      logo: this.xero,
      worksTitle: this.worksAtlas,
      wake: stage.wake.texture,
      works,
    });
    this.grid = new GridTunnel({ dark: false, cylinder: true });
    this.wordmark = new Wordmark(this.xero);
    this.glass = new GlassX({
      noise: stage.noise.texture,
      envMap: this.envMap,
      backTexture: stage.backTexture,
      sceneTexture: stage.serviceTexture,
    });
    stage.animator.register('wordmark2D', 1);
    stage.scene.add(this.wall.mesh, this.grid.group, this.wordmark.mesh, this.glass.object);
    stage.refractive = this.glass.object;
    this.glass.setSection(glassSection(stage.currentSection));
  }

  resize(width: number, height: number, pixelWidth: number, pixelHeight: number): void {
    const camera = this.stage.camera;
    const aspect = width / height;
    // The visible height at the origin; the wall's cylinder spans the wider of the two sides.
    const visible = 2 * Math.abs(camera.position.z) * Math.tan(((camera.fov / 2) * Math.PI) / 180);
    const scale = Math.max(visible, visible * aspect);
    this.wall.resize(scale, pixelWidth, pixelHeight);
    this.grid.resize(scale);
    this.wordmark.fit(aspect, this.stage.baseFieldOfView);
    this.glass.resize(pixelWidth, pixelHeight);
  }

  section(name: string): void {
    this.glass.setSection(glassSection(name));
    void this.stage.animator.animate('wordmark2D', name === 'kv' ? 1 : 0, 0.5);
  }

  update({ dt, time, scroll, works, lerper, animator, stage }: FrameContext): void {
    const velocity = lerper.follow('lenisVel', Math.max(-30, Math.min(30, scroll.velocity)), 0.5);
    this.glass.hover(stage.pointer.x, stage.pointer.y);
    this.glass.update(dt, velocity);
    // Vision tilt and the service dive (spec m10 §6.2–§6.3). The dive set here is applied on
    // the next update, so the halves and screen trail the stage by a frame, as on the original.
    const u = this.glass.uniforms;
    u.uVisionRotate.value = stage.dive.visionRot;
    u.uServiceRotate.value = stage.dive.serviceRot;
    this.glass.screenUniforms.uServiceIn.value = stage.dive.listIn;
    this.glass.setDive(stage.dive.serviceRot);
    this.wall.setWake(stage.wake.texture);
    this.wall.setWorksTitleProgress(lerper.follow('worksTitle', scroll.worksTitle, 0.3));
    this.wall.setWorksProgress(works.progress, works.page);
    this.wall.update(time);
    // The page scroll is smoothed by the stage; the mission grid uses it at full strength.
    this.grid.setScroll(stage.missionScroll * 0.1);
    this.wordmark.alpha = animator.get('wordmark2D');
  }

  dispose(): void {
    if (this.stage.refractive === this.glass.object) this.stage.refractive = null;
    this.stage.scene.remove(this.wall.mesh, this.grid.group, this.wordmark.mesh, this.glass.object);
    this.wall.dispose();
    this.grid.dispose();
    this.wordmark.dispose();
    this.glass.dispose();
    this.xero.dispose();
    this.worksAtlas.dispose();
    this.envMap.dispose();
  }
}
