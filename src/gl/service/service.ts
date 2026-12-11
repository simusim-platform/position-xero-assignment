/**
 * The service scene (spec m10 §7): black, a white cylinder grid, a ghost "SERVICES" band and
 * three 16:9 panels riding a sine wave in depth. It has its own scene and camera, is drawn
 * into the stage's service target and shown through the dive's cover, which this layer
 * computes each frame (§6.5).
 */
import {
  Color,
  DoubleSide,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  type CanvasTexture,
  type Texture,
} from 'three';
import { GLSL_CONSTANTS } from '../shaders/common';
import type { FrameContext, Stage, StageLayer } from '../stage';
import { diveZoom } from '../stage';
import type { GlassX } from '../hero/glass-x';
import { GridTunnel } from '../hero/grid';
import { createServicesTexture } from '../textures/lettering';
import type { WorksMedia } from '../works/media';

const FOV = 50;
const CAMERA_Z = 10;

/** Shared wave: panels and band bend on the same sine, rolled in by the list's entry. */
const WAVE_HEAD = /* glsl */ `
${GLSL_CONSTANTS}
uniform vec3 uScale;
uniform float uServiceIn;
uniform float uCognexaIn;
float waveDepth(float x) {
  float theta = x * PI + (1.0 - uServiceIn) * 8.0 - uCognexaIn * 2.0;
  return -sin(theta) * 4.0 * uServiceIn * (1.0 - uCognexaIn);
}
`;

const PANEL_VERTEX = /* glsl */ `
${WAVE_HEAD}
uniform float uInstanceId;
uniform float uThumbnailScroll;
uniform float uCognexaView;
uniform float uCanvasAspect;
uniform float uVideoAspect;
varying vec2 vUv;
varying vec2 vLocal;
#ifdef IS_COGNEXA
// "object-fit: cover" of a 16:9 picture on the canvas.
vec2 coverUv(vec2 uv) {
  vec2 t = uv - 0.5;
  if (uCanvasAspect > uVideoAspect) t.y *= uVideoAspect / uCanvasAspect;
  else t.x *= uCanvasAspect / uVideoAspect;
  return t + 0.5;
}
#endif
void main() {
  // 0 when this panel is the current one; neighbours sit 0.95 of the scale apart.
  float x = uInstanceId - (uThumbnailScroll - 1.0);
  vec2 local = position.xy * 0.3;
  local.x *= (16.0 / 9.0) * 0.85;
  local.x += x * 0.95 - 0.05 * (1.0 - uCognexaIn);
#ifndef IS_COGNEXA
  local.x -= uCognexaView * 0.5;
#endif
  vec3 pos = vec3(local * uScale.x, waveDepth(local.x));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  vUv = uv;
  vLocal = uv - 0.5;
#ifdef IS_COGNEXA
  // The reel peels into a full-screen quad, left edge leading the right by 0.3 (spec m11 §5.1).
  const float curve = 0.3;
  float peel = smoothstep(0.0, 1.0, -uv.x * curve + uCognexaView * (1.0 + curve));
  gl_Position = mix(gl_Position, vec4(position.xy * 2.0, 0.0, 1.0), peel);
  vUv = mix(vUv, coverUv(uv), peel);
#endif
}
`;

const PANEL_FRAGMENT = /* glsl */ `
uniform sampler2D uTex;
uniform float uServiceIn;
uniform float uCognexaFade;
varying vec2 vUv;
varying vec2 vLocal;
void main() {
  vec3 col = texture2D(uTex, vUv).rgb;
#ifdef IS_COGNEXA
  col *= 1.0 - uCognexaFade;
#else
  // Darker toward the edges and corners.
  col *= smoothstep(1.0, 0.3, length(vLocal));
#endif
  col *= 0.7;
  gl_FragColor = vec4(col, smoothstep(0.5, 1.0, uServiceIn));
}
`;

const WALL_VERTEX = /* glsl */ `
${WAVE_HEAD}
varying vec2 vUv;
void main() {
  vec2 local = vec2(position.x * 1.4, position.y);
  vec3 pos = vec3(local.x * uScale.x, local.y * uScale.y * 1.7, waveDepth(local.x));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  vUv = uv;
}
`;

