/**
 * CSS-style cubic-bezier easing (x1, y1, x2, y2), solved for x with a few Newton steps.
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const bez = (s: number, a: number, b: number) =>
    3 * s * (1 - s) * (1 - s) * a + 3 * s * s * (1 - s) * b + s * s * s;
  const slope = (s: number, a: number, b: number) =>
    3 * (1 - s) * (1 - s) * a + 6 * s * (1 - s) * (b - a) + 3 * s * s * (1 - b);
  return (t: number) => {
    let s = t;
    for (let i = 0; i < 6; i++) {
      const d = slope(s, x1, x2);
      if (Math.abs(d) < 1e-6) break;
      s = Math.min(1, Math.max(0, s - (bez(s, x1, x2) - t) / d));
    }
    return bez(s, y1, y2);
  };
}
