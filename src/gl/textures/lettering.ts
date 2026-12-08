/**
 * Blocky display lettering drawn on a 2D canvas: the brand X plus a few straight-stroke
 * letters, used as the XERO texture on the hero wall and wordmark (spec m5 §3.3).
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

type Rect = [number, number, number, number];

/** Straight-stroke letter shapes as rectangles in a `w × h` box (y down), stroke `a`. */
function letterRects(letter: string, w: number, h: number, a: number): Rect[] {
  switch (letter) {
    case 'E':
      return [
        [0, 0, a, h],
        [0, 0, w, a],
        [0, (h - a) / 2, 0.82 * w, a],
        [0, h - a, w, a],
      ];
    case 'R':
      return [
        [0, 0, a, h],
        [0, 0, w, a],
        [w - a, 0, a, 0.5 * h],
        [0, 0.5 * h - a / 2, w, a],
      ];
    case 'O':
      return [
        [0, 0, w, a],
        [0, h - a, w, a],
        [0, 0, a, h],
        [w - a, 0, a, h],
      ];
    default:
      return [[0, 0, w, h]];
  }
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
    ctx.beginPath();
    xOutline(w, h).forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(cx + px, cy - py);
      else ctx.lineTo(cx + px, cy - py);
    });
    ctx.closePath();
    ctx.fill();
    return;
  }
  for (const [rx, ry, rw, rh] of letterRects(letter, w, h, stroke)) {
    ctx.fillRect(x + rx, y + ry, rw, rh);
  }
  if (letter === 'R') {
    // The diagonal leg.
    ctx.beginPath();
    ctx.moveTo(x + 0.45 * w, y + 0.5 * h);
    ctx.lineTo(x + 0.45 * w + stroke, y + 0.5 * h);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - stroke, y + h);
    ctx.closePath();
    ctx.fill();
  }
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
  const strokePx = size * stroke;
  const gapPx = size * gap;
  const letters = [...text];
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
