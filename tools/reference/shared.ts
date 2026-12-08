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
  /** Properties animated by an endless loop: their value is a random phase, not scroll-driven. */
  loopingProps: ProbedProp[];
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
  /** Screenshots taken while the page was still scrolling (e.g. mid-snap). */
  unsettledShots: string[];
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

/** Properties a probe compares. Transform-like animation keys all count as `transform`. */
export type ProbedProp = 'opacity' | 'transform';

type Fingerprint = { scroll: string; props: Record<string, string> };

/** Scroll position + Lenis state, and each probed layer's opacity and transform. */
async function motionFingerprint(page: Page): Promise<Fingerprint> {
  return page.evaluate(
    (selectors) => {
      const lenis = (window as unknown as { lenis?: { isScrolling?: unknown } }).lenis;
      const props: Record<string, string> = {};
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (!el) continue;
        const cs = getComputedStyle(el);
        props[`${sel}|opacity`] = cs.opacity;
        props[`${sel}|transform`] = cs.transform;
      }
      return { scroll: `${window.scrollY}|${String(lenis?.isScrolling ?? false)}`, props };
    },
    PROBED_LAYERS as unknown as string[],
  );
}

export interface SettleResult {
  actualY: number;
  /** Scroll position was still for the whole quiet window. */
  settled: boolean;
  /** Layer properties still changing after scrolling stopped: loops run by CSS, GSAP or rAF. */
  looping: Record<string, ProbedProp[]>;
}

const NUDGE_PX = 40;

/**
 * Moves to `y` the way a person would arrive there: jump to just above it, then a real wheel
 * step. Snap plugins (Lenis Snap listens to wheel/touch input only) and scroll listeners then
 * react exactly as they do for a visitor, on both sites alike. Then waits until the scroll
 * position has been still for `quietMs`, which must be longer than any snap delay (~500 ms).
 * Layer properties still changing after that are reported as looping rather than waited on.
 */
export async function scrollAndSettle(
  page: Page,
  y: number,
  quietMs: number,
  timeoutMs = quietMs + 4000,
): Promise<SettleResult> {
  const nudge = Math.min(NUDGE_PX, Math.max(0, y));
  await page.evaluate((target) => {
    const lenis = (
      window as unknown as {
        lenis?: { scrollTo?: (y: number, o: { immediate: boolean; force: boolean }) => void };
      }
    ).lenis;
    if (typeof lenis?.scrollTo === 'function')
      lenis.scrollTo(target, { immediate: true, force: true });
    else window.scrollTo({ top: target, behavior: 'instant' });
  }, y - nudge);
  if (nudge > 0) {
    const vp = page.viewportSize() ?? { width: 800, height: 600 };
    await page.mouse.move(vp.width / 2, vp.height / 2);
    await page.mouse.wheel(0, nudge);
  }

  const started = Date.now();
  let last = await motionFingerprint(page);
  let scrollQuietSince = Date.now();
  const changedAt: Record<string, number> = {};
  const layersQuiet = (t: number) => Object.values(changedAt).every((at) => t - at >= quietMs);
  while (Date.now() - started < timeoutMs) {
    await sleep(100);
    const now = await motionFingerprint(page);
    const t = Date.now();
    if (now.scroll !== last.scroll) scrollQuietSince = t;
    for (const [key, value] of Object.entries(now.props)) {
      if (last.props[key] !== value) changedAt[key] = t;
    }
    last = now;
    const scrollQuietFor = t - scrollQuietSince;
    // Done when everything is still, or when scrolling has stopped long enough that anything
    // still moving is clearly not easing towards a scroll-driven value.
    if (scrollQuietFor >= quietMs && (layersQuiet(t) || scrollQuietFor >= quietMs + 1000)) break;
  }
  const t = Date.now();
  const settled = t - scrollQuietSince >= quietMs;
  if (!settled) console.warn(`scroll still moving ${timeoutMs} ms after scrolling to ${y}`);
  const looping: Record<string, ProbedProp[]> = {};
  for (const [key, at] of Object.entries(changedAt)) {
    if (t - at >= quietMs) continue;
    const [sel = '', prop] = key.split('|') as [string, ProbedProp];
    (looping[sel] ??= []).push(prop);
  }
  return { actualY: await page.evaluate(() => window.scrollY), settled, looping };
}

export async function sampleLayers(
  page: Page,
): Promise<Pick<ProbeSample, 'activeRail' | 'layers'>> {
  return page.evaluate(
    (selectors) => {
      // No named helpers in here: the bundler would wrap them in a __name() the page lacks.
      const layers: Record<string, LayerSample | null> = {};
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (!el) {
          layers[sel] = null;
          continue;
        }
        const cs = getComputedStyle(el);
        // CSS / Web Animations loops are visible here; GSAP and rAF loops are caught by
        // scrollAndSettle and merged in by the caller.
        const loopingProps = new Set<string>();
        for (const an of el.getAnimations({ subtree: false })) {
          if (an.effect?.getTiming().iterations !== Infinity) continue;
          const frames = (an.effect as KeyframeEffect | null)?.getKeyframes() ?? [];
          for (const frame of frames) {
            for (const key of Object.keys(frame)) {
              if (key === 'opacity') loopingProps.add('opacity');
              if (['transform', 'translate', 'scale', 'rotate'].includes(key))
                loopingProps.add('transform');
            }
          }
        }
        layers[sel] = {
          loopingProps: [...loopingProps] as ProbedProp[],
          opacity: Number(cs.opacity),
          visibility: cs.visibility,
          display: cs.display,
          transform: cs.transform,
        };
      }
      const activeToken = /(^|[-_])(is-)?(active|current)$/;
      const items = [...document.querySelectorAll('.rail__item')];
      const active = items.find(
        (el) =>
          !['', 'false', null].includes(el.getAttribute('aria-current')) ||
          el.querySelector('[aria-current]:not([aria-current="false"]):not([aria-current=""])') !==
            null ||
          [...el.classList].some((c) => activeToken.test(c) && !/inactive/.test(c)),
      );
      return { activeRail: active?.textContent?.trim().replace(/\s+/g, ' ') ?? null, layers };
    },
    PROBED_LAYERS as unknown as string[],
  );
}

/** Adds properties found looping while settling to a sample's layers. */
export function mergeLooping(
  layers: Record<string, LayerSample | null>,
  looping: Record<string, ProbedProp[]>,
): Record<string, LayerSample | null> {
  for (const [sel, props] of Object.entries(looping)) {
    const layer = layers[sel];
    if (layer) layer.loopingProps = [...new Set([...layer.loopingProps, ...props])];
  }
  return layers;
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
