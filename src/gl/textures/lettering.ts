/**
 * Blocky display lettering drawn on a 2D canvas: the brand X plus a few straight-stroke
 * letters, used as the XERO texture on the hero wall and wordmark (spec m5 §3.3) and the
 * SERVICES band on the service scene's ghost wall (spec m10 §7.4).
 */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

/** Relative width of each letter's box (height = 1). Unlisted letters are square. */
const LETTER_WIDTH: Record<string, number> = {
  A: 1.15,
  W: 1.35,
  M: 1.3,
  I: 0.34,
  L: 0.82,
  C: 0.92,
  H: 1,
  E: 0.9,
  O: 1,
  R: 0.95,
  K: 1,
  S: 0.92,
  V: 1.1,
  X: 1.1,
};

/** Arm width of the X as a share of its box, on each axis. */
export const X_ARM = 0.34;

/**
 * The X outline: 16 points clockwise from the top-left corner, centred on the origin, for a
 * box `width × height` with y pointing up. The inner notches sit where the arms cross.
 */
export function xOutline(width: number, height: number): Array<[number, number]> {
  const hw = width / 2;
  const hh = height / 2;
  const ax = X_ARM * width;
  const ay = X_ARM * height;
  const ny = hh - ((hw - ax) / (2 * hw - ax)) * (2 * hh - ay);
  const nx = hw - ((hh - ay) / (2 * hh - ay)) * (2 * hw - ax);
  return [
    [-hw, hh],
    [-hw + ax, hh],
    [0, ny],
    [hw - ax, hh],
    [hw, hh],
    [hw, hh - ay],
    [nx, 0],
    [hw, -hh + ay],
    [hw, -hh],
    [hw - ax, -hh],
    [0, -ny],
    [-hw + ax, -hh],
    [-hw, -hh],
    [-hw, -hh + ay],
    [-nx, 0],
    [-hw, hh - ay],
  ];
}

type Point = [number, number];

const rect = (x: number, y: number, w: number, h: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

/**
 * Straight-stroke letter shapes as filled polygons in a `w × h` box (y down), stroke `a`.
 * Letters without a shape draw nothing.
 */
function letterShapes(letter: string, w: number, h: number, a: number): Point[][] {
  switch (letter) {
    case 'E':
      return [
        rect(0, 0, a, h),
        rect(0, 0, w, a),
        rect(0, (h - a) / 2, 0.82 * w, a),
        rect(0, h - a, w, a),
      ];
    case 'R':
      return [
        rect(0, 0, a, h),
        rect(0, 0, w, a),
        rect(w - a, 0, a, 0.5 * h),
        rect(0, 0.5 * h - a / 2, w, a),
        // The diagonal leg.
        [
          [0.45 * w, 0.5 * h],
          [0.45 * w + a, 0.5 * h],
          [w, h],
          [w - a, h],
        ],
      ];
    case 'O':
      return [rect(0, 0, w, a), rect(0, h - a, w, a), rect(0, 0, a, h), rect(w - a, 0, a, h)];
    case 'W': {
      // Two Vs side by side; the inner strokes meet a quarter of the way down.
      const c = 0.9 * a;
      const meet: Point[] = [
        [0.5 * w + c / 2, 0.25 * h],
        [0.5 * w - c / 2, 0.25 * h],
      ];
      return [
        [
          [0, 0],
          [c, 0],
          [0.3 * w, h],
          [0.3 * w - c, h],
        ],
        [[0.3 * w - c, h], [0.3 * w, h], ...meet],
        [
          [w - c, 0],
          [w, 0],
          [0.7 * w, h],
          [0.7 * w - c, h],
        ],
        [[0.7 * w - c, h], [0.7 * w, h], ...meet],
      ];
    }
    case 'K':
      return [
        rect(0, 0, a, h),
        [
          [a, 0.5 * h],
          [w - a, 0],
          [w, 0],
          [1.6 * a, 0.55 * h],
        ],
        [
          [a, 0.5 * h],
          [1.6 * a, 0.45 * h],
          [w, h],
          [w - a, h],
        ],
      ];
    case 'S':
      return [
        rect(0, 0, w, a),
        rect(0, 0, a, 0.5 * h),
        rect(0, (h - a) / 2, w, a),
        rect(w - a, 0.5 * h, a, 0.5 * h),
        rect(0, h - a, w, a),
      ];
    case 'V':
      // Two strokes from the top corners down to a foot `a` wide at the bottom centre.
      return [
        [
          [0, 0],
          [a, 0],
          [(w + a) / 2, h],
          [(w - a) / 2, h],
        ],
        [
          [w - a, 0],
          [w, 0],
          [(w + a) / 2, h],
          [(w - a) / 2, h],
        ],
      ];
    case 'I':
      return [rect((w - a) / 2, 0, a, h)];
    case 'C':
      return [rect(0, 0, w, a), rect(0, 0, a, h), rect(0, h - a, w, a)];
    default:
      return [];
  }
}

function fillPolygon(ctx: CanvasRenderingContext2D, points: Point[], x: number, y: number): void {
  ctx.beginPath();
  points.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(x + px, y + py);
    else ctx.lineTo(x + px, y + py);
  });
  ctx.closePath();
  ctx.fill();
}

