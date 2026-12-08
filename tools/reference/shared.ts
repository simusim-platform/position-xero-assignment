import { devices, type Page } from '@playwright/test';

/**
 * Viewports every fidelity check runs at (see docs/PLAN.md §4.2). Touch viewports reuse a real
 * device's user agent so UA-based mobile detection on either site behaves like a real phone.
 */
export const VIEWPORTS = {
  'desktop-1440': { width: 1440, height: 900, device: null },
  'laptop-1024': { width: 1024, height: 768, device: null },
  'tablet-768': { width: 768, height: 1024, device: 'iPad Mini' },
  'phone-390': { width: 390, height: 844, device: 'iPhone 13' },
  'phone-375': { width: 375, height: 812, device: 'iPhone X' },
} as const;

export type ViewportName = keyof typeof VIEWPORTS;

export function contextOptionsFor(name: ViewportName) {
  const vp = VIEWPORTS[name];
  const base = vp.device ? devices[vp.device] : undefined;
  return {
    ...(base ?? {}),
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference' as const,
  };
}

/** Progress points inside each runway that get a screenshot. */
export const SCREENSHOT_CHECKPOINTS = [0, 0.25, 0.5, 0.75, 1] as const;

/** Motion probes sample every 5 % of a runway: 21 points, keyed by integer percent. */
export const PROBE_POINTS = Array.from({ length: 21 }, (_, i) => i * 5);

/**
 * Fixed layers whose computed style is sampled by motion probes. The rebuild keeps the same
 * class names on purpose so both sites can be probed by the same script.
 */
export const PROBED_LAYERS = [
  '#loading',
  '.header',
  '.rail',
  '.kv-intro',
  '.news-hud',
  '.scroll-hint',
  '.hero-layer',
  '.stakes-layer',
  '.works-layer',
  '.mv--mission',
  '.calc',
  '.mv--vision',
  '.service-layer',
  '.cognexa',
  '.binary-trail',
] as const;

export interface RunwayInfo {
  name: string;
  top: number;
  height: number;
  /** Height expressed in viewport heights (height / innerHeight). */
  vh: number;
}

export interface LayerSample {
  opacity: number;
  visibility: string;
  display: string;
  transform: string;
  /** Runs an infinite animation, so opacity/transform are a random phase, not scroll-driven. */
  looping: boolean;
}

export interface ProbeSample {
  runway: string;
  /** Integer percent through the runway (0–100). */
  percent: number;
  requestedY: number;
  actualY: number;
  /** False when the page was still moving when the settle timeout hit. */
  settled: boolean;
  activeRail: string | null;
  layers: Record<string, LayerSample | null>;
}

export interface CaptureMeta {
  url: string;
  viewport: ViewportName;
  innerHeight: number;
  documentHeight: number;
  runways: RunwayInfo[];
  screenshots: boolean;
  settleMs: number;
  hideCanvas: boolean;
  capturedAt: string;
}

export interface ProbeFile {
  url: string;
  viewport: ViewportName;
  samples: ProbeSample[];
}

/**
 * Minimum quiet time before a sample counts as settled. Must exceed the original's snap delay
 * (Lenis/ScrollTrigger snap fires ~500 ms after scrolling stops) plus a margin.
 */
export const MIN_SETTLE_MS = 800;

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits for load, fonts and the intro loader to be gone (or absent). */
export async function waitForReady(page: Page, timeout = 25_000): Promise<void> {
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForFunction(
    () => {
      const el = document.getElementById('loading');
      if (!el) return true;
      const cs = getComputedStyle(el);
      return cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0;
    },
    undefined,
    { timeout },
  );
}

export async function listRunways(page: Page): Promise<RunwayInfo[]> {
  const runways = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('section[class*="runway--"]')].map((el) => {
      const modifiers = [...el.classList].filter((c) => c.startsWith('runway--'));
      const rect = el.getBoundingClientRect();
      return {
        name: (modifiers[0] ?? 'runway--unknown').replace('runway--', ''),
        top: Math.round(rect.top + window.scrollY),
        height: Math.round(rect.height),
        vh: rect.height / window.innerHeight,
      };
    }),
  );
  const seen = new Map<string, number>();
  return runways.map((rw) => {
    const n = seen.get(rw.name) ?? 0;
    seen.set(rw.name, n + 1);
    if (n > 0) console.warn(`duplicate runway name "${rw.name}", renaming to ${rw.name}-${n}`);
    return n > 0 ? { ...rw, name: `${rw.name}-${n}` } : rw;
  });
}

