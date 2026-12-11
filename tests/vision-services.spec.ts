import { expect, test, type Browser, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import { diveSplit } from '../src/gl/hero/glass-x';
import { diveScreenScale, diveUnfold } from '../src/gl/hero/dive-screen';
import { diveCover, serviceScale } from '../src/gl/service/service';
import { diveZoom } from '../src/gl/stage';
import { visionOutProgress, visionProgress } from '../src/ui/mission';
import {
  serviceCopyReady,
  serviceInProgress,
  serviceIndex,
  serviceProgress,
  serviceSection,
} from '../src/ui/service';
import type { RunwayName, RunwayRegistry } from '../src/scroll/registry';

/**
 * M10: vision copy, the X dive and the services. Numbers from docs/spec/m10-vision-services.md.
 * Timing and layout checks load the page without scene layers (`?no-scenes`); the scene test
 * runs the full stage, software-rendered here at a few frames a second.
 */
const SCENELESS = '/experience?debug&no-scenes';

interface Geometry {
  vh: number;
  vt: number;
  vo: number;
  si: number;
  s: number;
}
/** Runway tops measured on the original (spec §2.1). */
const DESKTOP: Geometry = { vh: 768, vt: 13155.9, vo: 14538.3, si: 15690.3, s: 16458.3 };
const PHONE: Geometry = { vh: 812, vt: 13904.0, vo: 15365.6, si: 16583.6, s: 17395.6 };

function runwaysFor(g: Geometry): RunwayRegistry {
  const spans: Partial<Record<RunwayName, { start: number; end: number }>> = {
    vision: { start: g.vt, end: g.vo },
    'vision-out': { start: g.vo, end: g.si },
    'service-in': { start: g.si, end: g.s },
    service: { start: g.s, end: g.s + 4.5 * g.vh },
  };
  return {
    span: (name: RunwayName) => spans[name] ?? { start: 0, end: 0 },
  } as unknown as RunwayRegistry;
}

/** The spec's formulas (§2.2), written out independently of the code under test. */
const expected = (g: Geometry, y: number) => {
  const c = (v: number) => Math.min(1, Math.max(0, v));
  return {
    vision: c((y - (g.vt - g.vh)) / g.vh),
    visionOut: c((y - (g.vo - g.vh)) / g.vh),
    serviceIn: c((y - (g.vo - g.vh)) / (2 * g.vh)),
    serviceProgress: c((y - (g.s - g.vh)) / (5.5 * g.vh)),
  };
};

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

test.describe('vision and service maths', () => {
  test.skip(({ isMobile }) => isMobile, 'pure functions; one run is enough');

  test('progress values at the scroll map positions (§2.5)', () => {
    for (const g of [DESKTOP, PHONE]) {
      const r = runwaysFor(g);
      const at = (y: number) => ({
        vision: visionProgress(r, y, g.vh),
        visionOut: visionOutProgress(r, y, g.vh),
        serviceIn: serviceInProgress(r, y, g.vh),
        serviceProgress: serviceProgress(r, y, g.vh),
      });
      for (const y of [
        g.vt - g.vh - 10,
        g.vt - g.vh + 0.02 * g.vh,
        g.vt - 0.5 * g.vh,
        g.vt,
        g.vo - g.vh,
        g.vo - 0.5 * g.vh,
        g.vo,
        g.si - g.vh,
        g.si - 0.5 * g.vh,
        g.s - g.vh,
        g.s,
        g.s + 1.4 * g.vh,
        g.s + 4.5 * g.vh,
      ]) {
        const got = at(y);
        const want = expected(g, y);
        for (const key of Object.keys(want) as Array<keyof typeof want>) {
          expect(Math.abs(got[key] - want[key]), `${key} at ${y}`).toBeLessThan(0.005);
        }
      }
    }
    // Spot values from the desktop table.
    const d = runwaysFor(DESKTOP);
    expect(serviceInProgress(d, 14154.3, 768)).toBeCloseTo(0.25, 3);
    expect(visionOutProgress(d, 14154.3, 768)).toBeCloseTo(0.5, 3);
    expect(serviceInProgress(d, 14922.3, 768)).toBeCloseTo(0.75, 3);
    expect(serviceInProgress(d, 15306.3, 768)).toBeCloseTo(1, 3);
    expect(serviceProgress(d, 16458.3, 768)).toBeCloseTo(1 / 5.5, 3);
    expect(serviceProgress(d, 16897.2, 768)).toBeCloseTo(2 / 7, 3);
    expect(serviceProgress(d, 18104.1, 768)).toBeCloseTo(4 / 7, 3);
    // Phone: serviceIn 0.75 at 15771.6, text index 1 at 17859.6.
    const p = runwaysFor(PHONE);
    expect(serviceInProgress(p, 15771.6, 812)).toBeCloseTo(0.75, 3);
    expect(serviceIndex(serviceProgress(p, 17859.6 + 1, 812))).toBe(1);
  });

  test('text index, sections and the show condition (§5.2)', () => {
    expect(serviceIndex(0)).toBe(0);
    expect(serviceIndex(2 / 7 - 0.001)).toBe(0);
    expect(serviceIndex(2 / 7 + 0.001)).toBe(1);
    expect(serviceIndex(4 / 7 - 0.001)).toBe(1);
    expect(serviceIndex(4 / 7 + 0.001)).toBe(2);
    expect(serviceIndex(1)).toBe(2);
    for (const s of ['vision_out', 'service_in', 'service', 'cognexa']) {
      expect(serviceSection(s)).toBe(true);
    }
    for (const s of ['vision', 'calc', 'footer']) expect(serviceSection(s)).toBe(false);
    expect(serviceCopyReady(0.91, 0.98)).toBe(true);
    expect(serviceCopyReady(0.9, 0.98)).toBe(false);
    expect(serviceCopyReady(1, 0.97)).toBe(false);
  });

  test('dive: split, screen, zoom and cover follow §6.3–§6.5', () => {
    // Half offsets in world units (splitMesh · 12) from the spec's list.
    const world: Array<[number, number]> = [
      [0.05, 0.035],
      [0.2, 0.43],
      [0.4, 0.99],
      [0.5, 1.3],
      [0.65, 4.2],
      [0.85, 11.7],
      [1, 14.8],
    ];
    for (const [d, w] of world) {
      expect(Math.abs(diveSplit(d) * 12 - w), `offset at ${d}`).toBeLessThan(0.06);
    }
    expect(diveScreenScale(0.2)).toEqual({ xy: 3, z: 3 });
    expect(diveScreenScale(0.5).z).toBeCloseTo(19.2, 0);
    expect(diveScreenScale(0.75).z).toBeCloseTo(83.4, 0);
    expect(diveScreenScale(1)).toEqual({ xy: 7.5, z: 123 });
    expect(diveUnfold(0.45)).toBe(0);
    expect(diveUnfold(0.65)).toBeCloseTo(0.5, 6);
    expect(diveUnfold(0.75)).toBeCloseTo(0.84, 2);
    expect(diveUnfold(0.85)).toBe(1);
    expect(diveZoom(0)).toBe(1);
    expect(diveZoom(0.5)).toBeCloseTo(4.05, 2);
    expect(diveZoom(1)).toBe(8);
    expect(serviceScale(1024 / 768)).toBeCloseTo(12.43, 1);
    expect(serviceScale(375 / 812)).toBeCloseTo(9.326, 3);

    // Cover: with the plane values the glass would compute, the time term decides.
    const len = Math.hypot(0.3764 / 2, 0.4333 / 2);
    const split = { x: 0.3764 / 2 / len, y: 0.4333 / 2 / len };
    expect(split.x).toBeCloseTo(0.6558, 3);
    const halfDepth = (0.106 / 2) * 1.35;
    for (const aspect of [1024 / 768, 375 / 812, 3]) {
      for (const g of [0, 0.1, 0.4, 0.5, 0.65, 0.7, 0.75, 0.8, 0.85, 1]) {
        const plane = halfDepth * diveScreenScale(g).z * 4;
        const cover = diveCover(g, aspect, plane, diveUnfold(g), split);
        expect(Math.abs(cover - ss(0.65, 0.85, g)), `cover ${g} @ ${aspect}`).toBeLessThan(0.002);
      }
    }
    expect(diveCover(0.75, 1024 / 768, halfDepth * 83.4 * 4, 0.84, split)).toBeCloseTo(0.5, 2);
    // A narrow plane never covers, whatever the time.
    expect(diveCover(1, 1024 / 768, 0.1, 1, split)).toBe(0);
  });
});

/** Jump to `y` and hold there (no snap). */
async function holdAt(page: Page, y: number): Promise<void> {
  await page.evaluate((y) => {
    const lenis = window.__px?.engine.lenis;
    lenis?.stop();
    lenis?.scrollTo(y, { immediate: true, force: true });
  }, y);
}

const tops = (page: Page): Promise<Geometry> =>
  page.evaluate(() => {
    const r = window.__px?.engine.runways;
    return {
      vh: window.innerHeight,
      vt: r?.span('vision').start ?? 0,
      vo: r?.span('vision-out').start ?? 0,
      si: r?.span('service-in').start ?? 0,
      s: r?.span('service').start ?? 0,
    };
  });

const readState = (page: Page) =>
  page.evaluate(() => {
    const s = window.__px?.stage?.scroll;
    const vision = document.querySelector<HTMLElement>('.mv--vision');
    const layer = document.querySelector<HTMLElement>('.service-layer');
    return {
      section: document.body.dataset.section,
      light: document.body.dataset.light,
      rail:
        document.querySelector<HTMLElement>('.rail__item[data-active="true"]')?.dataset.rail ??
        null,
      vision: s?.vision ?? -1,
      serviceIn: s?.serviceIn ?? -1,
      serviceProgress: s?.serviceProgress ?? -1,
      visionVisible: vision?.dataset.visible,
      visionOpacity: Number(vision?.style.opacity ?? NaN),
      blur: parseFloat(/blur\(([\d.e-]+)px\)/.exec(vision?.style.filter ?? '')?.[1] ?? 'NaN'),
      layerVisible: layer?.dataset.visible,
      layerOpacity: Number(layer?.style.opacity ?? NaN),
      items: Array.from(document.querySelectorAll<HTMLElement>('.service-item')).map((i) =>
        Number(i.style.opacity),
      ),
    };
  });

async function openContext(browser: Browser, phone: boolean, url = SCENELESS) {
  const context = await browser.newContext(
    phone
      ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1024, height: 768 } },
  );
  const page = await context.newPage();
  await page.goto(url);
  await page.evaluate(() => window.__px?.ready);
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

