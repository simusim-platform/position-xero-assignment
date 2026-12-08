import type { Page } from '@playwright/test';

/** Viewports every fidelity check runs at (see docs/PLAN.md §4.2). */
export const VIEWPORTS = {
  'desktop-1440': { width: 1440, height: 900, isMobile: false },
  'laptop-1024': { width: 1024, height: 768, isMobile: false },
  'tablet-768': { width: 768, height: 1024, isMobile: true },
  'phone-390': { width: 390, height: 844, isMobile: true },
} as const;

export type ViewportName = keyof typeof VIEWPORTS;

/** Progress points inside each runway that get a screenshot. */
export const SCREENSHOT_CHECKPOINTS = [0, 0.25, 0.5, 0.75, 1] as const;

/** Progress step used by motion probes (every 5 % of a runway). */
export const PROBE_STEP = 0.05;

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
}

export interface LayerSample {
  opacity: number;
  visibility: string;
  display: string;
  transform: string;
}

export interface ProbeSample {
  runway: string;
  progress: number;
  requestedY: number;
  actualY: number;
  activeRail: string | null;
  layers: Record<string, LayerSample | null>;
}

export interface ProbeFile {
  url: string;
  viewport: ViewportName;
  documentHeight: number;
  runways: RunwayInfo[];
  samples: ProbeSample[];
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until the intro loader is gone (or absent). */
export async function waitForLoader(page: Page, timeout = 20_000): Promise<void> {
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
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('section.runway')].map((el) => {
      const modifier = [...el.classList].find((c) => c.startsWith('runway--')) ?? 'runway--unknown';
      const rect = el.getBoundingClientRect();
      return {
        name: modifier.replace('runway--', ''),
        top: Math.round(rect.top + window.scrollY),
        height: Math.round(rect.height),
      };
    }),
  );
}

/** Scrolls to an absolute position and waits for smooth scroll / snapping to settle. */
export async function scrollAndSettle(page: Page, y: number, settleMs: number): Promise<number> {
  await page.evaluate((target) => window.scrollTo(0, target), y);
  let last = -1;
  let stable = 0;
  const started = Date.now();
  while (Date.now() - started < settleMs + 3000) {
    await sleep(100);
    const now = await page.evaluate(() => window.scrollY);
    stable = now === last ? stable + 1 : 0;
    last = now;
    if (stable >= 3 && Date.now() - started >= settleMs) break;
  }
  return last;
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
          opacity: Number(cs.opacity),
          visibility: cs.visibility,
          display: cs.display,
          transform: cs.transform,
        };
      }
      const items = [...document.querySelectorAll('.rail__item')];
      const active = items.find((el) => [...el.classList].some((c) => /active|current/.test(c)));
      return { activeRail: active?.textContent?.trim() ?? null, layers };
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
