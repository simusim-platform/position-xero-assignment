/**
 * The XERO wordmark: a flat plane behind the X, drawn over-bright so the bloom picks it up.
 * It ignores depth, so it shows in front of the wall although it sits further back. Spec m5 §7.
 */
import { Mesh, PlaneGeometry, ShaderMaterial, type Texture } from 'three';
import { XERO_SIZE } from '../textures/lettering';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uTex;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(vec3(1.5), texture2D(uTex, vUv).a * uAlpha);
}
`;

/** Plane width in world units, and its depth. */
export const WORDMARK_WIDTH = 28;
export const WORDMARK_Z = -15;

export class Wordmark {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private uniforms;

  constructor(texture: Texture) {
    this.uniforms = { uTex: { value: texture }, uAlpha: { value: 1 } };
    this.mesh = new Mesh(
      new PlaneGeometry(WORDMARK_WIDTH, WORDMARK_WIDTH * (XERO_SIZE.height / XERO_SIZE.width)),
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: this.uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.position.set(0, 1, WORDMARK_Z);
    this.mesh.renderOrder = -900;
  }

  set alpha(value: number) {
    this.uniforms.uAlpha.value = value;
  }

  /**
   * On portrait screens shrink the plane to 92 % of the visible width at its depth, for the
   * camera as it sits on the first screen (z 9.5, field of view narrowed by 4°).
   */
  fit(aspect: number, baseFov: number): void {
    if (aspect >= 1) {
      this.mesh.scale.setScalar(1);
      return;
    }
    const distance = 9.5 - WORDMARK_Z;
    const halfWidth = distance * Math.tan((((baseFov - 4) / 2) * Math.PI) / 180) * aspect;
    this.mesh.scale.setScalar(Math.min(1, (halfWidth * 2 * 0.92) / WORDMARK_WIDTH));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
