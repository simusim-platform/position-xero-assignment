/**
 * A painted grey "studio" cube map for the glass X's reflections: bright windows, light
 * panels and dark wedges on six 512² canvases (spec m5 §3.2).
 */
import { CubeTexture, SRGBColorSpace } from 'three';

const S = 512;
type Ctx = CanvasRenderingContext2D;

const grey = (v: number) => `rgb(${v},${v},${v})`;

function flat(c: Ctx, v: number): void {
  c.fillStyle = grey(v);
  c.fillRect(0, 0, S, S);
}

function verticalGradient(c: Ctx, top: number, bottom: number): void {
  const g = c.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, grey(top));
  g.addColorStop(1, grey(bottom));
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
}

function polygon(c: Ctx, fill: string, points: Array<[number, number]>): void {
  c.fillStyle = fill;
  c.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.closePath();
  c.fill();
}

function rect(c: Ctx, fill: string, x: number, y: number, w: number, h: number): void {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
}

/** An octagonal window with a bright centre and a fine mullion grid. */
function windowPane(c: Ctx, cx: number, cy: number, r: number, divisions: number): void {
  c.save();
  c.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (k === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
  c.clip();
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, grey(255));
  g.addColorStop(0.85, grey(235));
  g.addColorStop(1, grey(200));
  c.fillStyle = g;
  c.fillRect(cx - r, cy - r, r * 2, r * 2);
  const cell = (2 * r) / divisions;
  c.strokeStyle = 'rgba(40,40,40,0.55)';
  c.lineWidth = Math.max(1, cell * 0.15);
  c.beginPath();
  for (let i = 0; i <= divisions; i++) {
    const p = -r + i * cell;
    c.moveTo(cx + p, cy - r);
    c.lineTo(cx + p, cy + r);
    c.moveTo(cx - r, cy + p);
    c.lineTo(cx + r, cy + p);
  }
  c.stroke();
  c.restore();
}

function glow(c: Ctx, cx: number, cy: number, r: number): void {
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(240,240,240,0.9)');
  g.addColorStop(1, 'rgba(240,240,240,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.fill();
}

/** One painter per face, in cube order +X, −X, +Y, −Y, +Z, −Z. */
const FACES: Array<(c: Ctx) => void> = [
  (c) => {
    verticalGradient(c, 208, 172);
    polygon(c, grey(24), [
      [S, 0],
      [0.62 * S, 0],
      [S, 0.3 * S],
    ]);
    glow(c, 0.94 * S, 0.48 * S, 18);
    rect(c, grey(150), 0.965 * S, 0, 0.035 * S, S);
  },
  (c) => {
    flat(c, 26);
    rect(c, grey(45), 0.1 * S, 0.45 * S, 0.1 * S, 0.4 * S);
    rect(c, grey(60), 0.3 * S, 0.55 * S, 0.14 * S, 0.3 * S);
    polygon(c, grey(190), [
      [0.35 * S, S],
      [S, S],
      [S, 0.86 * S],
    ]);
    windowPane(c, 0.76 * S, 0.22 * S, 0.19 * S, 12);
  },
  (c) => {
    flat(c, 32);
    c.strokeStyle = 'rgba(20,20,20,0.6)';
    c.lineWidth = 3;
    c.beginPath();
    for (let x0 = -S; x0 <= 2 * S; x0 += 42) {
      c.moveTo(x0, 0);
      c.lineTo(x0 + 0.5 * S, S);
      c.moveTo(x0, S);
      c.lineTo(x0 + 0.5 * S, 0);
    }
    c.stroke();
    glow(c, 0.52 * S, 0.5 * S, 6);
  },
  (c) => {
    verticalGradient(c, 196, 176);
    polygon(c, grey(28), [
      [0, S],
      [0, 0.8 * S],
      [0.18 * S, S],
    ]);
  },
  (c) => {
    verticalGradient(c, 205, 175);
    c.fillStyle = grey(28);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(276, 0);
    c.bezierCurveTo(206, 0.35 * S, 256, 0.7 * S, 236, S);
    c.lineTo(0, S);
    c.closePath();
    c.fill();
    windowPane(c, 0.07 * S, 0.3 * S, 0.13 * S, 10);
    rect(c, grey(205), 0.38 * S, 0.3 * S, 0.1 * S, 0.42 * S);
    glow(c, 0.27 * S, 0.42 * S, 12);
  },
  (c) => {
    flat(c, 40);
    const g = c.createLinearGradient(0, 0, 0.4 * S, 0);
    g.addColorStop(0, grey(200));
    g.addColorStop(1, grey(160));
    c.fillStyle = g;
    c.fillRect(0, 0, 0.36 * S, S);
    rect(c, grey(185), 0, 0.82 * S, S, 0.18 * S);
    rect(c, grey(22), 0.62 * S, 0.55 * S, 0.2 * S, 0.3 * S);
    rect(c, 'rgb(58,40,34)', 0.84 * S, 0.6 * S, 0.13 * S, 0.25 * S);
    windowPane(c, 0.52 * S, 0.16 * S, 0.21 * S, 12);
  },
];

/** Add the same small random offset to R, G and B of every pixel (film grain). */
function grain(c: Ctx): void {
  const image = c.getImageData(0, 0, S, S);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 8;
    d[i] = (d[i] ?? 0) + n;
    d[i + 1] = (d[i + 1] ?? 0) + n;
    d[i + 2] = (d[i + 2] ?? 0) + n;
  }
  c.putImageData(image, 0, 0);
}

export function createStudioEnvMap(): CubeTexture {
  const faces = FACES.map((paint) => {
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      paint(ctx);
      grain(ctx);
    }
    return canvas;
  });
  const texture = new CubeTexture(faces);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
