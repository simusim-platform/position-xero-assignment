/**
 * Cursor wake: a small velocity field (128²) that the pointer pushes into and that fades
 * over time. Scenes offset their texture lookups by it, so the image ripples behind the cursor.
 */
import { RepeatWrapping, Vector2, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { FullscreenPass, createTarget } from './pass';
import { WAKE_FRAGMENT } from './shaders/composite';

const SIZE = 128;

export class CursorWake {
  private read: WebGLRenderTarget;
  private write: WebGLRenderTarget;
  private pass = new FullscreenPass(WAKE_FRAGMENT, {
    uPrev: { value: null as unknown },
    uPointer: { value: new Vector2(0.5, 0.5) },
    uVelocity: { value: new Vector2() },
    uAspect: { value: 1 },
  });
  private pointer = new Vector2(0.5, 0.5);
  private last = new Vector2(0.5, 0.5);

  constructor(private renderer: WebGLRenderer) {
    const make = () => {
      const t = createTarget({ wrapS: RepeatWrapping, wrapT: RepeatWrapping });
      t.setSize(SIZE, SIZE);
      return t;
    };
    this.read = make();
    this.write = make();
  }

  /** The latest field. */
  get texture() {
    return this.read.texture;
  }

  /** Pointer position in 0–1 (y up). */
  setPointer(x: number, y: number): void {
    this.pointer.set(x, y);
  }

  setAspect(aspect: number): void {
    this.pass.uniforms.uAspect.value = aspect;
  }

  update(): void {
    const u = this.pass.uniforms;
    (u.uPointer.value as Vector2).copy(this.pointer);
    (u.uVelocity.value as Vector2).subVectors(this.pointer, this.last);
    this.last.copy(this.pointer);
    u.uPrev.value = this.read.texture;
    const previous = this.renderer.getRenderTarget();
    this.pass.render(this.renderer, this.write);
    this.renderer.setRenderTarget(previous);
    [this.read, this.write] = [this.write, this.read];
  }

  dispose(): void {
    this.read.dispose();
    this.write.dispose();
    this.pass.dispose();
  }
}
