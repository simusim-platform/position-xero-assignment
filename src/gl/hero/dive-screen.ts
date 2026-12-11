/**
 * The light in the glass X's cut during the service dive (spec m10 §6.3–§6.4): a quad standing
 * in the cut that stretches in depth, turns about the cut to face the camera and fills the view
 * with shimmer, then dissolves into the service scene. The glass owns one and keeps it in step.
 */
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MathUtils,
  Mesh,
  Quaternion,
  ShaderMaterial,
  Vector2,
  Vector3,
  type IUniform,
  type Texture,
} from 'three';
import { D, GLASS_VERTEX, H, W } from './glass-shape';

/**
 * The light in the cut (spec m10 §6.4): bright two-step noise ("shimmer") that, once the
 * screen covers the view (`uCover` > 0), dissolves in noisy blotches into a lens-warped,
 * RGB-split copy of the service scene, which relaxes to the plain frame as the cover ends.
 */
const SCREEN_FRAGMENT = /* glsl */ `
uniform sampler2D uSceneTex;
uniform sampler2D uNoiseTex;
uniform vec2 uScreenResolution;
uniform float uSplit;
uniform float uCover;
uniform float uScreenNoiseScale;
varying vec2 vUv;

float hash21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 lens(vec2 r, float a) { return r * (1.0 - a * dot(r, r)); }

void main() {
  vec2 geoUv = vUv;
  vec2 fullUv = gl_FragCoord.xy / uScreenResolution;
  vec2 uv = mix(geoUv, fullUv, pow(uCover, 0.2));
  vec4 h1 = texture2D(uNoiseTex, geoUv * uScreenNoiseScale);
  vec4 h2 = texture2D(
    uNoiseTex,
    geoUv * 0.3 * uScreenNoiseScale + h1.xy * (2.3 + hash21(fullUv) * 0.2)
  );
  vec3 shimmer = pow(h2.rgb, vec3(0.8)) * (1.25 + uSplit * 1.1) + 0.08;
  vec3 col = shimmer;
  if (uCover > 0.001) {
    float inv = 1.0 - uCover;
    vec3 scene = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      float fi = float(i) / 5.0;
      vec2 wuv = uv + (h2.xy - 0.5) * inv - 0.5;
      float power = inv * 5.0 + fi * 0.2 * inv;
      scene.r += texture2D(uSceneTex, lens(wuv, 1.00 * power) + 0.5).r;
      scene.g += texture2D(uSceneTex, lens(wuv, 1.05 * power) + 0.5).g;
      scene.b += texture2D(uSceneTex, lens(wuv, 1.10 * power) + 0.5).b;
    }
    scene /= 5.0;
    scene *= 1.0 + 3.0 * inv;
    scene *= mix(0.5 + shimmer, vec3(1.0), uCover);
    float w = smoothstep(0.0, smoothstep(0.0, 1.0, h2.b), -h2.g + 2.0 * uCover);
    col = mix(shimmer, scene, w);
  }
  gl_FragColor = vec4(col, smoothstep(0.05, 0.35, uSplit));
}
`;

export interface ScreenScale {
  xy: number;
  z: number;
}

/**
 * Screen-plane scale for dive `d`: x/y and z (the depth the plane stretches along). Written
 * into `out`, so the per-frame caller allocates nothing.
 */
export function diveScreenScale(d: number, out: ScreenScale = { xy: 0, z: 0 }): ScreenScale {
  const c = MathUtils.smoothstep(d, 0.35, 1);
  out.xy = 3 * (1 + 1.5 * c);
  out.z = 3 * (1 + 40 * c);
  return out;
}

/** How far the screen has turned to face the camera (0 edge-on → 1 face-on). */
export function diveUnfold(d: number): number {
  return MathUtils.smoothstep(d, 0.45, 0.85);
}

/** Half the screen's z depth before scaling, in mark units (D/2 · 1.35). */
const SCREEN_HALF_DEPTH = (D / 2) * 1.35;

/**
 * The screen quad: along the cut diagonal (15 % past both corners), standing in z, with u
 * across z and v along the diagonal, facing along the split direction.
 */
export function screenGeometry(): BufferGeometry {
  const hw = (W / 2) * 1.15;
  const hh = (H / 2) * 1.15;
  const zh = SCREEN_HALF_DEPTH;
  const len = Math.hypot(H / 2, W / 2);
  const nx = H / 2 / len;
  const ny = W / 2 / len;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([hw, -hh, -zh, hw, -hh, zh, -hw, hh, -zh, -hw, hh, zh], 3),
  );
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  geometry.setAttribute(
    'normal',
    new Float32BufferAttribute([nx, ny, 0, nx, ny, 0, nx, ny, 0, nx, ny, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return geometry;
}

/** The screen mesh, its uniforms and the dive-driven placement. */
export class DiveScreen {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly uniforms = {
    uSceneTex: { value: null as Texture | null },
    uScreenResolution: { value: new Vector2(1, 1) },
    uServiceIn: { value: 0 },
    uSplit: { value: 0 },
    uCover: { value: 0 },
    uScreenNoiseScale: { value: 1 },
  };
  /** Half width across the cut in world units once unfolded (for the service cover). */
  halfWidthWorld = 0;
  /** How far the screen has turned to face the camera, 0–1. */
  unfold = 0;
  private unfoldAxis = new Vector3();
  private unfoldQ = new Quaternion();
  private scale: ScreenScale = { xy: 0, z: 0 };

  /**
   * `glassUniforms` are shared into the material (same objects), so the screen tilts with the
   * glass; `splitDirection` is the unit direction the halves part along.
   */
  constructor(
    glassUniforms: Record<string, IUniform>,
    sceneTexture: Texture,
    splitDirection: Vector2,
  ) {
    this.uniforms.uSceneTex.value = sceneTexture;
    this.mesh = new Mesh(
      screenGeometry(),
      new ShaderMaterial({
        vertexShader: GLASS_VERTEX,
        fragmentShader: SCREEN_FRAGMENT,
        uniforms: { ...glassUniforms, ...this.uniforms },
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
        depthTest: false,
      }),
    );
    this.mesh.renderOrder = 12;
    this.mesh.frustumCulled = false;
    // Along the cut: perpendicular to the split direction, in the mark's plane.
    this.unfoldAxis.set(splitDirection.y, -splitDirection.x, 0).normalize();
  }

  resize(pixelWidth: number, pixelHeight: number): void {
    this.uniforms.uScreenResolution.value.set(pixelWidth, pixelHeight);
  }

  /**
   * Place the screen for dive `dive`: it stretches in depth, then turns about the cut from the
   * glass's rotation `rotation`. `objectScale` is the glass's outer scale (for the world width).
   */
  sync(dive: number, rotation: Quaternion, objectScale: number): void {
    this.uniforms.uSplit.value = MathUtils.smoothstep(dive, 0, 0.45);
    const scale = diveScreenScale(dive, this.scale);
    this.mesh.scale.set(scale.xy, scale.xy, scale.z);
    this.unfold = diveUnfold(dive);
    this.unfoldQ.setFromAxisAngle(this.unfoldAxis, (this.unfold * Math.PI) / 2);
    this.mesh.quaternion.copy(rotation).multiply(this.unfoldQ);
    this.halfWidthWorld = SCREEN_HALF_DEPTH * scale.z * objectScale;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
