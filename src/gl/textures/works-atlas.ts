/**
 * The WORKS atlas: "WORKS" set sixteen ways (weights, tracking, outlines, stretches and the
 * blocky lettering) in a 4 × 4 grid. The wall tiles it into a field of words behind the
 * spinning X during the works intro. Spec m6 §3.
 */
import type { CanvasTexture } from 'three';
import { drawLettering, letteringTexture } from './lettering';

const WORD = 'WORKS';
export const ATLAS_COLUMNS = 4;
export const ATLAS_ROWS = 4;
export const CELL_WIDTH = 512;
export const CELL_HEIGHT = 176;

const ARCHIVO = 'Archivo, Arial, sans-serif';
const INTER = 'Inter, Arial, sans-serif';
const PLEX = '"IBM Plex Mono", monospace';

interface TextStyle {
  family: string;
  weight: number;
  /** Letter spacing in em. */
  track: number;
  alpha: number;
  outline?: boolean;
  scaleX?: number;
}
type CellStyle = TextStyle | { blocky: true; alpha: number };

/** Cell styles, left to right, top to bottom. */
const STYLES: CellStyle[] = [
  { family: ARCHIVO, weight: 700, track: 0.03, alpha: 1 },
  { family: PLEX, weight: 400, track: 0.26, alpha: 0.72 },
  { blocky: true, alpha: 0.92 },
  { family: INTER, weight: 200, track: 0.16, alpha: 0.58 },
  { family: ARCHIVO, weight: 600, track: 0.02, alpha: 0.66, outline: true },
  { family: INTER, weight: 500, track: 0.34, alpha: 0.8 },
  { family: PLEX, weight: 300, track: 0.14, alpha: 0.52, outline: true },
  { family: ARCHIVO, weight: 700, track: 0, alpha: 0.88, scaleX: 0.6 },
  { family: PLEX, weight: 400, track: 0.08, alpha: 0.95 },
  { blocky: true, alpha: 0.6 },
  { family: INTER, weight: 600, track: 0.05, alpha: 0.74, outline: true },
  { family: ARCHIVO, weight: 700, track: 0.18, alpha: 0.62, scaleX: 1.25 },
  { family: INTER, weight: 300, track: 0.42, alpha: 0.55 },
  { family: ARCHIVO, weight: 700, track: 0.01, alpha: 0.7, outline: true },
  { family: PLEX, weight: 400, track: 0.2, alpha: 0.85, scaleX: 0.75 },
  { blocky: true, alpha: 0.78 },
];

/** Faces the atlas needs; it is redrawn once they have loaded. */
const FACES = [
  '700 100px Archivo',
  '600 100px Archivo',
  '400 100px "IBM Plex Mono"',
  '300 100px "IBM Plex Mono"',
  '200 100px Inter',
  '300 100px Inter',
  '500 100px Inter',
  '600 100px Inter',
];

function drawCell(ctx: CanvasRenderingContext2D, style: CellStyle, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = style.alpha;
  if ('blocky' in style) {
    // Drawn on its own cell-sized canvas, so letters that overflow are cut at the cell edge.
    const word = drawLettering(WORD, CELL_WIDTH, CELL_HEIGHT, CELL_HEIGHT * 0.52, {
      stroke: 0.2,
      gap: 0.16,
    });
    ctx.drawImage(word, 0, 0);
    ctx.restore();
    return;
  }
  const size = CELL_HEIGHT * 0.54;
  ctx.font = `${style.weight} ${Math.round(size)}px ${style.family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Canvas tracking also pads after the last letter, nudging the word left; kept on purpose.
  ctx.letterSpacing = `${style.track * size}px`;
  ctx.translate(CELL_WIDTH / 2, CELL_HEIGHT / 2);
  if (style.scaleX) ctx.scale(style.scaleX, 1);
  if (style.outline) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, size * 0.045);
    ctx.strokeText(WORD, 0, 0);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillText(WORD, 0, 0);
  }
  ctx.restore();
}

/** Paint all sixteen cells (no clipping: wide words spill into their neighbours). */
export function drawWorksAtlas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  STYLES.forEach((style, i) => {
    const col = i % ATLAS_COLUMNS;
    const row = Math.floor(i / ATLAS_COLUMNS);
    drawCell(ctx, style, col * CELL_WIDTH, row * CELL_HEIGHT);
  });
}

export function createWorksAtlas(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CELL_WIDTH * ATLAS_COLUMNS;
  canvas.height = CELL_HEIGHT * ATLAS_ROWS;
  drawWorksAtlas(canvas);
  const texture = letteringTexture(canvas);
  const fonts = document.fonts as FontFaceSet | undefined;
  if (fonts) {
    void Promise.allSettled(FACES.map((face) => fonts.load(face, WORD)))
      .then(() => fonts.ready)
      .then(() => {
        drawWorksAtlas(canvas);
        texture.needsUpdate = true;
      })
      .catch(() => undefined);
  }
  return texture;
}