/** [y, section, light, rail, vision visible]: each event of §2.5 a few px either side. */
function eventSamples(g: Geometry): Array<[number, string, string, string, string]> {
  const v0 = g.vt - g.vh;
  const stop = g.vo - g.vh;
  return [
    [v0 + 0.02 * g.vh - 3, 'vision', 'true', 'vision', 'false'],
    [v0 + 0.02 * g.vh + 3, 'vision', 'true', 'vision', 'true'],
    [g.vt, 'vision', 'true', 'vision', 'true'],
    [stop, 'vision', 'true', 'vision', 'true'],
    [stop + 3, 'vision_out', 'false', 'service', 'true'],
    [stop + 0.5 * g.vh, 'vision_out', 'false', 'service', 'true'],
    [stop + 0.98 * g.vh - 3, 'vision_out', 'false', 'service', 'true'],
    [stop + 0.98 * g.vh + 3, 'vision_out', 'false', 'service', 'false'],
    [g.si - g.vh + 3, 'service_in', 'false', 'service', 'false'],
    [g.s - g.vh - 4, 'service_in', 'false', 'service', 'false'],
    [g.s - g.vh + 3, 'service', 'false', 'service', 'false'],
    [g.s, 'service', 'false', 'service', 'false'],
    [g.s + 1.4 * g.vh, 'service', 'false', 'service', 'false'],
  ];
}

