/** Named values tweened over a fixed duration with an easing curve. */

export type Ease = (t: number) => number;

/** S-curve built from tanh, normalised to pass through (0,0) and (1,1). Higher k = steeper. */
export function sigmoidEase(k = 6): Ease {
  const scale = (1 + Math.exp(-k)) / (1 - Math.exp(-k));
  return (t) => {
    const x = 2 * t - 1;
    return (((1 - Math.exp(-k * x)) / (1 + Math.exp(-k * x))) * scale + 1) / 2;
  };
}

export const easeOutCubic: Ease = (t) => 1 - Math.pow(1 - t, 3);

interface Tween {
  value: number;
  from: number;
  to: number;
  t: number;
  duration: number;
  ease: Ease;
  done: (() => void) | null;
}

export class Animator {
  private tweens = new Map<string, Tween>();

  register(name: string, value = 0): void {
    this.tweens.set(name, {
      value,
      from: value,
      to: value,
      t: 1,
      duration: 1,
      ease: sigmoidEase(),
      done: null,
    });
  }

  /** Tween `name` to `to` over `seconds`; resolves when it arrives. */
  animate(name: string, to: number, seconds = 1, ease: Ease = sigmoidEase()): Promise<void> {
    const tw = this.tweens.get(name);
    if (!tw) throw new Error(`Animator: unknown value "${name}"`);
    tw.done?.();
    tw.from = tw.value;
    tw.to = to;
    tw.duration = Math.max(seconds, 1e-6);
    tw.t = 0;
    tw.ease = ease;
    return new Promise((resolve) => (tw.done = resolve));
  }

  get(name: string): number {
    return this.tweens.get(name)?.value ?? 0;
  }

  update(dt: number): void {
    for (const tw of this.tweens.values()) {
      if (tw.t >= 1) continue;
      tw.t = Math.min(1, tw.t + dt / tw.duration);
      tw.value = tw.from + (tw.to - tw.from) * tw.ease(tw.t);
      if (tw.t >= 1 && tw.done) {
        tw.done();
        tw.done = null;
      }
    }
  }
}
