/**
 * The glass X: the brand mark extruded with a bevel and split along its top-left to
 * bottom-right diagonal into two halves. It refracts a soft copy of the scene behind it with
 * an RGB split and patchy frost, and reflects a painted studio. Pointer flicks spin it and it
 * springs back to face the camera. Spec m5 §6.
 *
 * The service dive (spec m10 §6.3–§6.4) parts the halves along the cut and grows a "screen"
 * of light between them (./dive-screen.ts).
 */
import {
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  Object3D,
  Quaternion,
  ShaderMaterial,
  Shape,
  Vector2,
  Vector3,
  Euler,
  MathUtils,
  type CubeTexture,
  type Texture,
} from 'three';
import { GLSL_CONSTANTS } from '../shaders/common';
import { xOutline } from '../textures/lettering';
import { BEVEL, D, GLASS_VERTEX, H, W } from './glass-shape';
import { DiveScreen } from './dive-screen';

const GLASS_FRAGMENT = /* glsl */ `
${GLSL_CONSTANTS}
uniform sampler2D uBackTex;
uniform vec2 uBackRes;
uniform sampler2D uNoiseTex;
uniform samplerCube uEnvMap;
uniform float uRoughness;
uniform float uNoiseScale;
uniform vec3 uMaterialColor;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;

float hash(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }

// GGX normal distribution: the sharp specular glint.
float ggx(float nh, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float nh2 = nh * nh;
  if (nh2 <= 0.0) return 0.0;
  float den = nh2 * (a2 - 1.0) + 1.0;
  return a2 / (PI * den * den);
}

void main() {
  vec2 screenUv = gl_FragCoord.xy / uBackRes;

  // Patchy frost from two noise lookups.
  vec4 n1 = texture2D(uNoiseTex, vUv * uNoiseScale);
  vec4 n2 = texture2D(uNoiseTex, vUv + (n1.xy - 0.5) * 2.0);
  float rough = smoothstep(0.3, 0.8, n2.g) * uRoughness;

  vec3 N = normalize(vNormal);
  // Bend is near zero on the flat faces and strong on the bevels and sides.
  vec2 bend = N.xy * (1.0 - N.z * 0.7);

  // Eight jittered taps, each channel displaced further: refraction with an RGB split.
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float slide = 0.010 + hash(screenUv + fi * 0.2) * 0.012;
    vec2 scatter = (vec2(hash(screenUv + fi * 0.1), hash(screenUv + fi * 0.2)) - 0.5) * rough * 0.3;
    vec2 base = screenUv + scatter;
    acc.r += texture2D(uBackTex, base - bend * (0.1 + slide)).r;
    acc.g += texture2D(uBackTex, base - bend * (0.1 + slide * 2.0)).g;
    acc.b += texture2D(uBackTex, base - bend * (0.1 + slide * 4.0)).b;
  }
  vec3 col = acc * 0.9 / 8.0;

  vec3 V = normalize(vViewPos);
  vec3 L = normalize(vec3(-1.0, 0.8, -1.0));
  vec3 Hv = normalize(V + L);
  col += ggx(dot(N, Hv), 0.003 + rough * 0.4);
  float F = 0.1 + 0.9 * pow(1.0 - dot(V, N), 5.0);
  vec3 env = textureCube(uEnvMap, reflect(V, N)).rgb;
  col += mix(col, env, F * 0.9) * (1.0 - F);
  col += env * 0.06;
  col *= 1.2;
  col *= uMaterialColor / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * The outline's depth mask: glass-shaped, fully transparent, but it still writes depth.
 * Its colour is the original's, though alpha 0 means it never shows.
 */
const MASK_FRAGMENT = /* glsl */ `
void main() {
  gl_FragColor = vec4(0.8431, 0.8588, 0.8627, 0.0);
}
`;

/** How far each half moves along the split, in mark units, for dive `d` (0–1). */
export function diveSplit(d: number): number {
  const s = MathUtils.smoothstep;
  return s(d, 0, 0.45) * 0.085 + Math.pow(s(d, 0.4, 1), 1.5) * 1.15;
}

/** Motion per section: spin, spring back, scroll spin and pointer response. */
interface MotionConfig {
  intensity: number;
  baseSpeed: number;
  returnForce: number;
  scrollSpin: number;
  hoverMult: number;
}

const MOTION: Record<string, MotionConfig> = {
  default: { intensity: 0, baseSpeed: 0, returnForce: 2, scrollSpin: 0, hoverMult: 0 },
  kv: { intensity: 0, baseSpeed: 0, returnForce: 2, scrollSpin: 0, hoverMult: 1 },
  works_intro: {
    intensity: 1,
    baseSpeed: 0.5,
    returnForce: 0.4,
    scrollSpin: 0.001,
    hoverMult: 0.2,
  },
  works: { intensity: 1, baseSpeed: 0.5, returnForce: 0.1, scrollSpin: 0.001, hoverMult: 0.2 },
  mission: { intensity: 0, baseSpeed: 0, returnForce: 2, scrollSpin: 0, hoverMult: 0 },
  vision: { intensity: 0, baseSpeed: 0, returnForce: 1.5, scrollSpin: 0, hoverMult: 0 },
  service: { intensity: 0, baseSpeed: 0, returnForce: 1.8, scrollSpin: 0, hoverMult: 1 },
};

/** Which motion set a page section uses. */
export function glassSection(section: string): string {
  switch (section) {
    case 'kv':
    case 'works_intro':
      return section;
    case 'works':
    case 'works_outro':
      return 'works';
    case 'mission_in':
    case 'mission':
    case 'calc':
      return 'mission';
    case 'vision':
    case 'vision_out':
    case 'service_in':
      return 'vision';
    case 'service':
    case 'cognexa':
      return 'service';
    default:
      return 'default';
  }
}

/** One half of the mark as a bevelled extrusion centred on z = 0, with planar UVs. */
function halfGeometry(points: Array<[number, number]>): ExtrudeGeometry {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  const depth = D - 2 * BEVEL;
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: 0.9 * BEVEL,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geometry.translate(0, 0, -depth / 2);
  const position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = (position.getX(i) + W / 2) / W;
    uv[i * 2 + 1] = (position.getY(i) + H / 2) / H;
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return geometry;
}

/**
 * Wireframe of one half as plain segments at the cap planes (z = ±D/2): the front and back
 * contours, closing edge included, and a depth edge at every corner (spec m8 §7.2).
 */
export function outlineGeometry(points: Array<[number, number]>): BufferGeometry {
  const z = D / 2;
  const n = points.length;
  const v: number[] = [];
  const at = (i: number): [number, number] => points[i % n] ?? [0, 0];
  for (const side of [z, -z]) {
    for (let i = 0; i < n; i++) {
      const [ax, ay] = at(i);
      const [bx, by] = at(i + 1);
      v.push(ax, ay, side, bx, by, side);
    }
  }
  for (let i = 0; i < n; i++) {
    const [x, y] = at(i);
    v.push(x, y, z, x, y, -z);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(v, 3));
  return geometry;
}

const IDENTITY = new Quaternion();
const Y_AXIS = new Vector3(0, 1, 0);

export class GlassX {
  /** Outer object placed in the scene. */
  readonly object = new Object3D();
  /** Inner group carrying the animated rotation. */
  readonly mesh = new Group();
  readonly material: ShaderMaterial;
  readonly uniforms;
  readonly halves: [Mesh, Mesh];
  /** Unit direction the halves part along (up-right, normal to the split). */
  readonly splitDirection: Vector2;
  /**
   * White wireframe of the mark over a depth mask, drawn in the light scene and kept in
   * step with the glass (spec m8 §7). The stage's mission layer adds it to its scene.
   */
  readonly outlineGroup = new Group();
  /** The outline's two halves (each scale 3, like the glass halves' parent). */
  readonly outlineHalves: [Group, Group] = [new Group(), new Group()];
  /** The light in the cut (spec m10 §6.4), in the outline group so in the light scene. */
  readonly diveScreen: DiveScreen;
  private outlineMaterials: { mask: ShaderMaterial; lines: LineBasicMaterial };
  private outlineGeometries: BufferGeometry[];
  /** Dive value from the last setDive (applied on the next update, as on the original). */
  private dive = 0;
  private split = 0;

  private section = 'kv';
  private worksRotate = 0;
  private worksRotateTarget = 0;
  private angular = new Euler(0, 0, 0, 'XYZ');
  private prevPointer: Vector2 | null = null;
  private spin = new Quaternion();
  private step = new Quaternion();

  constructor(options: {
    noise: Texture;
    envMap: CubeTexture;
    backTexture: Texture;
    /** The service scene's render target, shown through the screen as it covers the view. */
    sceneTexture?: Texture;
  }) {
    const outline = xOutline(W, H);
    const upper = outline.slice(0, 9);
    const lower = [...outline.slice(8), outline[0] ?? [0, 0]] as Array<[number, number]>;
    this.uniforms = {
      uBackTex: { value: options.backTexture },
      uBackRes: { value: new Vector2(1, 1) },
      uNoiseTex: { value: options.noise },
      uEnvMap: { value: options.envMap },
      uRoughness: { value: 0.1 },
      uNoiseScale: { value: 9 },
      uMaterialColor: { value: new Vector3(255, 255, 255) },
      uVisionRotate: { value: 0 },
      uServiceRotate: { value: 0 },
    };
    this.material = new ShaderMaterial({
      vertexShader: GLASS_VERTEX,
      fragmentShader: GLASS_FRAGMENT,
      transparent: true,
      uniforms: this.uniforms,
    });
    this.halves = [
      new Mesh(halfGeometry(upper), this.material),
      new Mesh(halfGeometry(lower), this.material),
    ];
    for (const half of this.halves) {
      half.renderOrder = 101;
      this.mesh.add(half);
    }
    const len = Math.hypot(H / 2, W / 2);
    this.splitDirection = new Vector2(H / 2 / len, W / 2 / len);
    this.mesh.scale.setScalar(3);
    this.object.scale.setScalar(4);
    this.object.position.set(0, -0.15, 0);
    this.object.add(this.mesh);

    // The mask shares the glass vertex shader and uniforms, so it tilts with the glass;
    // the lines don't (they are a plain line material).
    this.outlineMaterials = {
      mask: new ShaderMaterial({
        vertexShader: GLASS_VERTEX,
        fragmentShader: MASK_FRAGMENT,
        uniforms: this.uniforms,
        transparent: true,
      }),
      lines: new LineBasicMaterial({ color: 0xffffff }),
    };
    this.outlineGeometries = [outlineGeometry(upper), outlineGeometry(lower)];
    this.outlineHalves.forEach((half, i) => {
      const glassHalf = this.halves[i];
      const lines = this.outlineGeometries[i];
      if (!glassHalf || !lines) return;
      const mask = new Mesh(glassHalf.geometry, this.outlineMaterials.mask);
      mask.renderOrder = 10;
      const wire = new LineSegments(lines, this.outlineMaterials.lines);
      wire.renderOrder = 11;
      half.scale.setScalar(3);
      half.add(mask, wire);
      this.outlineGroup.add(half);
    });

    this.diveScreen = new DiveScreen(
      this.uniforms,
      options.sceneTexture ?? options.backTexture,
      this.splitDirection,
    );
    this.outlineGroup.add(this.diveScreen.mesh);
    this.syncOutline();
  }

  /** The screen's own uniforms; the glass ones (tilt) are shared into its material too. */
  get screenUniforms(): DiveScreen['uniforms'] {
    return this.diveScreen.uniforms;
  }

  /** Screen half width across the cut in world units once unfolded (for the cover). */
  get planeHalfWidthWorld(): number {
    return this.diveScreen.halfWidthWorld;
  }

  /** How far the screen has turned to face the camera, 0–1. */
  get planeUnfold(): number {
    return this.diveScreen.unfold;
  }

  /** How far each half has moved apart along `splitDirection`, in mark units. */
  get splitOffset(): number {
    return this.split;
  }

  /** Dive progress (the stage's lerped serviceIn); takes effect on the next update. */
  setDive(value: number): void {
    this.dive = Math.min(1, Math.max(0, value));
  }

  setSection(section: string): void {
    this.section = section;
    this.worksRotateTarget = (MOTION[section] ?? MOTION.default)?.intensity ?? 0;
  }

  resize(pixelWidth: number, pixelHeight: number): void {
    this.uniforms.uBackRes.value.set(pixelWidth, pixelHeight);
    this.diveScreen.resize(pixelWidth, pixelHeight);
  }

  /** Pointer in NDC each frame: quick moves near the centre flick the mark. */
  hover(x: number, y: number): void {
    const prev = this.prevPointer;
    if (!prev) {
      this.prevPointer = new Vector2(x, y);
      return;
    }
    const cfg = this.config();
    const s = 0.01 * Math.max(0, 1 - 1.5 * Math.min(1, Math.hypot(x, y))) * cfg.hoverMult;
    const dx = (x - prev.x) * 10;
    const dy = (y - prev.y) * 10;
    this.angular.x -= dy * s * (1 - this.worksRotate * 0.7);
    this.angular.y += dx * s;
    prev.set(x, y);
  }

  update(dt: number, scrollVelocity: number): void {
    const cfg = this.config();
    this.worksRotate += (this.worksRotateTarget - this.worksRotate) * Math.min(1, 3 * dt);
    this.angular.x *= 1 - dt;
    this.angular.y *= 1 - dt;
    const q = this.mesh.quaternion;
    q.premultiply(this.step.setFromEuler(this.angular));
    const spin = -dt * cfg.baseSpeed * this.worksRotate - scrollVelocity * cfg.scrollSpin;
    if (spin !== 0) q.premultiply(this.spin.setFromAxisAngle(Y_AXIS, spin));
    q.slerp(IDENTITY, Math.min(1, dt * cfg.returnForce * (1 - this.worksRotate * 0.8)));
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    this.syncOutline();
  }

  /**
   * Place the outline over the glass: same position, scale and rotation. The split offset
   * is applied in the unrotated parent space, as on the original (spec m8 §7.4).
   */
  private syncOutline(): void {
    const dive = this.dive;
    const d = this.splitDirection;
    this.split = diveSplit(dive);

    // The glass halves part inside the ×3 mesh.
    const [glassUpper, glassLower] = this.halves;
    glassUpper.position.set(d.x * this.split, d.y * this.split, 0);
    glassLower.position.set(-d.x * this.split, -d.y * this.split, 0);

    this.outlineGroup.position.copy(this.object.position);
    this.outlineGroup.scale.copy(this.object.scale);
    const [upper, lower] = this.outlineHalves;
    const k = this.split * 3;
    upper.quaternion.copy(this.mesh.quaternion);
    lower.quaternion.copy(this.mesh.quaternion);
    upper.position.set(d.x * k, d.y * k, 0);
    lower.position.set(-d.x * k, -d.y * k, 0);

    // The screen stretches in depth, then turns about the cut to face the camera.
    this.diveScreen.sync(dive, this.mesh.quaternion, this.object.scale.x);
  }

  private config(): MotionConfig {
    return MOTION[this.section] ?? (MOTION.default as MotionConfig);
  }

  dispose(): void {
    for (const half of this.halves) half.geometry.dispose();
    this.material.dispose();
    for (const geometry of this.outlineGeometries) geometry.dispose();
    this.diveScreen.dispose();
    this.outlineMaterials.mask.dispose();
    this.outlineMaterials.lines.dispose();
  }
}
