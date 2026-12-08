/**
 * A small animated noise field (64², repeat-wrapped), re-drawn every frame. Four channels of
 * domain-warped simplex noise that the wall patterns and the glass frost sample (spec m5 §3.1).
 */
import { RepeatWrapping, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { FullscreenPass, createTarget } from './pass';
import { SIMPLEX_3D } from './shaders/simplex';

const SIZE = 64;

const NOISE_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uAspect;
varying vec2 vUv;
${SIMPLEX_3D}
void main() {
  vec2 p = vUv * vec2(uAspect, 1.0) - 0.5;
  vec2 q = p * 0.5;
  float slow = uTime * 0.1;
  float warpX = snoise(vec3(q + 1234.0, slow));
  float warpY = snoise(vec3(q + 5678.0, slow + 10.0));
  vec2 w = p * 0.6 + vec2(warpX, warpY) * 0.7;
  vec4 n = vec4(
    snoise(vec3(w + 1.0, slow)),
    snoise(vec3(w + 2.0, slow + 1.0)),
    snoise(vec3(w + 3.0, slow + 2.0)),
    snoise(vec3(p + warpX, uTime * 0.005 + 3.0))
  );
  gl_FragColor = n * 0.5 + 0.5;
}
`;

export class NoiseField {
  private target: WebGLRenderTarget = createTarget({
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
  });
  private pass = new FullscreenPass(NOISE_FRAGMENT, {
    uTime: { value: 0 },
    uAspect: { value: 1 },
  });

  constructor(private renderer: WebGLRenderer) {
    this.target.setSize(SIZE, SIZE);
  }

  get texture() {
    return this.target.texture;
  }

  setAspect(aspect: number): void {
    this.pass.uniforms.uAspect.value = aspect;
  }

  render(time: number): void {
    this.pass.uniforms.uTime.value = time;
    this.pass.render(this.renderer, this.target);
  }

  dispose(): void {
    this.target.dispose();
    this.pass.dispose();
  }
}
