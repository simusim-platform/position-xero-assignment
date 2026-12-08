import {
  BufferAttribute,
  BufferGeometry,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type IUniform,
  type RenderTargetOptions,
  UnsignedByteType,
  type WebGLRenderer,
} from 'three';
import { FULLSCREEN_VERTEX } from './shaders/common';

/** One triangle that covers the whole screen (cheaper than a quad, no diagonal seam). */
const triangle = new BufferGeometry();
triangle.setAttribute(
  'position',
  new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
);
triangle.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));

export type Uniforms = Record<string, IUniform>;

export class FullscreenPass<U extends Uniforms = Uniforms> {
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly material: ShaderMaterial;

  constructor(
    fragmentShader: string,
    readonly uniforms: U,
  ) {
    this.material = new ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new Mesh(triangle, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null): void {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.material.dispose();
  }
}

/**
 * Whether the device can render into half-float buffers. Set once by the stage; without
 * support the buffers fall back to 8-bit (bloom loses some headroom but nothing breaks).
 */
let halfFloat = true;
export function setHalfFloatSupport(supported: boolean): void {
  halfFloat = supported;
}

/** Half-float (when supported), linearly filtered render target, as all the stage's buffers are. */
export function createTarget(options: RenderTargetOptions = {}): WebGLRenderTarget {
  return new WebGLRenderTarget(1, 1, {
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    type: halfFloat ? HalfFloatType : UnsignedByteType,
    depthBuffer: false,
    ...options,
  });
}