async function checkEvents(browser: Browser, phone: boolean): Promise<void> {
  const { context, page } = await openContext(browser, phone);
  const g = phone ? PHONE : DESKTOP;
  const got = await tops(page);
  for (const key of ['vt', 'vo', 'si', 's'] as const) {
    expect(Math.abs(got[key] - g[key]), `${key} top`).toBeLessThan(1);
  }
  const heights = await page.evaluate(() => {
    const h = (n: string) =>
      document.querySelector<HTMLElement>(`[data-runway="${n}"]`)?.offsetHeight ?? 0;
    return {
      vision: h('vision'),
      visionOut: h('vision-out'),
      serviceIn: h('service-in'),
      service: h('service'),
      items: Array.from(document.querySelectorAll<HTMLElement>('.service-scroll__item')).map(
        (el) => el.offsetHeight,
      ),
    };
  });
  expect(Math.abs(heights.vision - 1.8 * g.vh)).toBeLessThan(1);
  expect(Math.abs(heights.visionOut - 1.5 * g.vh)).toBeLessThan(1);
  expect(Math.abs(heights.serviceIn - g.vh)).toBeLessThan(1);
  expect(Math.abs(heights.service - 4.5 * g.vh)).toBeLessThan(1);
  expect(heights.items.map((h) => Math.abs(h - 1.5 * g.vh) < 1)).toEqual([true, true, true]);

  for (const [y, section, light, rail, visible] of eventSamples(g)) {
    await holdAt(page, y);
    const want = expected(g, y);
    await expect
      .poll(
        async () => {
          const s = await readState(page);
          return (
            s.section === section &&
            s.light === light &&
            s.rail === rail &&
            s.visionVisible === visible &&
            Math.abs(s.vision - want.vision) < 0.005 &&
            Math.abs(s.serviceIn - want.serviceIn) < 0.005 &&
            Math.abs(s.serviceProgress - want.serviceProgress) < 0.005
          );
        },
        { message: `at ${y.toFixed(1)}: ${JSON.stringify(await readState(page))}` },
      )
      .toBe(true);
  }
  await context.close();
}

test.describe('vision and service scroll map', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('runways, progress, sections, theme and rail at 1024×768', async ({ browser }) => {
    test.setTimeout(90_000);
    await checkEvents(browser, false);
  });

  test('runways, progress, sections, theme and rail at 375×812', async ({ browser }) => {
    test.setTimeout(90_000);
    await checkEvents(browser, true);
  });

  test('a release inside the dive settles on one of its ends', async ({ browser }) => {
    test.setTimeout(90_000);
    const { context, page } = await openContext(browser, false);
    const g = await tops(page);
    const stop = g.vo - g.vh;
    const cases: Array<[number, number]> = [
      [stop + 0.3 * g.vh, stop],
      [g.s - 0.3 * g.vh, g.s],
      [g.s + 1.2 * g.vh, g.s + 1.4 * g.vh],
    ];
    for (const [from, to] of cases) {
      await page.evaluate((y) => {
        const lenis = window.__px?.engine.lenis;
        lenis?.start();
        lenis?.scrollTo(y, { immediate: true, force: true });
      }, from);
      await page.mouse.move(500, 400);
      await page.mouse.wheel(0, 2);
      await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 })
        .toBeGreaterThan(to - 2);
      await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 })
        .toBeLessThan(to + 2);
    }
    await context.close();
  });
});