/**
 * What can still be moving after a scroll. `scroll` covers position and Lenis; `layers` covers
 * scroll-driven (e.g. scrubbed) styles of probed layers, skipping layers that run an infinite
 * animation (a pulsing hint never stops, and the original can't be told to stop it).
 */
async function motionFingerprint(page: Page): Promise<{ scroll: string; layers: string }> {
  return page.evaluate(
    (selectors) => {
      const lenis = (window as unknown as { lenis?: { isScrolling?: unknown } }).lenis;
      const scroll = `${window.scrollY}|${String(lenis?.isScrolling ?? false)}`;
      const parts: string[] = [];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (!el) continue;
        const infinite = el
          .getAnimations({ subtree: false })
          .some((a) => a.effect?.getTiming().iterations === Infinity);
        if (infinite) continue;
        const cs = getComputedStyle(el);
        parts.push(`${cs.opacity}|${cs.transform}`);
      }
      return { scroll, layers: parts.join(';') };
    },
    PROBED_LAYERS as unknown as string[],
  );
}

/**
 * Jumps to `y` and waits until scroll position, Lenis and every probed layer have been unchanged
 * for `quietMs`. The quiet window must be longer than any snap delay (Lenis snap ≈ 500 ms after
 * scroll end) so a snapping page gets the chance to snap before we sample.
 */
export async function scrollAndSettle(
  page: Page,
  y: number,
  quietMs: number,
  timeoutMs = quietMs + 3000,
): Promise<{ actualY: number; settled: boolean }> {
  await page.evaluate((target) => {
    const lenis = (
      window as unknown as {
        lenis?: { scrollTo?: (y: number, o: { immediate: boolean; force: boolean }) => void };
      }
    ).lenis;
    if (typeof lenis?.scrollTo === 'function')
      lenis.scrollTo(target, { immediate: true, force: true });
    else window.scrollTo({ top: target, behavior: 'instant' });
  }, y);
  const started = Date.now();
  let last = await motionFingerprint(page);
  let scrollQuietSince = Date.now();
  let layersQuietSince = Date.now();
  while (Date.now() - started < timeoutMs) {
    await sleep(100);
    const now = await motionFingerprint(page);
    if (now.scroll !== last.scroll) scrollQuietSince = Date.now();
    if (now.layers !== last.layers) layersQuietSince = Date.now();
    last = now;
    const t = Date.now();
    if (t - scrollQuietSince >= quietMs && t - layersQuietSince >= quietMs) break;
  }
  // Scroll position must be stable (that is what catches snapping). Layers still easing after
  // the timeout are sampled as they are; the reference is captured the same way.
  const settled = Date.now() - scrollQuietSince >= quietMs;
  if (!settled) console.warn(`scroll still moving ${timeoutMs} ms after scrolling to ${y}`);
  return { actualY: await page.evaluate(() => window.scrollY), settled };
}

export async function sampleLayers(
  page: Page,
): Promise<Pick<ProbeSample, 'activeRail' | 'layers'>> {
  return page.evaluate(
    (selectors) => {
      const layers: Record<string, LayerSample | null> = {};
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (!el) {
          layers[sel] = null;
          continue;
        }
        const cs = getComputedStyle(el);
        layers[sel] = {
          looping: el
            .getAnimations({ subtree: false })
            .some((an) => an.effect?.getTiming().iterations === Infinity),
          opacity: Number(cs.opacity),
          visibility: cs.visibility,
          display: cs.display,
          transform: cs.transform,
        };
      }
      // No named helpers in here: the bundler would wrap them in a __name() the page lacks.
      const activeToken = /(^|[-_])(is-)?(active|current)$/;
      const items = [...document.querySelectorAll('.rail__item')];
      const active = items.find(
        (el) =>
          !['', 'false', null].includes(el.getAttribute('aria-current')) ||
          el.querySelector('[aria-current]:not([aria-current="false"])') !== null ||
          [...el.classList].some((c) => activeToken.test(c) && !/inactive/.test(c)),
      );
      return { activeRail: active?.textContent?.trim().replace(/\s+/g, ' ') ?? null, layers };
    },
    PROBED_LAYERS as unknown as string[],
  );
}

export function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key?.startsWith('--')) {
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        out[key.slice(2)] = next;
        i++;
      } else {
        out[key.slice(2)] = 'true';
      }
    }
  }
  return out;
}

export function positiveNumber(
  value: string | undefined,
  fallback: number,
  name: string,
  min = Number.MIN_VALUE,
): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min) throw new Error(`--${name} must be a number ≥ ${min}`);
  return n;
}
