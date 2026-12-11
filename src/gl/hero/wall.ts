/**
 * The noise wall: square tiles from a random quadtree, bent onto a half cylinder behind the
 * hero. Tiles show one of three animated noise patterns, hard-cut every 1–2 s, with tile
 * blackouts, UV jumps, faint XERO lettering and a dot-matrix finish (spec m5 §4).
 */
import {
  BoxGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { RepeatWrapping } from 'three';
import { FullscreenPass, createTarget } from '../pass';
import { GLSL_CONSTANTS, GLSL_HSV } from '../shaders/common';
import { XERO_SIZE } from '../textures/lettering';
import { CELL_HEIGHT, CELL_WIDTH } from '../textures/works-atlas';
import type { WorksMedia } from '../works/media';

/** A cheap 0–1 random from a 2D seed. */
const HASH_GLSL = /* glsl */ `
float hash(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }
`;

const WALL_VERTEX = /* glsl */ `
${GLSL_CONSTANTS}
${HASH_GLSL}
attribute vec3 instancePosition;
attribute vec2 instanceScale;
attribute vec4 instanceID;
attribute float instanceDepth;

uniform vec3 uScale;
uniform sampler2D uPointerTex;
uniform float uPatternSelect;
uniform float uUVShift;
uniform float uUVShiftPower;
uniform float uUVShiftHash;
uniform float uBlackOut;
uniform float uBlackOutHash;
uniform float uScreenAspectRatio;
uniform float uWorksTitleProgress;
uniform float uScroll;
uniform float uScrollPage;
uniform float uWorks1Aspect;
uniform float uWorks2Aspect;

varying vec2 vUv;
varying vec2 vWorksTitleUv;
varying vec2 vWorksUv1;
varying vec2 vWorksUv2;
varying float vDisplayWorks;
varying vec2 vGlobalUv;
varying vec2 vScreenUv;
varying vec4 vInstanceID;
varying float vSideFace;
varying float vEmitSide;
varying float vPatternSelect;
varying float vBlackOut;

const float CELL_ASPECT = ${(CELL_WIDTH / CELL_HEIGHT).toFixed(4)};

vec2 turn(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return v * mat2(c, s, -s, c);
}

vec2 toScreen(vec3 p) {
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  return clip.xy / clip.w * 0.5 + 0.5;
}

// Cover-fit a screen uv onto art of aspect k: crop its sides on narrow screens, top and
// bottom on wide ones.
vec2 coverFit(vec2 uv, float k) {
  float r = uScreenAspectRatio / k;
  if (r < 1.0) uv.x = (uv.x - 0.5) * r + 0.5;
  else uv.y = (uv.y - 0.5) / r + 0.5;
  return uv;
}

void main() {
  // Tile shape, with a seam that grows with quadtree depth.
  vec3 local = position;
  local.xy *= 1.0 - 0.003 * pow(2.0, instanceDepth);
  local.xy *= instanceScale;

  // The cursor wake under the tile's centre.
  vec2 tileUv = toScreen(instancePosition * uScale);
  vec4 wake = texture2D(uPointerTex, tileUv);
  vPatternSelect = step(0.5, uPatternSelect);

  // Works art switches on tile by tile from the left edge, and fades out at the gallery's end.
  float sweep = smoothstep(0.0, 0.3, -tileUv.x + uScroll * 4.0 * 1.6);
  vDisplayWorks = sweep * (1.0 - smoothstep(0.9, 1.0, uScroll));

  // Bend the unit layout onto a half cylinder of radius S/2 around the origin.
  vec3 p = local + instancePosition;
  float S = uScale.x;
  float R = S * 0.5;
  float theta = p.x * PI;
  vec3 world = vec3(
    R * sin(theta) + p.z * cos(theta),
    p.y * S * 1.5,
    -R * cos(theta) + p.z * sin(theta)
  );
  gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);

  vSideFace = abs(normal.z);
  vEmitSide = length(wake.xy);
  vUv = uv;
  vGlobalUv = instancePosition.xy + 0.5 + (uv - 0.5) * instanceScale;
  vInstanceID = instanceID;

  // Patterns are sampled from the unbent layout at half size, so they read as flat images.
  vScreenUv = toScreen((local + instancePosition) * vec3(S, S, 1.0) * 0.5);

  // Per-tile glitches; the hashes move in five steps so tiles jump together.
  float shiftSeed = floor(uUVShiftHash * 5.0) / 5.0;
  float pick = hash(instanceID.xy + shiftSeed);
  vec2 shift = (vec2(pick, hash(instanceID.xy + shiftSeed + 10.0)) - 0.5) * uUVShiftPower;
  shift *= step(pick, uUVShift);
  vScreenUv += shift;
  float blackSeed = floor(uBlackOutHash * 5.0) / 5.0;
  vBlackOut = step(hash(instanceID.xy + blackSeed), uBlackOut);

  // The WORKS field: the atlas tiled six cells across the screen, tilted a little and
  // drifting sideways with the works-intro progress. Aspect is undone before the tilt.
  vec2 field = vScreenUv - 0.5;
  field.x *= uScreenAspectRatio;
  field = turn(field, -0.05);
  float cellW = uScreenAspectRatio / 6.0;
  float cellH = cellW / CELL_ASPECT;
  field /= vec2(4.0 * cellW, 4.0 * cellH);
  field.x += uWorksTitleProgress * 0.12;
  vWorksTitleUv = field + 0.5;

  // Works art: free of the glitch shift; mid-transition each tile is scattered vertically
  // by its own amount, and the outgoing and incoming art slide apart sideways.
  vec2 scatter = vec2(0.0, hash(instanceID.yz) - 0.5);
  float pg = uScrollPage;
  vec2 art1 = vScreenUv - shift - scatter * pg * pg;
  art1.x -= pg * 0.5;
  vec2 art2 = vScreenUv - shift - scatter * (1.0 - pg) * (1.0 - pg);
  art2.x += (1.0 - pg) * 0.5;
  vWorksUv1 = coverFit(art1, uWorks1Aspect);
  vWorksUv2 = coverFit(art2, uWorks2Aspect);
}
`;

const WALL_FRAGMENT = /* glsl */ `
${HASH_GLSL}
${GLSL_HSV}
uniform sampler2D uPatternCurrent;
uniform sampler2D uPatternNext;
uniform sampler2D uLogoTex;
uniform float uLogoDisplayType;
uniform float uTime;
uniform sampler2D uWorksTitleTex;
uniform float uWorksTitleProgress;
uniform vec2 uScreenResolution;
uniform float uScrollPage;
uniform sampler2D uWorks1Tex;
uniform sampler2D uWorks2Tex;
uniform float uWorks1Loaded;
uniform float uWorks2Loaded;

varying vec2 vUv;
varying vec2 vGlobalUv;
varying vec2 vWorksUv1;
varying vec2 vWorksUv2;
varying float vDisplayWorks;
varying vec2 vScreenUv;
varying vec2 vWorksTitleUv;
varying vec4 vInstanceID;
varying float vSideFace;
varying float vEmitSide;
varying float vPatternSelect;
varying float vBlackOut;

const float LOGO_ASPECT = ${(XERO_SIZE.width / XERO_SIZE.height).toFixed(4)};

vec2 lettering() {
  if (uLogoDisplayType < 0.5) {
    // Two rows across the wall, each wobbling sideways.
    vec2 u = vGlobalUv - 0.5;
    u.y *= LOGO_ASPECT;
    vec2 tile = (u + 0.5) * 2.0;
    tile.x += sin(floor(tile.y) * 3.0 + uTime) * 0.1;
    return fract(tile) * 1.3;
  }
  if (uLogoDisplayType < 1.5) {
    // Rows drifting in opposite directions; the middle row is left empty.
    vec2 u = vGlobalUv - 0.5;
    u.y *= LOGO_ASPECT;
    u = u * 1.1 + 0.5;
    float row = floor(u.y);
    u.x += uTime * 0.05 * sign(row);
    return row == 0.0 ? vec2(0.0) : fract(u);
  }
  // Each tile: the X alone, rising at its own size and speed.
  vec2 u = vUv - 0.5;
  u.x /= LOGO_ASPECT;
  u += 0.5;
  u.y = fract(u.y - uTime * 0.5 * vInstanceID.x);
  u = (u - 0.5) * (1.3 + vInstanceID.z * 5.0) + 0.5;
  u.x -= 0.38;
  if (u.x > 0.23 || u.x < 0.0 || u.y < 0.0 || u.y > 1.0) return vec2(0.0);
  return u;
}

void main() {
  // The WORKS field shows through the middle of the works intro.
  float p = uWorksTitleProgress;
  float bandVis = smoothstep(0.1, 0.3, p) * (1.0 - smoothstep(0.9, 1.0, p));

  vec3 col = mix(
    texture2D(uPatternCurrent, vScreenUv).rgb,
    texture2D(uPatternNext, vScreenUv).rgb,
    vPatternSelect
  );
  col *= 1.0 - 0.5 * bandVis;
  col *= 1.0 - vBlackOut;

  vec2 logoUv = lettering();
  float logo = step(0.5, texture2D(uLogoTex, logoUv).a) * step(0.0, logoUv.y) * step(logoUv.y, 1.0);
  col += logo * 0.2 * (1.0 - bandVis);

  // Works art: the outgoing project (t1) gives way to the incoming one (t2) behind a soft
  // vertical edge that sweeps left to right with the page; grainy, saturation doubled.
  vec2 fragUv = gl_FragCoord.xy / uScreenResolution;
  vec3 t1 = texture2D(uWorks1Tex, vWorksUv1).rgb * uWorks1Loaded;
  vec3 t2 = texture2D(uWorks2Tex, vWorksUv2).rgb * uWorks2Loaded;
  const float b = 0.03;
  float edge = uScrollPage * (1.0 + 2.0 * b) - b;
  vec3 art = mix(t1, t2, smoothstep(fragUv.x - b, fragUv.x + b, edge));
  art *= 0.85;
  art *= mix(1.0, hash(gl_FragCoord.xy / 1000.0), 0.1);
  vec3 hsv = rgb2hsv(art);
  art = hsv2rgb(vec3(hsv.x, hsv.y * 2.0, hsv.z));
  col = mix(col, art, vDisplayWorks);

  col *= smoothstep(1.9, 0.1, length(vUv - 0.5));
  // Added after the tile falloff, so blacked-out tiles keep their words.
  col += texture2D(uWorksTitleTex, vWorksTitleUv).a * bandVis * 0.45;
  float dots = smoothstep(0.5, 0.2, length(fract(vGlobalUv * 414.0) - 0.5));
  col *= mix(dots, 1.0, 0.6) * 0.9;
  col *= smoothstep(0.55, 0.05, length(vGlobalUv - 0.5));

  col *= vSideFace;
  col *= 1.0 + min(vEmitSide * 2.2, 1.4);
  col += (1.0 - vSideFace) * 0.9 * vEmitSide * (0.08 + vDisplayWorks);
  col *= 0.5;
  gl_FragColor = vec4(col, 1.0);
}
`;

const PATTERN_HEAD = /* glsl */ `
uniform sampler2D uNoiseTex;
varying vec2 vUv;
`;

/** The three tile images, with their buffer size as a share of half the canvas. */
const PATTERNS: Array<{ ratio: number; fragment: string }> = [
  {
    // Deep teal and blue clouds.
    ratio: 0.3,
    fragment: `${PATTERN_HEAD}
void main() {
  vec4 n = texture2D(uNoiseTex, vUv);
  gl_FragColor = vec4(
    smoothstep(0.5, 1.0, n.r) * 0.10,
    smoothstep(0.2, 1.0, n.g) * 0.66,
    smoothstep(0.0, 1.0, n.b) * 0.90,
    1.0
  );
}`,
  },
  {
    // Black and white contour bands.
    ratio: 0.8,
    fragment: `${PATTERN_HEAD}
void main() {
  float band = step(0.5, fract(texture2D(uNoiseTex, vUv).a * 9.0));
  gl_FragColor = vec4(vec3(band), 1.0);
}`,
  },
  {
    // Near-black with cyan and orange flares, the brand palette.
    ratio: 0.8,
    fragment: `${PATTERN_HEAD}
void main() {
  vec4 n = texture2D(uNoiseTex, vUv);
  vec3 col = vec3(0.020, 0.027, 0.039);
  col = mix(col, vec3(0.180, 0.902, 1.000), smoothstep(0.42, 0.92, n.a));
  col = mix(col, vec3(1.000, 0.416, 0.122), smoothstep(0.82, 1.0, n.g));
  gl_FragColor = vec4(col, 1.0);
}`,
  },
];

/** Glitch settings for the pattern on show. */
const GLITCH = [
  { blackOut: 0, blackOutRandom: 0, uvShift: 0 },
  { blackOut: 0, blackOutRandom: 0.5, uvShift: 0.5 },
  { blackOut: 0, blackOutRandom: 0.5, uvShift: 0.5 },
];

interface Tile {
  x: number;
  y: number;
  size: number;
  depth: number;
}

/** Split the unit square: cells stop at depth 4, or at depth 3 half the time. */
function quadtree(random: () => number): Tile[] {
  const tiles: Tile[] = [];
  const visit = (x: number, y: number, size: number, depth: number) => {
    if (depth >= 4 || (depth === 3 && random() < 0.5)) {
      tiles.push({ x, y, size, depth });
      return;
    }
    const q = size / 4;
    for (const [dx, dy] of [
      [-q, -q],
      [q, -q],
      [-q, q],
      [q, q],
    ] as const) {
      visit(x + dx, y + dy, size / 2, depth + 1);
    }
  };
  visit(0, 0, 1, 1);
  return tiles;
}

function tileGeometry(tiles: Tile[], random: () => number): InstancedBufferGeometry {
  const box = new BoxGeometry(1, 1, 0.005, 2, 2, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = box.index;
  for (const name of ['position', 'normal', 'uv'] as const) {
    const attribute = box.getAttribute(name);
    geometry.setAttribute(name, attribute);
  }
  const n = tiles.length;
  const position = new Float32Array(n * 3);
  const scale = new Float32Array(n * 2);
  const id = new Float32Array(n * 4);
  const depth = new Float32Array(n);
  tiles.forEach((t, i) => {
    position.set([t.x, t.y, 0], i * 3);
    scale.set([t.size, t.size], i * 2);
    id.set([random(), random(), random(), random()], i * 4);
    depth[i] = t.depth;
  });
  geometry.setAttribute('instancePosition', new InstancedBufferAttribute(position, 3));
  geometry.setAttribute('instanceScale', new InstancedBufferAttribute(scale, 2));
  geometry.setAttribute('instanceID', new InstancedBufferAttribute(id, 4));
  geometry.setAttribute('instanceDepth', new InstancedBufferAttribute(depth, 1));
  geometry.instanceCount = n;
  return geometry;
}

function wallUniforms(
  wake: Texture,
  logo: Texture,
  worksTitle: Texture,
  current: Texture,
  next: Texture,
  works: WorksMedia,
) {
  return {
    uScale: { value: new Vector3(1, 1, 1) },
    uScreenResolution: { value: new Vector2(1, 1) },
    uTime: { value: 0 },
    uPointerTex: { value: wake },
    uPatternCurrent: { value: current },
    uPatternNext: { value: next },
    uPatternSelect: { value: 0 },
    uUVShift: { value: 0 },
    uUVShiftPower: { value: 0 },
    uUVShiftHash: { value: 0 },
    uBlackOut: { value: 0 },
    uBlackOutHash: { value: 0 },
    uLogoTex: { value: logo },
    uLogoDisplayType: { value: 0 },
    uScreenAspectRatio: { value: 1 },
    uWorksTitleTex: { value: worksTitle },
    uWorksTitleProgress: { value: 0 },
    // Works art (spec m7 §6); nothing shows until the gallery sets these.
    uScroll: { value: 0 },
    uScrollPage: { value: 0 },
    uWorks1Tex: { value: works.workTexture(0) },
    uWorks2Tex: { value: works.workTexture(0) },
    uWorks1Loaded: { value: 0 },
    uWorks2Loaded: { value: 0 },
    uWorks1Aspect: { value: 16 / 9 },
    uWorks2Aspect: { value: 16 / 9 },
  };
}

/** A value eased from `from` to `to` with an ease-out cubic, on the stage clock. */
class Tween {
  private from = 0;
  private to = 0;
  private start = 0;
  private duration = 1;
  value = 0;

  set(to: number, duration: number, now: number): void {
    this.from = this.value;
    this.to = to;
    this.start = now;
    this.duration = duration;
  }

  update(now: number): number {
    const s = Math.min(1, (now - this.start) / this.duration);
    this.value = this.from + (this.to - this.from) * (1 - (1 - s) ** 3);
    return this.value;
  }
}

export class NoiseWall {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly uniforms: ReturnType<typeof wallUniforms>;
  private patterns: Array<{ pass: FullscreenPass; target: WebGLRenderTarget; ratio: number }>;
  private current = 2;
  private next = 1;
  private nextPatternAt = 1.5;
  private nextBlackoutAt = 1;
  private nextUvShiftAt = 0.5;
  private selectTimer = 0;
  private warmedUp = false;
  private works: WorksMedia;
  private blackOutHash = new Tween();
  private uvShiftHash = new Tween();
  private uvShiftPower = new Tween();

  constructor(
    private renderer: WebGLRenderer,
    options: {
      noise: Texture;
      logo: Texture;
      worksTitle: Texture;
      wake: Texture;
      works: WorksMedia;
    },
    private random: () => number = Math.random,
  ) {
    this.patterns = PATTERNS.map(({ ratio, fragment }) => {
      const target = createTarget({ wrapS: RepeatWrapping, wrapT: RepeatWrapping });
      return {
        pass: new FullscreenPass(fragment, { uNoiseTex: { value: options.noise } }),
        target,
        ratio,
      };
    });
    this.uniforms = wallUniforms(
      options.wake,
      options.logo,
      options.worksTitle,
      this.patternTexture(this.current),
      this.patternTexture(this.next),
      options.works,
    );
    this.works = options.works;
    const material = new ShaderMaterial({
      vertexShader: WALL_VERTEX,
      fragmentShader: WALL_FRAGMENT,
      transparent: true,
      side: DoubleSide,
      uniforms: this.uniforms,
    });
    this.mesh = new Mesh(tileGeometry(quadtree(random), random), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  private patternTexture(i: number): Texture {
    const pattern = this.patterns[i] ?? this.patterns[0];
    if (!pattern) throw new Error('no wall patterns');
    return pattern.target.texture;
  }

  /** `scale` is the visible width at the origin; the cylinder's diameter matches it. */
  resize(scale: number, pixelWidth: number, pixelHeight: number): void {
    this.uniforms.uScale.value.set(scale, scale, 1);
    this.uniforms.uScreenResolution.value.set(pixelWidth, pixelHeight);
    this.uniforms.uScreenAspectRatio.value = pixelWidth / pixelHeight;
    for (const p of this.patterns) {
      p.target.setSize(
        Math.max(1, Math.round(pixelWidth * 0.5 * p.ratio)),
        Math.max(1, Math.round(pixelHeight * 0.5 * p.ratio)),
      );
    }
  }

  /** Smoothed works-intro progress (0–1): fades the WORKS field in and out. */
  setWorksTitleProgress(value: number): void {
    this.uniforms.uWorksTitleProgress.value = value;
  }

  /**
   * Gallery art: `scroll` is the smoothed gallery progress (0–1), `pageF` the slower page
   * value × (count + 1). Page n shows project n − 1 going out and project n coming in.
   */
  setWorksProgress(scroll: number, pageF: number): void {
    const u = this.uniforms;
    const last = this.works.count - 1;
    const n = Math.floor(pageF);
    const i1 = Math.min(Math.max(n - 1, 0), last);
    const i2 = Math.min(Math.max(n, 0), last);
    u.uScroll.value = scroll;
    u.uScrollPage.value = pageF - n;
    u.uWorks1Tex.value = this.works.workBlurTexture(i1);
    u.uWorks2Tex.value = this.works.workBlurTexture(i2);
    u.uWorks1Loaded.value = n >= 1 ? 1 : 0;
    u.uWorks2Loaded.value = pageF >= 0.001 ? 1 : 0;
    u.uWorks1Aspect.value = this.works.workAspect(i1);
    u.uWorks2Aspect.value = this.works.workAspect(i2);
  }

  setWake(texture: Texture): void {
    this.uniforms.uPointerTex.value = texture;
  }

  update(time: number): void {
    const u = this.uniforms;
    u.uTime.value = time;
    const rand = this.random;

    if (time >= this.nextPatternAt) {
      // Hard cut: what was showing becomes the base, a different pattern goes on top.
      this.current = this.next;
      let next = Math.floor(rand() * 3);
      if (next === this.current) next = (next + 1) % 3;
      this.next = next;
      u.uPatternCurrent.value = this.patternTexture(this.current);
      u.uPatternNext.value = this.patternTexture(this.next);
      u.uPatternSelect.value = 0;
      window.clearTimeout(this.selectTimer);
      this.selectTimer = window.setTimeout(() => (u.uPatternSelect.value = 1), 16);
      this.nextPatternAt = time + 1 + rand();
    }
    const glitch = GLITCH[this.next] ?? GLITCH[0];
    if (glitch && time >= this.nextBlackoutAt) {
      u.uBlackOut.value = glitch.blackOut + rand() * glitch.blackOutRandom;
      this.blackOutHash.set(rand(), 0.3, time);
      u.uLogoDisplayType.value = Math.floor(rand() * 3);
      this.nextBlackoutAt = time + 1 + rand();
    }
    if (glitch && time >= this.nextUvShiftAt) {
      u.uUVShift.value = glitch.uvShift;
      this.uvShiftPower.set(rand(), 0.8, time);
      this.uvShiftHash.set(rand(), 0.3, time);
      this.nextUvShiftAt = time + 0.1 + rand() * 5;
    }
    u.uBlackOutHash.value = this.blackOutHash.update(time);
    u.uUVShiftHash.value = this.uvShiftHash.update(time);
    u.uUVShiftPower.value = this.uvShiftPower.update(time);

    // Both patterns in play are redrawn every frame. The first (warm-up) frame draws all
    // three so every pattern shader is compiled before it is first shown.
    for (let i = 0; i < this.patterns.length; i++) {
      if (this.warmedUp && i !== this.current && i !== this.next) continue;
      const p = this.patterns[i];
      if (p) p.pass.render(this.renderer, p.target);
    }
    this.warmedUp = true;
  }

  dispose(): void {
    window.clearTimeout(this.selectTimer);
    for (const p of this.patterns) {
      p.pass.dispose();
      p.target.dispose();
    }
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