test.describe('vision copy', () => {
  test('carries the original copy, after the calculator', async ({ page }) => {
    await page.goto(SCENELESS);
    const order = await page.evaluate(() => {
      const el = document.querySelector('.mv--vision');
      return [el?.previousElementSibling?.className, el?.nextElementSibling?.className];
    });
    expect(order).toEqual(['calc', 'service-layer']);
    const mv = page.locator('.mv.mv--vision');
    await expect(mv).toHaveAttribute('data-visible', /true|false/);
    await expect(mv.locator('h2.mv__heading .visually-hidden')).toHaveText('The first 90 days');
    const svg = mv.locator('svg.mv__ttl');
    await expect(svg).toHaveAttribute('viewBox', '0 0 1180 98');
    await expect(svg).toHaveAttribute('aria-hidden', 'true');
    await expect(svg.locator('text.mv__ttl-text')).toHaveText('THE FIRST 90 DAYS');
    await expect(mv.locator('.mv__col i')).toHaveText([
      '01 / AUDIT',
      '02 / BUILD',
      '03 / COMPOUND',
    ]);
    await expect(mv.locator('.mv__col p')).toHaveText([
      'We pull your search visibility, your ad accounts and the places your enquiries leak. You keep the findings whether you hire us or not.',
      'Tracking, landing pages and campaigns live by week four. You approve every rand before it spends.',
      'Search and AI visibility build behind the site and keep adding up. Ads can bring leads in sooner while they do.',
    ]);
    await expect(mv.locator('.mv__line')).toHaveCount(0);
    await expect(mv.locator('.mv__en')).toHaveText(
      'Written down before you sign. No twelve-month lock-in.',
    );
    await expect(page.getByRole('heading', { name: 'The first 90 days', exact: true })).toHaveCount(
      1,
    );
  });

  test('draws in at vision top and blurs out over visionOut (§4.1)', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'controller maths are size independent');
    test.setTimeout(90_000);
    await page.goto(SCENELESS);
    await page.evaluate(() => window.__px?.ready);
    const g = await tops(page);
    const copy = () =>
      page.evaluate(() => {
        const title = document.querySelector<SVGElement>('.mv--vision .mv__ttl-text');
        const en = document.querySelector<HTMLElement>('.mv--vision .mv__en');
        return {
          dash: parseFloat(title?.style.getPropertyValue('stroke-dashoffset') ?? 'NaN'),
          fill: parseFloat(title?.style.getPropertyValue('--fill') ?? 'NaN'),
          en: Number(en?.style.opacity ?? NaN),
        };
      });
    const start = await copy();
    expect(start.dash).toBe(500);
    expect(start.en).toBe(0);
    // Root opacity 1 as soon as the layer shows, before the title has drawn.
    await holdAt(page, g.vt - g.vh + 0.05 * g.vh);
    await expect.poll(async () => (await readState(page)).visionOpacity).toBe(1);
    await holdAt(page, g.vt);
    await expect.poll(async () => (await copy()).en, { timeout: 15_000 }).toBeGreaterThan(0.995);
    const settled = await copy();
    expect(settled.dash).toBeLessThan(3);
    expect(settled.fill).toBeGreaterThan(0.99);
    const exits: Array<[number, number, number, string]> = [
      [0.25, 0.5, 5, 'true'],
      [0.5, 0, 10, 'true'],
      [0.99, 0, 10, 'false'],
    ];
    for (const [w, opacity, blur, visible] of exits) {
      await holdAt(page, g.vo - g.vh + w * g.vh);
      await expect
        .poll(
          async () => {
            const s = await readState(page);
            return (
              Math.abs(s.visionOpacity - opacity) < 0.01 &&
              Math.abs(s.blur - blur) < 0.1 &&
              s.visionVisible === visible
            );
          },
          { message: `visionOut ${w}` },
        )
        .toBe(true);
    }
    // Back up: the copy returns and the light theme with it.
    await holdAt(page, g.vt);
    await expect.poll(async () => (await readState(page)).blur).toBe(0);
    expect((await readState(page)).light).toBe('true');
  });
});

