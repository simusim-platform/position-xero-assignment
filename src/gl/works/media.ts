/**
 * Works media: one 1024×576 canvas texture per project for the panels and a 64×36 copy of
 * it for the wall's colour glow. Each canvas starts with generated art (seeded, so every
 * load paints the same picture) and is replaced by the project's screenshot if one is set
 * and loads. Spec m7 §4.
 */
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  MirroredRepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { WORKS, rootUrl, type WorkRecord } from '../../content/works';
import type { StageLayer } from '../stage';

export const ART_WIDTH = 1024;
export const ART_HEIGHT = 576;
const GLOW_WIDTH = 64;
const GLOW_HEIGHT = 36;
const ART_ASPECT = ART_WIDTH / ART_HEIGHT;

/** Faces used by the art; it is repainted once they are in (they may load after boot). */
const ART_FACES = ['700 104px Archivo', '400 32px "IBM Plex Mono"'];

/** Seeded linear congruential generator; the call order below fixes the picture. */
export function rng(seed: number): () => number {
  let state = (seed * 2654435761 + 1013904223) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Generated project art: a diagonal gradient in the project palette, eight long stripes
 * (dark and light by turn), twelve white triangles, the name and sub line, and scanlines.
 * `time` only moves stripes and triangles; works art is painted once at time 0.
 */
export function drawWorkArt(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  item: Pick<WorkRecord, 'title' | 'sub' | 'pal'>,
  seed: number,
  time = 0,
): void {
  const [light, mid, dark] = item.pal;
  const random = rng(seed);

  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, light);
  base.addColorStop(0.55, mid);
  base.addColorStop(1, dark);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  for (let f = 0; f < 8; f++) {
    const odd = f % 2 === 1;
    ctx.save();
    ctx.translate(w * random(), h * random());
    ctx.rotate(random() * Math.PI + time * 0.1 * (odd ? 1 : -1));
    ctx.globalAlpha = 0.1 + random() * 0.18;
    ctx.fillStyle = odd ? '#ffffff' : '#000000';
    const band = w * (0.04 + random() * 0.08);
    ctx.fillRect(-w, -band / 2, 2 * w, band);
    ctx.restore();
  }

  for (let f = 0; f < 12; f++) {
    ctx.save();
    const x = w * random() + Math.sin(time * 0.7 + f) * 14;
    const y = h * random() + Math.cos(time * 0.5 + f * 1.7) * 10;
    ctx.translate(x, y);
    ctx.rotate(random() * Math.PI + time * 0.15);
    ctx.globalAlpha = 0.16 + random() * 0.22;
    ctx.fillStyle = '#ffffff';
    const p = 22 + random() * 90;
    ctx.beginPath();
    ctx.moveTo(0, -p / 2);
    ctx.lineTo(p / 2, p / 2);
    ctx.lineTo(-p / 2, p / 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 26;
  ctx.font = `700 ${Math.round(h * 0.18)}px "Archivo", "Helvetica Neue", sans-serif`;
  ctx.fillText(item.title, w / 2, h * 0.52);
  ctx.globalAlpha = 0.85;
  ctx.font = `400 ${Math.round(h * 0.055)}px "IBM Plex Mono", monospace`;
  ctx.fillText(item.sub, w / 2, h * 0.62);
  ctx.restore();

  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.2);
}

interface MediaItem {
  record: WorkRecord;
  seed: number;
  canvas: HTMLCanvasElement;
  glow: HTMLCanvasElement;
  texture: CanvasTexture;
  glowTexture: CanvasTexture;
  hasImage: boolean;
}

function canvasTexture(canvas: HTMLCanvasElement, anisotropy: number): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // Generated art is mirrored past its edges (the panels overscan it); photos clamp.
  texture.wrapS = MirroredRepeatWrapping;
  texture.wrapT = MirroredRepeatWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export class WorksMedia implements StageLayer {
  private items: MediaItem[];
  private disposed = false;

  constructor(records: readonly WorkRecord[] = WORKS) {
    this.items = records.map((record, seed) => {
      const canvas = makeCanvas(ART_WIDTH, ART_HEIGHT);
      const glow = makeCanvas(GLOW_WIDTH, GLOW_HEIGHT);
      const item: MediaItem = {
        record,
        seed,
        canvas,
        glow,
        texture: canvasTexture(canvas, 4),
        glowTexture: canvasTexture(glow, 1),
        hasImage: false,
      };
      this.paintArt(item);
      if (record.img) this.loadImage(item, rootUrl(record.img));
      return item;
    });
    this.repaintWhenFontsLoad();
  }

  get count(): number {
    return this.items.length;
  }

  workTexture(i: number): Texture {
    return this.item(i).texture;
  }

  workBlurTexture(i: number): Texture {
    return this.item(i).glowTexture;
  }

  workAspect(i: number): number {
    return this.items[i] ? ART_ASPECT : 16 / 9;
  }

  workHasImage(i: number): boolean {
    return this.items[i]?.hasImage ?? false;
  }

  /** Works art is static; only service art (M10) will animate here. */
  update(): void {}

  dispose(): void {
    this.disposed = true;
    for (const item of this.items) {
      item.texture.dispose();
      item.glowTexture.dispose();
    }
  }

  private item(i: number): MediaItem {
    const item = this.items[Math.min(Math.max(i, 0), this.items.length - 1)];
    if (!item) throw new Error('works media has no items');
    return item;
  }

  private paintArt(item: MediaItem): void {
    const ctx = item.canvas.getContext('2d');
    if (!ctx) return;
    drawWorkArt(ctx, ART_WIDTH, ART_HEIGHT, item.record, item.seed);
    this.refresh(item);
  }

  /** Copy the full canvas into the small one (the browser's downscale is the blur). */
  private refresh(item: MediaItem): void {
    const glow = item.glow.getContext('2d');
    glow?.clearRect(0, 0, GLOW_WIDTH, GLOW_HEIGHT);
    glow?.drawImage(item.canvas, 0, 0, GLOW_WIDTH, GLOW_HEIGHT);
    item.texture.needsUpdate = true;
    item.glowTexture.needsUpdate = true;
  }

  private loadImage(item: MediaItem, url: string): void {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (this.disposed) return;
      const ctx = item.canvas.getContext('2d');
      if (!ctx) return;
      // Cover-fit, centred.
      const s = Math.max(ART_WIDTH / image.width, ART_HEIGHT / image.height);
      ctx.clearRect(0, 0, ART_WIDTH, ART_HEIGHT);
      ctx.drawImage(
        image,
        (ART_WIDTH - image.width * s) / 2,
        (ART_HEIGHT - image.height * s) / 2,
        image.width * s,
        image.height * s,
      );
      item.texture.wrapS = ClampToEdgeWrapping;
      item.texture.wrapT = ClampToEdgeWrapping;
      item.hasImage = true;
      this.refresh(item);
    };
    image.onerror = () =>
      console.warn('[px] works art failed to load, keeping generated art:', url);
    image.src = url;
  }

  /**
   * The original paints once at boot with whatever faces are loaded by then. We repaint
   * once Archivo and IBM Plex Mono are in, so the art always shows the brand faces.
   */
  private repaintWhenFontsLoad(): void {
    const fonts = document.fonts as FontFaceSet | undefined;
    if (!fonts) return;
    void Promise.allSettled(ART_FACES.map((face) => fonts.load(face)))
      .then(() => {
        if (this.disposed) return;
        for (const item of this.items) if (!item.hasImage) this.paintArt(item);
      })
      .catch(() => undefined);
  }
}
