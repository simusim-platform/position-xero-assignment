/**
 * Construction-drawing geometry for the loader, in units of the drawing square (0–1).
 * The square is 1.25 × the canvas's shorter side, centred, so it overflows the screen.
 * Values measured from the original loader (docs/spec/m3-loader.md).
 */

export const ARM_TOP = 0.2625;
export const LEFT = { x: 0.2937, y: 0.6194 };
export const RIGHT = { x: 0.7063, y: 0.6194 };
export const GUIDE_ROWS = [ARM_TOP, 0.3837, 0.441, 0.4983, LEFT.y, 0.629];

/** Centre of the circles and diagonals: horizontally centred, just below the X's middle. */
export const CENTER = { x: 0.5, y: (ARM_TOP + LEFT.y) / 2 + 0.02 };
export const OUTER_RADIUS = 0.2386;
export const INNER_RADIUS = 0.1186;
export const DIAGONAL_HALF = 0.24;
/** The X's arm lines are extended this many times their length past each end. */
export const ARM_EXTEND = 1.9;
/** The X's arms are drawn as three parallel strokes this far apart. */
export const ARM_SPACING = 0.008;

/**
 * Outline of the X mark (the logo), as a closed path centred at (0.5, 0.441), plus its
 * short crossbar. Width spans the two vertical guides; height is 0.8687 × width.
 */
export function logoOutline(): { outline: Array<[number, number]>; bar: Array<[number, number]> } {
  const width = RIGHT.x - LEFT.x;
  const height = width * 0.8687;
  const cx = 0.5;
  const cy = 0.441;
  const hw = width / 2;
  const hh = height / 2;
  const footW = 0.34 * width;
  const footH = 0.34 * height;
  // Where the inner edges of the two strokes meet on the vertical and horizontal axes.
  const notchY = hh - ((hw - footW) / (2 * hw - footW)) * (2 * hh - footH);
  const notchX = hw - ((hh - footH) / (2 * hh - footH)) * (2 * hw - footW);
  const p = (x: number, y: number): [number, number] => [cx + x, cy - y];
  return {
    outline: [
      p(-hw, hh),
      p(-hw + footW, hh),
      p(0, notchY),
      p(hw - footW, hh),
      p(hw, hh),
      p(hw, hh - footH),
      p(notchX, 0),
      p(hw, -hh + footH),
      p(hw, -hh),
      p(hw - footW, -hh),
      p(0, -notchY),
      p(-hw + footW, -hh),
      p(-hw, -hh),
      p(-hw, -hh + footH),
      p(-notchX, 0),
      p(-hw, hh - footH),
      p(-hw, hh),
    ],
    bar: [p(-notchX * 0.55, 0), p(notchX * 0.55, 0)],
  };
}