test.describe('service copy', () => {
  test('carries the original copy', async ({ page }) => {
    await page.goto(SCENELESS);
    const layer = page.locator('.service-layer');
    // The Cognexa layer follows it, then <main> (spec m11 §3.1).
    const next = await page.evaluate(
      () => document.querySelector('.service-layer')?.nextElementSibling?.className,
    );
    expect(next).toBe('cognexa');
    const items = layer.locator('.service-item');
    await expect(items).toHaveCount(2);
    await expect(layer.locator('.service-item__icon')).toHaveText([
      '01 / WEB DEVELOPMENT',
      '02 / AI + TRADITIONAL SEO',
    ]);
    await expect(layer.locator('.service-item__icon').first()).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    await expect(layer.locator('.service-item__icon--lg')).toHaveCount(1);
    await expect(layer.locator('h2.service-item__title')).toHaveText([
      'Websites built for leads',
      'Search & AI visibility',
    ]);
    await expect(layer.locator('.service-item__desc')).toHaveText([
      'Websites and landing pages we design and build in code: quick to load, clear in the first screen, and set up so every call and form fill is tracked. No WordPress, and no plugin stack to keep patched.',
      'Search work for Google results, AI Overviews and the answers ChatGPT and Perplexity give, so the people already searching for what you do can find your site. Technical, on-page and content SEO plus AI-answer optimisation, because a growing share of your buyers ask a model before they ever open a search box.',
    ]);
    await expect(layer.locator('.service-item__en')).toHaveText([
      'The page every lead lands on, and you own it.',
      'Position zero on Google. Named source in AI answers.',
    ]);
    // No focusable content, and the items stay in the accessibility tree while hidden.
    await expect(layer.locator('a, button, [tabindex]')).toHaveCount(0);
    await expect(layer).not.toHaveAttribute('aria-hidden', /.*/);
    await expect(layer).not.toHaveAttribute('inert', /.*/);
    await expect(layer).toHaveCSS('pointer-events', 'none');
  });

  test('follows serviceIn, waits for the cover and switches items (§5.2)', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'controller maths are size independent');
    test.setTimeout(90_000);
    await page.goto(SCENELESS);
    await page.evaluate(() => window.__px?.ready);
    const g = await tops(page);
    const setCover = (v: number) =>
      page.evaluate((v) => {
        // Without scene layers nothing else writes the cover.
        const stage = window.__px?.stage;
        if (stage) stage.serviceVisible = v;
      }, v);
    const start = await readState(page);
    expect(start.items).toEqual([0, 0]);
    expect(start.layerOpacity).toBe(0);
    expect(start.layerVisible).toBe('false');

    // Mid-dive: the layer follows the raw serviceIn; no text without the cover.
    await setCover(0.96);
    for (const s of [0.3, 0.75, 0.95]) {
      await holdAt(page, g.vo - g.vh + 2 * s * g.vh);
      await expect
        .poll(async () => Math.abs((await readState(page)).layerOpacity - s), { message: `${s}` })
        .toBeLessThan(0.005);
      const state = await readState(page);
      expect(state.layerVisible).toBe('true');
      expect(state.items).toEqual([0, 0]);
    }
    // Covered: item 0 fades in (0.15 s delay + 0.5 s).
    await setCover(1);
    await holdAt(page, g.s);
    await expect.poll(async () => (await readState(page)).items[0], { timeout: 2000 }).toBe(1);
    expect((await readState(page)).layerOpacity).toBe(1);
    // Second stop: item 1.
    await holdAt(page, g.s + 1.4 * g.vh);
    await expect
      .poll(async () => (await readState(page)).items.join(), { timeout: 3000 })
      .toBe('0,1');
    // Into Cognexa's stretch: both hidden.
    await holdAt(page, g.s + 2.2 * g.vh);
    await expect
      .poll(async () => (await readState(page)).items.join(), { timeout: 3000 })
      .toBe('0,0');

    // Back to item 0, then up into vision: the layer goes at once, the item keeps its state.
    await holdAt(page, g.s);
    await expect.poll(async () => (await readState(page)).items[0], { timeout: 3000 }).toBe(1);
    await holdAt(page, g.vt);
    await expect.poll(async () => (await readState(page)).layerOpacity).toBe(0);
    const up = await readState(page);
    expect(up.layerVisible).toBe('false');
    expect(up.items[0]).toBe(1);
    // Down again: shows the same item with the layer.
    await holdAt(page, g.si - g.vh);
    await expect
      .poll(async () => Math.abs((await readState(page)).layerOpacity - 0.75))
      .toBeLessThan(0.005);
    expect((await readState(page)).items[0]).toBe(1);
  });
});

type Box = Array<number | null>;

/** ±2 px on position and width (±tol), ±4 px on heights; null skips a value. */
function expectBox(got: number[] | null | undefined, want: Box, label: string, tol = 2): void {
  expect(got, label).toBeTruthy();
  want.forEach((v, i) => {
    if (v === null) return;
    expect(Math.abs((got?.[i] ?? 0) - v), `${label}[${i}] = ${got?.[i]}`).toBeLessThan(
      i === 3 ? 4 : tol,
    );
  });
}

