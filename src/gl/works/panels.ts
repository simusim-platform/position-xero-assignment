/**
 * The works gallery's curved panels: seven 16:9 screens bent onto a shallow cylinder, laid
 * out on an arc that swings the current project into the centre. They live in the stage's
 * thumbs scene, which is drawn on top of everything else. Spec m7 §5.
 */
import {
  BoxGeometry,
  FrontSide,
  Group,
  MathUtils,
  Mesh,
  ShaderMaterial,
  type Texture,
} from 'three';
import type { FrameContext, Stage, StageLayer } from '../stage';
import type { WorksMedia } from './media';

/** Panel face size in world units (16:9) and its housing depth. */
const PANEL_WIDTH = 7.9462;
const PANEL_HEIGHT = 4.4698;
const PANEL_DEPTH = 0.1947;

const PANEL_VERTEX = /* glsl */ `
uniform float uTexAspect;
varying vec2 vUv;
varying vec2 vMeshUv;
varying vec3 vNormal;
varying vec3 vViewDir;

const float R = 21.1;
const float HALF_W = ${(PANEL_WIDTH / 2).toFixed(4)};

void main() {
  vec3 pos = position;
  vec3 n = normal;
  pos.z *= 0.25;

  // Wrap onto a vertical cylinder (arc length kept), then pull the bow back to centre.
  float ang = pos.x / R;
  float ca = cos(ang);
  float sa = sin(ang);
  float rr = R + pos.z;
  pos = vec3(sa * rr, pos.y, ca * rr - R);
  pos.z += R * (1.0 - cos(HALF_W / R)) * 0.55;
  n = vec3(ca * n.x + sa * n.z, n.y, ca * n.z - sa * n.x);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;

  vMeshUv = uv;
  // Contain-fit the art into the 16:9 face.
  vec2 t = uv;
  float k = uTexAspect / (16.0 / 9.0);
  if (k > 1.0) t.y = (t.y - 0.5) * k + 0.5;
  else t.x = (t.x - 0.5) / k + 0.5;
  vUv = t;
  vNormal = normalize(normalMatrix * n);
  vViewDir = normalize(-mv.xyz);
}
`;

const PANEL_FRAGMENT = /* glsl */ `
uniform sampler2D uTex;
uniform float uAlpha;
uniform float uLoaded;
uniform float uScrollVelocity;
uniform float uPhoto;
uniform float uParallax;
varying vec2 vUv;
varying vec2 vMeshUv;
varying vec3 vNormal;
varying vec3 vViewDir;

const vec2 FACE = vec2(${PANEL_WIDTH.toFixed(4)}, ${PANEL_HEIGHT.toFixed(4)});
const float CORNER = 0.05;

vec2 lensWarp(vec2 r, float k) { return r * (1.0 - k * dot(r, r)); }

void main() {
  float facing = abs(dot(vNormal, vViewDir));
  // Grazing faces (the housing's sides) sample the art pushed outward.
  vec2 edgeOff = -vNormal.xy * 0.5 * smoothstep(0.8, 1.0, 1.0 - facing);

  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  vec2 across = (V - N * dot(V, N)).xy;

  vec2 cuv = vUv - 0.5;
  cuv *= mix(1.3, 0.88, uPhoto);
  cuv.x *= mix(0.9, 1.0, uPhoto);
  cuv.x += uScrollVelocity * 0.15;
  cuv -= across * uParallax * uPhoto;

  // Four taps of a barrel warp, stronger per channel: RGB fringes toward the edges.
  vec3 col = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float base = 0.1 + float(i) / 4.0 * 0.03;
    col.r += texture2D(uTex, lensWarp(cuv, base + 0.10) + 0.5 + edgeOff * 1.00).r;
    col.g += texture2D(uTex, lensWarp(cuv, base + 0.12) + 0.5 + edgeOff * 1.01).g;
    col.b += texture2D(uTex, lensWarp(cuv, base + 0.14) + 0.5 + edgeOff * 1.02).b;
  }
  col /= 4.0;

  col *= 1.0 - smoothstep(0.49, 0.9, length(vMeshUv - 0.5));
  col = mix(col, vec3(smoothstep(0.0, 0.2, vViewDir.x)), 0.05);

  // Recess: the housing's inner edge shows on the side you look in from (photos only).
  vec2 e = vMeshUv - 0.5;
  vec2 q = abs(e + across * 0.42);
  float inner = 1.0 - smoothstep(0.28, 0.5, max(q.x, q.y));
  col *= mix(1.0, 0.58 + 0.42 * inner, uPhoto);

  // Sheen sweeping across the front as the panel turns (photos only).
  float sweep = dot(normalize(e + 1e-5), normalize(across + 1e-5));
  col += pow(1.0 - facing, 2.5) * smoothstep(0.15, 1.0, sweep) * 0.11 * uPhoto;

  // Rounded corners.
  vec2 dd = abs((vMeshUv - 0.5) * FACE) - (FACE * 0.5 - CORNER);
  float sd = length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - CORNER;
  gl_FragColor = vec4(col, uAlpha * uLoaded * (1.0 - smoothstep(-0.012, 0.012, sd)));
}
`;