function drawLetter(
  ctx: CanvasRenderingContext2D,
  letter: string,
  x: number,
  y: number,
  w: number,
  h: number,
  stroke: number,
): void {
  if (letter === 'X') {
    // Canvas y runs down, the outline's runs up: flip while tracing.
    const cx = x + w / 2;
    const cy = y + h / 2;
    fillPolygon(
      ctx,
      xOutline(w, h).map(([px, py]) => [px, -py]),
      cx,
      cy,
    );
    return;
  }
  for (const shape of letterShapes(letter, w, h, stroke)) fillPolygon(ctx, shape, x, y);
}

export interface LetteringOptions {
  /** Stroke width as a share of the letter height. */
  stroke?: number;
  /** Space between letters as a share of the letter height. */
  gap?: number;
}

/** Draw `text` in white blocky letters `size` px tall, centred on a transparent canvas. */
export function drawLettering(
  text: string,
  width: number,
  height: number,
  size: number,
  { stroke = 0.24, gap = 0.16 }: LetteringOptions = {},
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#ffffff';
  const letters = [...text];
  const em = letters.reduce((sum, l) => sum + (LETTER_WIDTH[l] ?? 1), 0);
  // Shrink a word that would not fit across the canvas (SERVICES at 148 px), never grow one.
  size = Math.min(size, width / (em + gap * (letters.length - 1)));
  const strokePx = size * stroke;
  const gapPx = size * gap;
  const widths = letters.map((l) => size * (LETTER_WIDTH[l] ?? 1));
  const total = widths.reduce((sum, w) => sum + w, 0) + gapPx * (letters.length - 1);
  let x = (width - total) / 2;
  const y = (height - size) / 2;
  letters.forEach((letter, i) => {
    const w = widths[i] ?? size;
    drawLetter(ctx, letter, x, y, w, size, strokePx);
    x += w + gapPx;
  });
  return canvas;
}

/** Canvas → repeat-wrapped sRGB texture, as the lettering textures are sampled tiled. */
export function letteringTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

/** Size of the XERO wordmark canvas (px). */
export const XERO_SIZE = { width: 1204, height: 250 } as const;

export function createXeroTexture(): CanvasTexture {
  return letteringTexture(
    drawLettering('XERO', XERO_SIZE.width, XERO_SIZE.height, 190, { stroke: 0.22, gap: 0.2 }),
  );
}

/** Size of the SERVICES band canvas (px). */
export const SERVICES_SIZE = { width: 1074, height: 192 } as const;

export function createServicesTexture(): CanvasTexture {
  return letteringTexture(
    drawLettering('SERVICES', SERVICES_SIZE.width, SERVICES_SIZE.height, 148, {
      stroke: 0.24,
      gap: 0.12,
    }),
  );
}