async function measure(browser: Browser, phone: boolean) {
  const { context, page } = await openContext(browser, phone);
  const g = await tops(page);
  await holdAt(page, g.vt);
  await expect.poll(async () => (await readState(page)).visionOpacity).toBe(1);
  const boxes = await page.evaluate(() => {
    const box = (el: Element | null) => {
      const r = el?.getBoundingClientRect();
      return r ? [r.x, r.y, r.width, r.height] : null;
    };
    const all = (s: string) => Array.from(document.querySelectorAll(s)).map(box);
    const items = Array.from(document.querySelectorAll('.service-item'));
    const style = (s: string) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const c = getComputedStyle(el);
      return [c.fontFamily.split(',')[0], c.fontWeight, c.fontSize, c.lineHeight, c.color].join(
        ' | ',
      );
    };
    return {
      layoutWidth: document.documentElement.clientWidth,
      inner: box(document.querySelector('.mv--vision .mv__inner')),
      ttl: box(document.querySelector('.mv--vision svg.mv__ttl')),
      cols: box(document.querySelector('.mv--vision .mv__cols')),
      col: all('.mv--vision .mv__col'),
      i: all('.mv--vision .mv__col i'),
      p: all('.mv--vision .mv__col p'),
      en: box(document.querySelector('.mv--vision .mv__en')),
      styles: {
        i: style('.mv--vision .mv__col i'),
        p: style('.mv--vision .mv__col p'),
        title: style('.service-item__title'),
        desc: style('.service-item__desc'),
        icon: style('.service-item__icon'),
        en: style('.service-item__en'),
      },
      items: items.map((item) => ({
        item: box(item),
        icon: box(item.querySelector('.service-item__icon')),
        title: box(item.querySelector('.service-item__title')),
        desc: box(item.querySelector('.service-item__desc')),
        en: box(item.querySelector('.service-item__en')),
      })),
    };
  });
  await context.close();
  return boxes;
}

test.describe('vision and service layout', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('matches the original at 1024×768', async ({ browser }) => {
    test.setTimeout(60_000);
    const got = await measure(browser, false);
    // The original was measured with a 15 px classic scrollbar (layout width 1009); headless
    // Chromium has none. Vision widths follow the layout width (× 1024 / 1009) and everything
    // below the title moves down by its extra height; the 3 columns, 4.5 px wider each, keep
    // their line counts. The service items use vw, which counts the scrollbar on both.
    expect(got.layoutWidth).toBe(1024);
    const k = got.layoutWidth / 1009;
    const dy = 672 * k * (98 / 1180) - 55.8;
    const colW = (908.1 * k - 80) / 3;
    expectBox(got.inner, [50.4 * k, 0, 908.1 * k, 768], 'inner');
    expectBox(got.ttl, [50.4 * k, 115.2, 672 * k, 55.8 * k], 'ttl');
    expectBox(got.cols, [50.4 * k, 241 + dy, 908.1 * k, 143], 'cols');
    [0, 1, 2].forEach((n) => {
      const x = 50.4 * k + n * (colW + 40);
      expectBox(got.col[n], [x, 241 + dy, colW, 143], `col ${n}`);
      expectBox(got.i[n], [x, 241 + dy, colW, 24], `i ${n}`);
      expectBox(got.p[n], [x, 279 + dy, colW, [105, 78.8, 78.8][n] ?? 0], `p ${n}`);
    });
    expectBox(got.en, [50.4 * k, 424 + dy, 340.8, 19.2], 'en');
    expect(got.styles.i).toBe('"IBM Plex Mono" | 600 | 10px | normal | rgb(255, 106, 31)');
    expect(got.styles.p).toBe('Inter | 400 | 15px | 26.25px | rgb(5, 7, 10)');

    const [a, b] = got.items;
    expectBox(a?.item, [51.2, 405, 553, 240.1], 'item 0');
    expectBox(a?.icon, [51.2, 405, 178, 19], 'icon 0');
    expectBox(a?.title, [51.2, 446, 419.6, 42], 'title 0');
    expectBox(a?.desc, [51.2, 502.4, 553, 78.8], 'desc 0');
    expectBox(a?.en, [51.2, 607.1, 340, 38], 'en 0');
    expectBox(b?.item, [51.2, 352.5, 553, 292.6], 'item 1');
    expectBox(b?.icon, [51.2, 352.5, 219, 19], 'icon 1');
    expectBox(b?.title, [51.2, 393.5, 370.4, 42], 'title 1');
    expectBox(b?.desc, [51.2, 449.9, 553, 131.3], 'desc 1');
    expectBox(b?.en, [51.2, 607.1, 340, 38], 'en 1');
    expect(got.styles.title).toBe('Archivo | 700 | 40px | 42px | rgb(242, 245, 247)');
    expect(got.styles.desc).toBe('Inter | 400 | 15px | 26.25px | rgb(214, 221, 227)');
    expect(got.styles.icon).toBe('"IBM Plex Mono" | 400 | 10px | 15px | rgb(214, 221, 227)');
    expect(got.styles.en).toBe('"IBM Plex Mono" | 400 | 10px | 19px | rgb(116, 129, 140)');
  });

  test('matches the original at 375×812', async ({ browser }) => {
    test.setTimeout(60_000);
    const got = await measure(browser, true);
    expectBox(got.inner, [18.8, 0, 337.5, 812], 'inner');
    expectBox(got.ttl, [18.8, 121.8, 249.8, 20.7], 'ttl');
    expectBox(got.cols, [18.8, 212.5, 337.5, 436.5], 'cols');
    [212.5, 383.5, 528.3].forEach((y, n) => {
      expectBox(got.col[n], [18.8, y, 337.5, [147, 120.8, 120.8][n] ?? 0], `col ${n}`);
      expectBox(got.i[n], [18.8, y, 337.5, 28], `i ${n}`);
    });
    [254.5, 425.5, 570.3].forEach((y, n) => {
      expectBox(got.p[n], [18.8, y, 337.5, null], `p ${n}`);
    });
    expectBox(got.en, [18.8, 689, 337.5, 44.8], 'en');

    const [a, b] = got.items;
    expectBox(a?.item, [22.5, 378.4, 330, 336.2], 'item 0');
    expectBox(a?.icon, [22.5, 378.4, 206.4, 23.5], 'icon 0');
    expectBox(a?.title, [22.5, 423.9, 330, 84], 'title 0');
    expectBox(a?.desc, [22.5, 513.1, 330, 131.3], 'desc 0');
    expectBox(a?.en, [22.5, 670.4, 330, 44.2], 'en 0');
    expectBox(b?.item, [22.5, 299.6, 330, 414.9], 'item 1');
    expectBox(b?.icon, [22.5, 299.6, 254.5, 23.5], 'icon 1');
    expectBox(b?.title, [22.5, 345.1, 330, 84], 'title 1');
    expectBox(b?.desc, [22.5, 434.4, 330, 210], 'desc 1');
    expectBox(b?.en, [22.5, 670.4, 330, 44.2], 'en 1');
  });
});

