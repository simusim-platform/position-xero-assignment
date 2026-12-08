/**
 * Named values that chase a target each frame (frame-rate independent exponential smoothing).
 * `rate` scales the speed: at rate 1 a value covers about 10 × dt of the gap per frame.
 */
interface Chase {
  current: number;
  target: number;
  rate: number;
  velocity: number;
}

export class Lerper {
  private values = new Map<string, Chase>();

  /** Set the target for `name` and return its current (smoothed) value. */
  follow(name: string, target: number, rate = 1): number {
    const v = this.values.get(name);
    if (!v) {
      this.values.set(name, { current: target, target, rate, velocity: 0 });
      return target;
    }
    v.target = target;
    v.rate = rate;
    return v.current;
  }

  get(name: string): number {
    return this.values.get(name)?.current ?? 0;
  }

  /** Remaining gap at the last update; a cheap measure of how fast the value is moving. */
  velocity(name: string): number {
    return this.values.get(name)?.velocity ?? 0;
  }

  update(dt: number): void {
    for (const v of this.values.values()) {
      v.velocity = v.target - v.current;
      v.current += v.velocity * Math.min(1, dt * 10 * v.rate);
    }
  }
}