function panelUniforms(texture: Texture, aspect: number) {
  return {
    uTex: { value: texture },
    uTexAspect: { value: aspect },
    uAlpha: { value: 0 },
    uLoaded: { value: 1 },
    uScrollVelocity: { value: 0 },
    uPhoto: { value: 0 },
    uParallax: { value: 0.055 },
  };
}

type PanelMesh = Mesh<BoxGeometry, ShaderMaterial & { uniforms: ReturnType<typeof panelUniforms> }>;

/** The 16:9 box with planar uvs over its bounding box (side faces take edge uvs). */
function panelGeometry(): BoxGeometry {
  const geometry = new BoxGeometry(PANEL_WIDTH, PANEL_HEIGHT, PANEL_DEPTH, 56, 32, 1);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / PANEL_WIDTH + 0.5, position.getY(i) / PANEL_HEIGHT + 0.5);
  }
  uv.needsUpdate = true;
  return geometry;
}

/** Index nudged 40 % of the way to the nearest whole value (the gallery's magnet). */
export function magnet(a: number): number {
  const r = Math.round(a);
  return r - (r - a) * 0.4;
}

/** Thumbs are drawn only while the index is inside the gallery. */
export function panelsInRange(index: number, count: number): boolean {
  return index > 0.05 && index < count + 1 - 0.05;
}

export class WorksPanels implements StageLayer {
  readonly group = new Group();
  private geometry = panelGeometry();
  private meshes: PanelMesh[];
  private warmedUp = false;

  constructor(
    private stage: Stage,
    private media: WorksMedia,
  ) {
    this.meshes = Array.from({ length: media.count }, (_, i) => {
      const material = new ShaderMaterial({
        vertexShader: PANEL_VERTEX,
        fragmentShader: PANEL_FRAGMENT,
        uniforms: panelUniforms(media.workTexture(i), media.workAspect(i)),
        transparent: true,
        side: FrontSide,
        depthWrite: false,
      });
      const mesh = new Mesh(this.geometry, material) as PanelMesh;
      mesh.visible = false;
      mesh.userData.workIndex = i;
      return mesh;
    });
    this.group.position.set(0, 0.05, 0);
    this.group.add(...this.meshes);
    stage.thumbsScene.add(this.group);
  }

  update({ works, stage }: FrameContext): void {
    if (!this.warmedUp) {
      // The warm-up frame compiles only what is visible: show every panel once.
      this.warmedUp = true;
      for (const mesh of this.meshes) mesh.visible = true;
      stage.thumbsActive = true;
      return;
    }
    this.layout(works.index, works.velocity);
    stage.thumbsActive = panelsInRange(works.index, this.media.count);
  }

  /** Place the panels for gallery index `c` (1 = first project centred). */
  layout(c: number, velocity: number): void {
    const count = this.media.count;
    const fadeIn = Math.min(1, c * 2);
    const fadeOut = Math.min(1, (count + 1 - c) * 2);
    for (let i = 0; i < this.meshes.length; i++) {
      const mesh = this.meshes[i];
      if (!mesh) continue;
      const a = i + 1 - c;
      const d = Math.abs(a);
      const alpha = (1 - MathUtils.smoothstep(d, 0.8, 2.5)) * fadeIn * fadeOut;
      mesh.visible = alpha > 0.004;
      if (!mesh.visible) continue;
      mesh.position.set(11 * Math.sin(a), -a, 5 * Math.cos(a) - 6);
      mesh.rotation.y = 0.6 * a;
      mesh.scale.setScalar(0.9 + 0.2 * (1 - Math.min(1, d)));
      const u = mesh.material.uniforms;
      u.uAlpha.value = alpha;
      u.uScrollVelocity.value = velocity;
      u.uPhoto.value = this.media.workHasImage(i) ? 1 : 0;
    }
  }

  dispose(): void {
    this.stage.thumbsScene.remove(this.group);
    this.stage.thumbsActive = false;
    this.geometry.dispose();
    for (const mesh of this.meshes) mesh.material.dispose();
  }
}