test.describe('vision and services without the 3D stage', () => {
  test('sit in the page flow, readable, with no scroll spacers', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/experience?debug');
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    const mv = page.locator('.mv--vision');
    await expect(mv).toHaveCSS('position', 'relative');
    await expect(mv).toHaveCSS('opacity', '1');
    await expect(mv).not.toHaveAttribute('style');
    // Deliberate fix: light copy on the dark fallback page (spec §8.3).
    await expect(mv.locator('.mv__ttl-text')).toHaveCSS('fill', 'rgb(242, 245, 247)');
    await expect(mv.locator('.mv__col p').first()).toHaveCSS('color', 'rgb(242, 245, 247)');
    await expect(mv.locator('.mv__col i').first()).toHaveCSS(
      'border-bottom-color',
      'rgba(242, 245, 247, 0.12)',
    );
    await expect(mv.locator('.mv__en')).toHaveCSS('color', 'rgb(163, 174, 184)');
    await mv.scrollIntoViewIfNeeded();
    await expect(mv.locator('.mv__col p').last()).toBeVisible();

    const layer = page.locator('.service-layer');
    await expect(layer).toHaveCSS('position', 'relative');
    await expect(layer).toHaveCSS('opacity', '1');
    const items = layer.locator('.service-item');
    for (let i = 0; i < 2; i++) {
      await expect(items.nth(i)).toHaveCSS('position', 'static');
      await expect(items.nth(i)).toHaveCSS('opacity', '1');
      await expect(items.nth(i)).not.toHaveAttribute('style');
    }
    const before = await items.first().evaluate((el) => getComputedStyle(el, '::before').display);
    expect(before).toBe('none');
    await items.last().scrollIntoViewIfNeeded();
    await expect(items.last().locator('.service-item__desc')).toBeVisible();
    await expect(page.locator('.service-scroll')).toBeHidden();
    // In flow: vision after the calculator, services after vision, both before <main>.
    const mvBox = await mv.boundingBox();
    const layerBox = await layer.boundingBox();
    expect((layerBox?.y ?? 0) >= (mvBox?.y ?? 0) + (mvBox?.height ?? 0) - 1).toBe(true);
    expect(errors).toEqual([]);
    await context.close();
  });
});

interface StageProbe {
  programs: number;
  visionRot: number;
  serviceRot: number;
  cover: number;
  renders: { mission: number; service: number };
  zoom: number;
  halfOffset: number;
  glassOffset: number;
  screenScaleZ: number;
  uSplit: number;
  uCover: number;
  version: number;
  time: number;
}

