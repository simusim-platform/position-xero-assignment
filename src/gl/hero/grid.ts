/**
 * A fine line grid with small "+" marks, bent onto the same half cylinder as the wall (the
 * hero's tunnel) or laid flat (the light scenes). Spec m5 §5.
 */
import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { GLSL_CONSTANTS } from '../shaders/common';

const GRID_VERTEX = /* glsl */ `
${GLSL_CONSTANTS}
uniform vec3 uScale;
uniform float uCylinder;
varying vec2 vUv;
void main() {
  vUv = uv;
  float S = uScale.x;
  float theta = position.x * PI;
  vec3 p = uCylinder > 0.5
    // Just inside the wall, so the lines never z-fight with the tiles.
    ? vec3(sin(theta) * 0.5 * S, position.y * S * 1.5, -cos(theta) * 0.5 * S) * 0.985
    : vec3(position.x * S, position.y * S, 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const GRID_HEAD = /* glsl */ `
uniform vec2 uGrid;
uniform float uScroll;
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vUv;
`;

const LINES_FRAGMENT = /* glsl */ `
${GRID_HEAD}
void main() {
  vec2 g = vUv * uGrid;
  g.y -= uScroll * 1.5;
  vec2 d = abs(fract(g) - 0.5);
  float line = max(smoothstep(0.46, 0.5, d.x), smoothstep(0.46, 0.5, d.y));
  gl_FragColor = vec4(uColor, uAlpha * line * 0.2);
}
`;

const CROSSES_FRAGMENT = /* glsl */ `
${GRID_HEAD}
void main() {
  vec2 p = fract(vUv * 9.0 + vec2(0.0, uScroll * 0.1)) - 0.5;
  float across = smoothstep(0.003, 0.0015, abs(p.y)) * step(abs(p.x), 0.028);
  float down = smoothstep(0.003, 0.0015, abs(p.x)) * step(abs(p.y), 0.028);
  gl_FragColor = vec4(uColor, max(across, down) * 0.3);
}
`;

export interface GridOptions {
  /** Dark lines (light scenes) or white (hero). */
  dark: boolean;
  /** Bend onto the half cylinder. */
  cylinder: boolean;
}

export class GridTunnel {
  readonly group = new Group();
  private uniforms;
  private materials: ShaderMaterial[] = [];

  constructor({ dark, cylinder }: GridOptions) {
    this.uniforms = {
      uScale: { value: new Vector3(1, 1, 1) },
      uCylinder: { value: cylinder ? 1 : 0 },
      uGrid: { value: new Vector2(64, 64) },
      uScroll: { value: 0 },
      uColor: { value: dark ? new Color(0, 0, 0) : new Color(1, 1, 1) },
      uAlpha: { value: dark ? 0.1 : 0.5 },
    };
    const parts: Array<[PlaneGeometry, string, number]> = [
      [new PlaneGeometry(1, 1, 64, 64), LINES_FRAGMENT, -999],
      [new PlaneGeometry(1, 1, 8, 8), CROSSES_FRAGMENT, -998],
    ];
    for (const [geometry, fragmentShader, order] of parts) {
      const material = new ShaderMaterial({
        vertexShader: GRID_VERTEX,
        fragmentShader,
        uniforms: this.uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: DoubleSide,
      });
      this.materials.push(material);
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.group.add(mesh);
    }
  }

  resize(scale: number): void {
    this.uniforms.uScale.value.set(scale, scale, 1);
  }

  /** Line cells across and down (64 × 64 unless set; the crosses stay 9 × 9). */
  setGrid(x: number, y: number): void {
    this.uniforms.uGrid.value.set(x, y);
  }

  setScroll(value: number): void {
    this.uniforms.uScroll.value = value;
  }

  dispose(): void {
    for (const child of this.group.children) {
      if (child instanceof Mesh) child.geometry.dispose();
    }
    for (const m of this.materials) m.dispose();
  }
}