const WALL_FRAGMENT = /* glsl */ `
uniform sampler2D uTitleTex;
uniform sampler2D uBlurTex;
uniform float uThumbnailScroll;
uniform float uServiceIn;
uniform float uCognexaIn;
uniform float uTime;
varying vec2 vUv;
void main() {
  // Tiled ghost lettering that drifts with time and steps with the panels; gone once in.
  vec2 t = vUv;
  t.y *= 4.5;
  t.x = t.x * 1.1 + uThumbnailScroll * 0.2 + uTime * 0.015;
  t.x = fract(t.x) * 1.1;
  t.y = fract(t.y);
  float glyph = texture2D(uTitleTex, t).a * mix(0.8, 0.0, uServiceIn);
  // A blurred glow of the current panel, strongest on the left.
  vec2 glowUv = vec2((vUv.x - 0.5) * 0.7 + 0.5, vUv.y);
  vec3 col = texture2D(uBlurTex, glowUv).rgb * (1.0 - vUv.x) * 0.4 + glyph;
  col *= 1.0 - uCognexaIn * 0.92;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Visible height at the origin for the service camera (2 · 10 · tan 25° = 9.326). */
export function serviceScale(aspect: number): number {
  const visible = 2 * CAMERA_Z * Math.tan(((FOV / 2) * Math.PI) / 180);
  return Math.max(visible, visible * aspect);
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * How much the dive's screen covers the view (spec m10 §6.5): the lesser of a geometric
 * term (the unfolded plane wider than the zoomed view across the cut) and a time term
 * (serviceRot 0.65 → 0.85). In practice the time term decides.
 */
export function diveCover(
  serviceRot: number,
  aspect: number,
  planeHalfWidth: number,
  planeUnfold: number,
  split: { x: number; y: number },
): number {
  const zoom = diveZoom(serviceRot);
  const across = ((4 * aspect) / zoom) * Math.abs(split.x) + (4 / zoom) * Math.abs(split.y);
  const k = planeHalfWidth * Math.max(0.2, Math.sin((planeUnfold * Math.PI) / 2));
  return Math.min(smoothstep(1.05, 1.35, k / across), smoothstep(0.65, 0.85, serviceRot));
}

/** Uniforms every service mesh shares (one object each, so one write updates all). */
function sharedUniforms() {
  return {
    uScale: { value: new Vector3(1, 1, 1) },
    uThumbnailScroll: { value: 0.8 },
    uServiceIn: { value: 0 },
    uCognexaIn: { value: 0 },
    uCognexaView: { value: 0 },
    uCognexaFade: { value: 0 },
    uCanvasAspect: { value: 1 },
    uVideoAspect: { value: 16 / 9 },
  };
}

type PanelUniforms = ReturnType<typeof sharedUniforms> & {
  uInstanceId: { value: number };
  uTex: { value: Texture };
};

export class ServiceScene implements StageLayer {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  readonly grid = new GridTunnel({ dark: false, cylinder: true });
  readonly panels: Array<Mesh<PlaneGeometry, ShaderMaterial & { uniforms: PanelUniforms }>>;
  readonly wall: Mesh<PlaneGeometry, ShaderMaterial>;
  private shared = sharedUniforms();
  private wallUniforms;
  private title: CanvasTexture;
  private panelGeometry = new PlaneGeometry(1, 1, 16, 8);
  private aspect = 1;

  constructor(
    private stage: Stage,
    private glass: GlassX,
    private media: WorksMedia,
  ) {
    this.scene.background = new Color('#000000');
    this.camera.position.set(0, 0, CAMERA_Z);

    this.panels = Array.from({ length: media.serviceCount }, (_, n) => {
      const cognexa = n === 2;
      const uniforms: PanelUniforms = {
        ...this.shared,
        uInstanceId: { value: n },
        uTex: { value: media.serviceTexture(n) },
      };
      const material = new ShaderMaterial({
        vertexShader: PANEL_VERTEX,
        fragmentShader: PANEL_FRAGMENT,
        uniforms,
        defines: cognexa ? { IS_COGNEXA: '' } : {},
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
      }) as ShaderMaterial & { uniforms: PanelUniforms };
      const mesh = new Mesh(this.panelGeometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = cognexa ? 5 : 2;
      return mesh;
    });

    this.title = createServicesTexture();
    this.wallUniforms = {
      ...this.shared,
      uTitleTex: { value: this.title as Texture },
      uBlurTex: { value: media.serviceBlurTexture(0) },
      uTime: { value: 0 },
    };
    this.wall = new Mesh(
      new PlaneGeometry(1, 1, 64, 1),
      new ShaderMaterial({
        vertexShader: WALL_VERTEX,
        fragmentShader: WALL_FRAGMENT,
        uniforms: this.wallUniforms,
        depthWrite: false,
      }),
    );
    this.wall.frustumCulled = false;
    this.wall.renderOrder = 0;

    this.grid.setGrid(75, 50);
    this.scene.add(...this.panels, this.wall, this.grid.group);
    stage.serviceView = { scene: this.scene, camera: this.camera };
  }

  resize(width: number, height: number): void {
    this.aspect = width / height;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    const s = serviceScale(this.aspect);
    this.shared.uScale.value.set(s, s, 1);
    this.shared.uCanvasAspect.value = this.aspect;
    this.grid.resize(s);
  }

  update({ time, stage }: FrameContext): void {
    const d = stage.dive;
    const u = this.shared;
    u.uThumbnailScroll.value = Math.min(3, d.thumbIndex);
    u.uServiceIn.value = d.listIn;
    u.uCognexaIn.value = d.cognexaIn;
    u.uCognexaView.value = d.cognexaView;
    u.uCognexaFade.value = d.cognexaFade;
    this.wallUniforms.uTime.value = time;
    const active = Math.min(2, Math.max(0, Math.round(d.thumbIndex - 1)));
    this.wallUniforms.uBlurTex.value = this.media.serviceBlurTexture(active);
    this.grid.setScroll(time * 0.01 + d.thumbIndex * 0.3);

    // The glass has applied last frame's dive; the cover follows its plane.
    const cover = diveCover(
      d.serviceRot,
      this.aspect,
      this.glass.planeHalfWidthWorld,
      this.glass.planeUnfold,
      this.glass.splitDirection,
    );
    stage.serviceVisible = cover;
    this.glass.screenUniforms.uCover.value = cover;
  }

  dispose(): void {
    if (this.stage.serviceView?.scene === this.scene) this.stage.serviceView = null;
    this.stage.serviceVisible = 0;
    this.panelGeometry.dispose();
    for (const panel of this.panels) panel.material.dispose();
    this.wall.geometry.dispose();
    this.wall.material.dispose();
    this.grid.dispose();
    this.title.dispose();
  }
}