const probeStage = (page: Page): Promise<StageProbe> =>
  page.evaluate(() => {
    const stage = window.__px?.stage;
    if (!stage) throw new Error('no stage');
    const outline = stage.missionScene.children[1];
    const upper = outline?.children[0];
    const screen = outline?.children[2] as unknown as {
      scale: { z: number };
      material: { uniforms: Record<string, { value: number }> };
    };
    const glassUpper = stage.refractive?.children[0]?.children[0];
    const media = (
      stage as unknown as {
        layers: Array<{ serviceVersion?: number }>;
      }
    ).layers.find((l) => l.serviceVersion !== undefined);
    return {
      programs: stage.renderer.info.programs?.length ?? -1,
      visionRot: stage.dive.visionRot,
      serviceRot: stage.dive.serviceRot,
      cover: stage.serviceVisible,
      renders: { ...stage.renderCounts },
      zoom: stage.diveCamera.zoom,
      // World offset of a half: its local offset × the outline group's ×4.
      halfOffset: Math.hypot(upper?.position.x ?? 0, upper?.position.y ?? 0) * 4,
      glassOffset: Math.hypot(glassUpper?.position.x ?? 0, glassUpper?.position.y ?? 0) * 12,
      screenScaleZ: screen.scale.z,
      uSplit: screen.material.uniforms.uSplit?.value ?? -1,
      uCover: screen.material.uniforms.uCover?.value ?? -1,
      version: media?.serviceVersion ?? -1,
      time: performance.now(),
    };
  });

/** Spread of the frame's brightness: near 0 on a blank or single-colour canvas. */
async function frameSpread(page: Page): Promise<number> {
  const png = PNG.sync.read(await page.screenshot());
  const values: number[] = [];
  for (let y = 120; y < png.height - 120; y += 9) {
    for (let x = 0; x < png.width; x += 9) {
      const i = (png.width * y + x) * 4;
      values.push((png.data[i] ?? 0) + (png.data[i + 1] ?? 0) + (png.data[i + 2] ?? 0));
    }
  }
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
}

test.describe('service scene', () => {
  test.skip(({ isMobile }) => isMobile, 'the scene is the same on both; one run is enough');

  test('warms up in vision, dives and renders the services with no new shaders', async ({
    browser,
  }) => {
    test.setTimeout(480_000);
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('request', (r) => {
      if (r.url().includes('/img/works/')) errors.push(`requested ${r.url()}`);
    });
    await page.goto('/experience?debug');
    await page.evaluate(() => window.__px?.ready);
    const slow = { timeout: 150_000 };
    const g = await tops(page);
    const start = await probeStage(page);
    // Nothing drawn into the service target on the first screen.
    expect(start.renders.service).toBe(0);
    expect(start.cover).toBe(0);

    // Calc top: still nothing for the service scene (visionRot 0).
    await holdAt(page, g.vt - g.vh);
    await page.waitForTimeout(2000);
    expect((await probeStage(page)).renders.service).toBe(0);

    // Vision top: the service scene warms up behind the light scene.
    await holdAt(page, g.vt);
    await expect.poll(async () => (await probeStage(page)).visionRot, slow).toBeGreaterThan(0.9);
    let s = await probeStage(page);
    expect(s.renders.service).toBeGreaterThan(0);
    expect(s.cover).toBe(0);

    // Mid-dive (serviceIn 0.75): the halves part, the screen stretches and half covers.
    await holdAt(page, g.vo - g.vh + 1.5 * g.vh);
    await expect
      .poll(async () => Math.abs((await probeStage(page)).serviceRot - 0.75), slow)
      .toBeLessThan(0.002);
    // One more frame so the glass has applied this dive value.
    await page.waitForTimeout(1500);
    s = await probeStage(page);
    expect(Math.abs(s.cover - ss(0.65, 0.85, s.serviceRot))).toBeLessThan(0.01);
    expect(s.uCover).toBe(s.cover);
    expect(s.uSplit).toBe(1);
    expect(Math.abs(s.halfOffset - 7.82)).toBeLessThan(0.1);
    expect(Math.abs(s.glassOffset - 7.82)).toBeLessThan(0.1);
    expect(Math.abs(s.screenScaleZ - 83.4)).toBeLessThan(0.5);
    expect(Math.abs(s.zoom - diveZoom(s.serviceRot))).toBeLessThan(0.001);

    // Service top: fully covered, the scene on screen is not blank, the art animates.
    await holdAt(page, g.s);
    await expect.poll(async () => (await probeStage(page)).cover, slow).toBe(1);
    await page.waitForTimeout(2000);
    expect(await frameSpread(page)).toBeGreaterThan(40);
    const a = await probeStage(page);
    await page.waitForTimeout(3000);
    const b = await probeStage(page);
    const rate = (b.version - a.version) / ((b.time - a.time) / 1000);
    expect(rate).toBeGreaterThan(0);
    expect(rate).toBeLessThanOrEqual(1 / 0.12 + 0.5);
    await expect(page.locator('.service-item').first()).toHaveCSS('opacity', '1', slow);

    // Every new shader (screen, panels, Cognexa panel, wall) compiled during the warm-up.
    expect(b.programs).toBe(start.programs);
    expect(errors).toEqual([]);
    await context.close();
  });
});
