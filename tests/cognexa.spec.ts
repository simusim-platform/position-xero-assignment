import { expect, test, type Browser, type Page } from '@playwright/test';
import { readState } from '../src/scroll/chrome';
import type { RunwayName, RunwayRegistry } from '../src/scroll/registry';
import { serviceItemSpan } from '../src/scroll/sections';
import { snapTarget, snapZones } from '../src/scroll/snap';
import { isLightSection, MAX_GLYPHS } from '../src/ui/binary-trail';
import { cognexaInProgress, cognexaOpacity, cognexaProgress } from '../src/ui/cognexa';

/**
 * M11: Cognexa (layer, reel peel, binary trail) and the render gates. Numbers from
 * docs/spec/m11-cognexa.md. Timing and layout checks load the page without scene layers
 * (`?no-scenes`); the gate tests run the full stage, software-rendered here at a few frames a
 * second.
 */
const SCENELESS = '/experience?debug&no-scenes';

interface Geometry {
  vh: number;
  /** Service runway top. */
  s: number;
  /** Cognexa runway top and height. */
  c: number;
  ch: number;
  ledger: number;
}
/** Measured on the original (spec §2.1). */
const DESKTOP: Geometry = { vh: 768, s: 16458.4, c: 19914.4, ch: 1459.2, ledger: 21373.6 };
const PHONE: Geometry = { vh: 812, s: 17395.6, c: 21049.5, ch: 1542.8, ledger: 22592.4 };

const RUNWAY_ORDER: RunwayName[] = [
  'kv',
  'works-intro',
  'works',
  'works-outro',
  'mission-in',
  'mission',
  'calc',
  'vision',
  'vision-out',
  'service-in',
  'service',
  'cognexa',
];

/** A registry stand-in: the service and Cognexa runways as measured, earlier ones stacked above. */
function runwaysFor(g: Geometry): RunwayRegistry {
  const spans: Partial<Record<RunwayName, { start: number; end: number }>> = {
    'works-outro': { start: g.s - 4 * g.vh, end: g.s - 3 * g.vh },
    'mission-in': { start: g.s - 3 * g.vh, end: g.s - 2.5 * g.vh },
    mission: { start: g.s - 2.5 * g.vh, end: g.s - 2 * g.vh },
    calc: { start: g.s - 2 * g.vh, end: g.s - 1.5 * g.vh },
    vision: { start: g.s - 1.5 * g.vh, end: g.s - g.vh },
    'vision-out': { start: g.s - g.vh, end: g.s - 0.5 * g.vh },
    'service-in': { start: g.s - 0.5 * g.vh, end: g.s },
    service: { start: g.s, end: g.s + 4.5 * g.vh },
    cognexa: { start: g.c, end: g.c + g.ch },
  };
  const span = (name: RunwayName) => spans[name] ?? { start: 0, end: 0 };
  return {
    span,
    ledgerStart: g.ledger,
    at(y: number) {
      if (y >= g.ledger) return null;
      let current: RunwayName = 'kv';
      for (const name of RUNWAY_ORDER) if (spans[name] && span(name).start <= y) current = name;
      return current;
    },
  } as unknown as RunwayRegistry;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** The spec's formulas (§2.2, §3.2), written out independently of the code under test. */
const expected = (g: Geometry, y: number) => ({
  cognexaIn: clamp((y - (g.s + 2 * g.vh)) / (1.5 * g.vh)),
  cognexa: clamp((y - (g.c - g.vh)) / g.ch),
});
const opacityOf = (c: number) => clamp((c - 0.18) / 0.42) * clamp((1 - c) / 0.08);

test.describe('Cognexa maths', () => {
  test.skip(({ isMobile }) => isMobile, 'pure functions; one run is enough');

  test('progress values at the key positions (§2.2)', () => {
    for (const g of [DESKTOP, PHONE]) {
      const r = runwaysFor(g);
      expect(serviceItemSpan(r, 2).start).toBeCloseTo(g.s + 3 * g.vh, 3);
      for (const y of [
        g.s + 2 * g.vh - 10,
        g.s + 2 * g.vh,
        g.s + 2.143 * g.vh,
        g.s + 2.929 * g.vh,
        g.c - g.vh,
        g.c - g.vh + 0.342 * g.vh,
        g.c - 0.525 * g.vh,
        g.c + 0.14 * g.vh,
        g.c + 0.71 * g.vh,
        g.c + 0.9 * g.vh,
        g.ledger,
      ]) {
        const want = expected(g, y);
        expect(Math.abs(cognexaInProgress(r, y, g.vh) - want.cognexaIn), `in @${y}`).toBeLessThan(
          0.005,
        );
        expect(Math.abs(cognexaProgress(r, y, g.vh) - want.cognexa), `c @${y}`).toBeLessThan(0.005);
      }
      // cognexaIn ends exactly where cognexa starts.
      expect(cognexaInProgress(r, g.c - g.vh, g.vh)).toBeCloseTo(1, 3);
      expect(cognexaProgress(r, g.c - g.vh, g.vh)).toBe(0);
    }
    // Desktop spot values: layer starts at 19409.1, fade target full at 19511.2 (c = 0.25),
    // layer full at 20021.9, snap stop 0.9 at 20459.7.
    const d = runwaysFor(DESKTOP);
    expect(cognexaProgress(d, 19409.1, 768)).toBeCloseTo(0.18, 3);
    expect(cognexaProgress(d, 19511.2, 768)).toBeCloseTo(0.25, 3);
    expect(cognexaProgress(d, 20021.9, 768)).toBeCloseTo(0.6, 3);
    expect(cognexaProgress(d, 20459.7, 768)).toBeCloseTo(0.9, 3);
  });

  test('layer opacity (§3.2) against the original probe', () => {
    const d = runwaysFor(DESKTOP);
    const probe: Array<[number, number]> = [
      [19409, 0.0003],
      [19500, 0.1487],
      [19700, 0.4749],
      [19900, 0.801],
      [20022, 1],
      [20530, 0.6507],
      [20600, 0.0514],
    ];
    for (const [y, want] of probe) {
      const got = cognexaOpacity(cognexaProgress(d, y, 768), 'cognexa');
      expect(Math.abs(got - want), `opacity at ${y}`).toBeLessThan(0.005);
    }
    for (const c of [0, 0.18, 0.25, 0.39, 0.6, 0.9, 0.92, 0.95, 0.99, 1]) {
      expect(cognexaOpacity(c, 'cognexa')).toBeCloseTo(opacityOf(c), 6);
    }
    // Forced off once the ledger section starts.
    expect(cognexaOpacity(0.6, 'footer')).toBe(0);
  });

  test('sections switch at S + 2vh and at C + 0.9vh (§2.3)', () => {
    for (const g of [DESKTOP, PHONE]) {
      const r = runwaysFor(g);
      const at = (y: number) => readState(y, g.vh, r, []);
      const start = g.s + 2 * g.vh;
      expect(at(start - 3).section).toBe('service');
      expect(at(start - 3).railKey).toBe('service');
      expect(at(start + 3).section).toBe('cognexa');
      expect(at(start + 3).railKey).toBeNull();
      expect(at(g.c - g.vh + 3).section).toBe('cognexa');
      expect(at(g.c + 0.71 * g.vh).section).toBe('cognexa');
      expect(at(g.c + 0.9 * g.vh - 3).section).toBe('cognexa');
      expect(at(g.c + 0.9 * g.vh + 3).section).toBe('footer');
      for (const y of [start - 3, start + 3, g.c, g.c + 0.9 * g.vh + 3]) {
        expect(at(y).light).toBe(false);
      }
    }
  });

  test('the Cognexa runway is its own snapper (§2.4)', () => {
    for (const g of [DESKTOP, PHONE]) {
      const zones = snapZones(runwaysFor(g), g.vh);
      const split = g.c - g.vh;
      expect(snapTarget(split - 20, zones)).toBeCloseTo(g.s + 1.4 * g.vh, 3);
      expect(snapTarget(split - 1, zones)).toBeCloseTo(g.s + 1.4 * g.vh, 3);
      expect(snapTarget(split, zones)).toBeCloseTo(g.c + 0.71 * g.vh, 3);
      expect(snapTarget(split + 20, zones)).toBeCloseTo(g.c + 0.71 * g.vh, 3);
      expect(snapTarget(g.c + 0.9 * g.vh, zones)).toBeCloseTo(g.c + 0.71 * g.vh, 3);
      expect(snapTarget(g.c + 0.95 * g.vh, zones)).toBeNull();
      // Every position in the scene zones has a stop: no gap at the split.
      for (let y = split - 2; y <= split + 2; y += 0.25)
        expect(snapTarget(y, zones)).not.toBeNull();
    }
  });

  test('trail colours follow the light theme', () => {
    for (const s of ['mission_in', 'mission', 'calc', 'vision'])
      expect(isLightSection(s)).toBe(true);
    for (const s of ['kv', 'works', 'vision_out', 'service', 'cognexa', 'footer']) {
      expect(isLightSection(s)).toBe(false);
    }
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

const geometry = (page: Page): Promise<Geometry> =>
  page.evaluate(() => {
    const r = window.__px?.engine.runways;
    const c = r?.span('cognexa');
    return {
      vh: window.innerHeight,
      s: r?.span('service').start ?? 0,
      c: c?.start ?? 0,
      ch: (c?.end ?? 0) - (c?.start ?? 0),
      ledger: r?.ledgerStart ?? 0,
    };
  });

const layerState = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('.cognexa');
    const frame = document.querySelector<HTMLElement>('.cognexa__frame')?.getBoundingClientRect();
    return {
      section: document.body.dataset.section,
      light: document.body.dataset.light,
      rail: document.querySelector('.rail')?.classList.contains('is-visible'),
      headerHidden: document.body.dataset.headerHidden,
      opacity: Number(root?.style.opacity ?? NaN),
      visible: root?.dataset.visible,
      inert: root?.inert,
      progress: Number(
        document
          .querySelector<HTMLElement>('.cognexa__frame')
          ?.style.getPropertyValue('--progress'),
      ),
      frame: frame ? [frame.x, frame.y, frame.width, frame.height] : [],
      layoutWidth: document.documentElement.clientWidth,
      serviceVisible: document.querySelector<HTMLElement>('.service-layer')?.dataset.visible,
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

test.describe('Cognexa markup', () => {
  test('carries the original copy after the service layer', async ({ page }) => {
    await page.goto(SCENELESS);
    const order = await page.evaluate(() => {
      const el = document.querySelector('.cognexa');
      return [el?.previousElementSibling?.className, el?.nextElementSibling?.className];
    });
    // Since M13 the copy layers sit inside <main>, just before the runways.
    expect(order).toEqual(['service-layer', 'runways']);
    const root = page.locator('.cognexa');
    await expect(root).toHaveAttribute('data-visible', /true|false/);
    await expect(root.locator('.cognexa__shade')).toHaveCount(1);
    await expect(root.locator('.cognexa__cross')).toHaveCount(4);
    await expect(root.locator('.cognexa__rect-line')).toHaveCount(4);
    await expect(root.locator('h2.cognexa__lead')).toHaveText(
      'Where our AI search work comes from',
    );
    const logo = root.locator('a.cognexa__logo');
    await expect(logo).toHaveAttribute('href', 'https://www.cognexa.co.za');
    await expect(logo).toHaveAttribute('target', '_blank');
    await expect(logo).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(logo).toHaveAttribute('aria-label', 'Visit cognexa.co.za');
    await expect(logo.locator('.cognexa__wordmark')).toHaveText('Cognexa');
    const svg = logo.locator('svg.cognexa__arrow');
    await expect(svg).toHaveAttribute('viewBox', '0 0 80 60');
    await expect(svg).toHaveAttribute('aria-hidden', 'true');
    await expect(svg.locator('path')).toHaveCount(3);
    const text = await root
      .locator('.cognexa__text')
      .evaluate((el) => el.textContent?.replace(/\s+/g, ' ').trim());
    expect(text).toBe(
      'We build AI systems for a living. That’s our second company, cognexa.co.za. It’s why optimising for AI search (ChatGPT, Perplexity, Google AI Overviews) ships with every engagement here instead of appearing as a line item.',
    );
    const link = root.locator('a.cognexa__link');
    await expect(link).toHaveText('cognexa.co.za');
    await expect(link).toHaveAttribute('href', 'https://www.cognexa.co.za');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await root.locator('.cognexa__en').evaluate((el) => el.textContent)).toBe(
      'AUTOMATION\nAI SEARCH OPTIMISATION\nCUSTOM AI BUILDS',
    );
  });
});

test.describe('Cognexa scroll', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  for (const phone of [false, true]) {
    test(`runways, sections, rail and theme at ${phone ? '375×812' : '1024×768'}`, async ({
      browser,
    }) => {
      test.setTimeout(90_000);
      const { context, page } = await openContext(browser, phone);
      const want = phone ? PHONE : DESKTOP;
      const g = await geometry(page);
      expect(Math.abs(g.s - want.s), 'S').toBeLessThan(1);
      expect(Math.abs(g.c - want.c), 'C').toBeLessThan(1);
      expect(Math.abs(g.ch - want.ch), 'h(C)').toBeLessThan(1);
      expect(Math.abs(g.ledger - want.ledger), 'ledger').toBeLessThan(1);
      // The ledger follows the Cognexa runway directly, with no top margin.
      expect(Math.abs(g.ledger - (g.c + g.ch))).toBeLessThan(1);
      await expect(page.locator('.ledger')).toHaveCSS('margin-top', '0px');

      const start = g.s + 2 * g.vh;
      const samples: Array<[number, string, boolean]> = [
        [start - 3, 'service', true],
        [start + 3, 'cognexa', false],
        [g.c - g.vh, 'cognexa', false],
        [g.c + 0.71 * g.vh, 'cognexa', false],
        [g.c + 0.9 * g.vh + 3, 'footer', false],
      ];
      // Down, then back up: the boundaries are the same both ways.
      for (const list of [samples, [...samples].reverse()]) {
        for (const [y, section, rail] of list) {
          await holdAt(page, y);
          await expect
            .poll(async () => {
              const s = await layerState(page);
              return `${s.section} ${s.rail} ${s.light}`;
            })
            .toBe(`${section} ${rail} false`);
        }
      }
      await context.close();
    });
  }

  test('header hides on the way down from S + 2vh', async ({ browser }) => {
    const { context, page } = await openContext(browser, false);
    const g = await geometry(page);
    const start = g.s + 2 * g.vh;
    const hidden = async () => (await layerState(page)).headerHidden;
    // Still over the service scene: stays.
    await holdAt(page, start - 80);
    await holdAt(page, start - 20);
    await expect.poll(hidden).toBe('false');
    await holdAt(page, start + 20);
    await holdAt(page, start + 80);
    await expect.poll(hidden).toBe('true');
    await holdAt(page, start + 40);
    await expect.poll(hidden).toBe('false');
    await context.close();
  });

  test('a release before C − vh settles on the search stop, after it on Cognexa', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const { context, page } = await openContext(browser, false);
    const g = await geometry(page);
    const cases: Array<[number, number | null]> = [
      [g.c - g.vh - 20, g.s + 1.4 * g.vh],
      [g.c - g.vh + 20, g.c + 0.71 * g.vh],
      [g.c + 0.95 * g.vh, null],
    ];
    for (const [from, to] of cases) {
      await page.evaluate((y) => {
        const lenis = window.__px?.engine.lenis;
        lenis?.start();
        lenis?.scrollTo(y, { immediate: true, force: true });
      }, from);
      await page.mouse.move(500, 400);
      await page.mouse.wheel(0, 2);
      if (to === null) {
        await page.waitForTimeout(2000);
        const y = await page.evaluate(() => window.scrollY);
        expect(Math.abs(y - from), `free at ${from}`).toBeLessThan(40);
        continue;
      }
      await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 })
        .toBeGreaterThan(to - 2);
      await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 })
        .toBeLessThan(to + 2);
    }
    await context.close();
  });

  test('the layer, shade and frame fade across the runway (§3.2)', async ({ browser }) => {
    test.setTimeout(90_000);
    const { context, page } = await openContext(browser, false);
    const g = await geometry(page);
    const start = await layerState(page);
    expect(start.opacity).toBe(0);
    expect(start.visible).toBe('false');
    expect(start.inert).toBe(true);
    // Before C − vh the raw progress is 0: nothing shows during the peel.
    await holdAt(page, g.c - g.vh - 5);
    await expect.poll(async () => (await layerState(page)).section).toBe('cognexa');
    expect((await layerState(page)).opacity).toBe(0);

    for (const c of [0.18, 0.25, 0.39, 0.6, 0.9, 0.95, 0.99]) {
      await holdAt(page, g.c - g.vh + c * g.ch);
      const want = opacityOf(c);
      await expect
        .poll(async () => Math.abs((await layerState(page)).opacity - want), {
          message: `opacity at ${c}`,
        })
        .toBeLessThan(0.005);
      const s = await layerState(page);
      // The frame's --progress carries the same value (style.opacity rounds it).
      expect(Math.abs(s.progress - s.opacity)).toBeLessThan(1e-5);
      expect(s.visible).toBe(String(s.opacity > 0.01));
      expect(s.inert).toBe(!(s.opacity > 0.01));
      // Frame: 100 px larger than the viewport at 0, 100 px smaller at 1, centred.
      const w = s.layoutWidth + 100 - 200 * s.opacity;
      const h = g.vh + 100 - 200 * s.opacity;
      const [x, y, fw, fh] = s.frame;
      expect(Math.abs((fw ?? 0) - w), `frame w at ${c}`).toBeLessThan(1);
      expect(Math.abs((fh ?? 0) - h), `frame h at ${c}`).toBeLessThan(1);
      expect(Math.abs((x ?? 0) - (s.layoutWidth - w) / 2)).toBeLessThan(1);
      expect(Math.abs((y ?? 0) - (g.vh - h) / 2)).toBeLessThan(1);
    }
    // Shade over the whole viewport.
    const shade = await page.locator('.cognexa__shade').boundingBox();
    expect(shade).toEqual({ x: 0, y: 0, width: 1024, height: 768 });
    await expect(page.locator('.cognexa__shade')).toHaveCSS(
      'background-color',
      'rgba(5, 7, 10, 0.86)',
    );

    // Footer: forced off, service layer off too.
    await holdAt(page, g.c + 0.9 * g.vh + 3);
    await expect.poll(async () => (await layerState(page)).section).toBe('footer');
    let s = await layerState(page);
    expect(s.opacity).toBe(0);
    expect(s.visible).toBe('false');
    expect(s.inert).toBe(true);
    expect(s.serviceVisible).toBe('false');
    // And back.
    await holdAt(page, g.c + 0.71 * g.vh);
    await expect.poll(async () => (await layerState(page)).opacity).toBeGreaterThan(0.6);
    s = await layerState(page);
    expect(s.inert).toBe(false);
    expect(s.visible).toBe('true');
    await context.close();
  });

  test('links take focus only while the layer shows', async ({ browser }) => {
    const { context, page } = await openContext(browser, false);
    const g = await geometry(page);
    const focusable = () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>('.cognexa a')).map((a) => {
          a.focus();
          return document.activeElement === a;
        }),
      );
    expect(await focusable()).toEqual([false, false]);
    await holdAt(page, g.c + 0.71 * g.vh);
    await expect.poll(async () => (await layerState(page)).visible).toBe('true');
    expect(await focusable()).toEqual([true, true]);
    await context.close();
  });
});

type Box = Array<number | null>;

/** ±2 px on position and width, ±4 px on heights; null skips a value. */
function expectBox(got: number[] | null | undefined, want: Box, label: string): void {
  expect(got, label).toBeTruthy();
  want.forEach((v, i) => {
    if (v === null) return;
    expect(Math.abs((got?.[i] ?? 0) - v), `${label}[${i}] = ${got?.[i]}`).toBeLessThan(
      i === 3 ? 4 : 2,
    );
  });
}

async function measure(browser: Browser, phone: boolean) {
  const { context, page } = await openContext(browser, phone);
  const g = await geometry(page);
  await holdAt(page, g.c + 0.71 * g.vh);
  await expect.poll(async () => (await layerState(page)).opacity).toBe(1);
  const got = await page.evaluate(() => {
    const box = (s: string) => {
      const r = document.querySelector(s)?.getBoundingClientRect();
      return r ? [r.x, r.y, r.width, r.height] : null;
    };
    const style = (s: string) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const c = getComputedStyle(el);
      return [
        c.fontFamily.split(',')[0],
        c.fontWeight,
        c.fontSize,
        c.lineHeight,
        c.letterSpacing,
        c.color,
      ].join(' | ');
    };
    return {
      layoutWidth: document.documentElement.clientWidth,
      root: box('.cognexa'),
      frame: box('.cognexa__frame'),
      top: box('.cognexa__rect-line--top'),
      left: box('.cognexa__rect-line--left'),
      content: box('.cognexa__content'),
      main: box('.cognexa__main'),
      lead: box('.cognexa__lead'),
      logo: box('.cognexa__logo'),
      word: box('.cognexa__wordmark'),
      arrow: box('.cognexa__arrow'),
      text: box('.cognexa__text'),
      link: box('.cognexa__link'),
      en: box('.cognexa__en'),
      styles: {
        lead: style('.cognexa__lead'),
        word: style('.cognexa__wordmark'),
        text: style('.cognexa__text'),
        link: style('.cognexa__link'),
        en: style('.cognexa__en'),
      },
      before: (() => {
        const el = document.querySelector('.cognexa__main');
        const c = el ? getComputedStyle(el, '::before') : null;
        return c ? [c.content, c.top, c.left, c.bottom, c.right].join(' ') : null;
      })(),
    };
  });
  await context.close();
  return got;
}

test.describe('Cognexa layout', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('matches the original at 1024×768', async ({ browser }) => {
    test.setTimeout(60_000);
    const got = await measure(browser, false);
    // The original was measured with a 15 px classic scrollbar (layout width 1009); headless
    // Chromium has none. Boxes spanning the width grow by the difference, the 4 % padding of
    // the main column follows the content width, and the list sits at the right edge.
    expect(got.layoutWidth).toBe(1024);
    const lw = got.layoutWidth;
    const pad = 0.04 * (lw - 100);
    const x = 50 + pad;
    expectBox(got.root, [0, 0, lw, 768], 'root');
    expectBox(got.frame, [50, 50, lw - 100, 668], 'frame');
    expectBox(got.top, [70, 62.5, lw - 140, 1], 'line top');
    expectBox(got.left, [62.5, 70, 1, 628], 'line left');
    expectBox(got.content, [50, 274.7, lw - 100, 218.6], 'content');
    expectBox(got.main, [50, 274.7, pad + 560.3, 218.6], 'main');
    expectBox(got.lead, [x, 274.7, 560.3, 13], 'lead');
    expectBox(got.logo, [x, 309.7, 495.1, 92.2], 'logo');
    expectBox(got.word, [x, 309.7, 421.9, 92.2], 'wordmark');
    expectBox(got.arrow, [x + 443.9, 336.6, 51.2, 38.4], 'arrow');
    expectBox(got.text, [x, 419.8, 560.3, 73.5], 'text');
    expectBox(got.link, [x + 413.8, 423.5, 99, 18], 'link');
    expectBox(got.en, [lw - 50 - 220, 523.3, 220, 57], 'en');
    expect(got.styles.lead).toBe(
      '"IBM Plex Mono" | 700 | 10px | normal | 2.2px | rgb(46, 230, 255)',
    );
    expect(got.styles.word).toBe(
      'Archivo | 700 | 102.4px | 92.16px | -2.048px | rgb(242, 245, 247)',
    );
    expect(got.styles.text).toBe('Inter | 400 | 14px | 24.5px | 0.07px | rgb(214, 221, 227)');
    expect(got.styles.link).toContain('rgb(46, 230, 255)');
    expect(got.styles.en).toBe('"IBM Plex Mono" | 400 | 10px | 19px | 2.2px | rgb(116, 129, 140)');
  });

  test('matches the original at 375×812', async ({ browser }) => {
    test.setTimeout(60_000);
    const got = await measure(browser, true);
    expectBox(got.root, [0, 0, 375, 812], 'root');
    expectBox(got.frame, [50, 50, 275, 712], 'frame');
    expectBox(got.top, [70, 62.5, 235, 1], 'line top');
    expectBox(got.left, [62.5, 70, 1, 672], 'line left');
    expectBox(got.content, [20, 274.9, 335, 262.3], 'content');
    expectBox(got.main, [20, 274.9, 335, 262.3], 'main');
    expectBox(got.lead, [20, 274.9, 335, 34], 'lead');
    expectBox(got.logo, [20, 324.9, 262.1, 47.3], 'logo');
    expectBox(got.word, [20, 324.9, 216.3, 47.3], 'wordmark');
    expectBox(got.arrow, [248.3, 335.8, 33.8, 25.3], 'arrow');
    expectBox(got.text, [20, 390.1, 335, 147], 'text');
    expectBox(got.link, [143.4, 418.3, 99, 18], 'link');
    expectBox(got.en, [69, 567.1, 286, 74.1], 'en');
    expect(got.styles.lead).toBe(
      '"IBM Plex Mono" | 700 | 13px | normal | 1.82px | rgb(46, 230, 255)',
    );
    expect(got.styles.word).toBe('Archivo | 700 | 52.5px | 47.25px | -1.05px | rgb(242, 245, 247)');
    expect(got.styles.en).toBe(
      '"IBM Plex Mono" | 400 | 13px | 24.7px | 1.56px | rgb(116, 129, 140)',
    );
    // The soft band behind the copy: −30 / −12vw / −26 / −12vw.
    expect(got.before).toBe('"" -30px -45px -26px -45px');
  });
});

test.describe('Cognexa without the 3D stage', () => {
  for (const mode of ['reduced motion', 'no JS'] as const) {
    test(`sits in the page flow with the list visible (${mode})`, async ({ browser }) => {
      const context = await browser.newContext(
        mode === 'no JS' ? { javaScriptEnabled: false } : { reducedMotion: 'reduce' },
      );
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        // Without scripts the ledger photo loads eagerly from its remote host, which a sandboxed
        // run may not reach; that is the network, not the page.
        if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
          errors.push(m.text());
        }
      });
      await page.goto('/experience?debug');
      if (mode === 'reduced motion') await expect(page.locator('body')).toHaveClass(/no-3d/);
      // No trail on the static page.
      await expect(page.locator('.binary-trail')).toHaveCount(0);
      const root = page.locator('.cognexa');
      await expect(root).toHaveCSS('position', 'relative');
      await expect(root).toHaveCSS('opacity', '1');
      await expect(root).toHaveCSS('background-color', 'rgb(13, 15, 18)');
      await expect(root).not.toHaveAttribute('inert', /.*/);
      await expect(root.locator('.cognexa__shade')).toBeHidden();
      await expect(root.locator('.cognexa__frame')).toBeHidden();
      await expect(root.locator('.cognexa__content')).toHaveCSS('position', 'static');
      await expect(root.locator('.cognexa__main')).toHaveCSS('position', 'static');
      // Deliberate fix (§9.3): the list follows the copy instead of hiding under the ledger.
      const en = root.locator('.cognexa__en');
      await expect(en).toHaveCSS('position', 'static');
      await expect(en).toHaveCSS('white-space', 'pre-wrap');
      await en.scrollIntoViewIfNeeded();
      await expect(en).toBeVisible();
      const boxes = await page.evaluate(() => {
        const b = (s: string) => {
          const r = document.querySelector(s)?.getBoundingClientRect();
          return r ? { top: r.top, bottom: r.bottom } : { top: 0, bottom: 0 };
        };
        return {
          root: b('.cognexa'),
          main: b('.cognexa__main'),
          en: b('.cognexa__en'),
          ledger: b('.ledger'),
        };
      });
      expect(boxes.en.top).toBeGreaterThanOrEqual(boxes.main.bottom + 29);
      expect(boxes.en.bottom).toBeLessThanOrEqual(boxes.root.bottom);
      expect(boxes.ledger.top).toBeGreaterThanOrEqual(boxes.root.bottom - 1);
      // The element at the list's centre is the list itself, not the ledger.
      const hit = await en.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const at = document.elementFromPoint(r.x + 10, r.y + r.height / 2);
        return at === el || el.contains(at);
      });
      expect(hit).toBe(true);
      await expect(root.locator('a.cognexa__logo')).toBeVisible();
      expect(errors).toEqual([]);
      await context.close();
    });
  }
});

interface TrailProbe {
  count: number;
  alpha: number;
  width: number;
  height: number;
  /** Bounding box of drawn pixels in CSS px, or null when the canvas is clear. */
  bbox: [number, number, number, number] | null;
}

const probeTrail = (page: Page): Promise<TrailProbe> =>
  page.evaluate(() => {
    const trail = window.__trail;
    if (!trail) throw new Error('no trail');
    const c = trail.canvas;
    const ctx = c.getContext('2d');
    const data = ctx?.getImageData(0, 0, c.width, c.height).data;
    const scale = c.width / window.innerWidth;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    if (data) {
      for (let y = 0; y < c.height; y += 2) {
        for (let x = 0; x < c.width; x += 2) {
          if ((data[(y * c.width + x) * 4 + 3] ?? 0) > 8) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
        }
      }
    }
    return {
      count: trail.glyphCount,
      alpha: trail.alpha,
      width: c.width,
      height: c.height,
      bbox:
        x0 === Infinity
          ? null
          : ([x0 / scale, y0 / scale, x1 / scale, y1 / scale] as [number, number, number, number]),
    };
  });

test.describe('binary trail', () => {
  test.skip(({ isMobile }) => isMobile, 'pointer moves; one run is enough');

  test('draws columns behind the pointer and fades out over the ledger (§7)', async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({
      viewport: { width: 1024, height: 768 },
      deviceScaleFactor: 3,
    });
    const page = await context.newPage();
    await page.goto(SCENELESS);
    await page.evaluate(() => window.__px?.ready);
    const canvas = page.locator('canvas.binary-trail');
    await expect(canvas).toHaveCount(1);
    await expect(canvas).toHaveAttribute('aria-hidden', 'true');
    await expect(canvas).toHaveCSS('position', 'fixed');
    await expect(canvas).toHaveCSS('z-index', '5');
    await expect(canvas).toHaveCSS('pointer-events', 'none');
    // Backing store at min(2, DPR).
    let t = await probeTrail(page);
    expect([t.width, t.height]).toEqual([2048, 1536]);
    expect(t.count).toBe(0);

    const g = await geometry(page);
    await holdAt(page, g.c + 0.71 * g.vh);
    await expect.poll(async () => (await probeTrail(page)).alpha).toBeGreaterThan(0.99);

    // Sub-pixel moves spawn nothing.
    await page.mouse.move(300, 300);
    for (let i = 1; i <= 10; i++) await page.mouse.move(300 + i * 0.5, 300);
    expect((await probeTrail(page)).count).toBe(0);

    // 20 moves from (200, 300) to (580, 395): glyphs behind and below the path.
    await page.mouse.move(200, 300);
    for (let i = 1; i <= 20; i++) await page.mouse.move(200 + i * 19, 300 + i * 4.75);
    await page.waitForTimeout(250);
    t = await probeTrail(page);
    expect(t.count).toBeGreaterThan(20);
    expect(t.count).toBeLessThanOrEqual(MAX_GLYPHS);
    expect(t.bbox).not.toBeNull();
    const [x0, y0, x1, y1] = t.bbox ?? [0, 0, 0, 0];
    expect(x0).toBeGreaterThan(120);
    expect(x1).toBeLessThan(600);
    expect(y0).toBeGreaterThan(260);
    expect(y1).toBeLessThan(540);

    // Fast moves: never more than the cap.
    for (let i = 0; i < 120; i++)
      await page.mouse.move(100 + ((i * 97) % 800), 100 + (i % 2) * 500);
    expect((await probeTrail(page)).count).toBeLessThanOrEqual(MAX_GLYPHS);

    // Glyphs expire within 1.6 s (plus the typing delay) and the canvas clears.
    await expect.poll(async () => (await probeTrail(page)).count, { timeout: 5000 }).toBe(0);
    expect((await probeTrail(page)).bbox).toBeNull();

    // Over the ledger: faded out, nothing drawn even when the pointer moves.
    await holdAt(page, g.c + 1.2 * g.vh);
    await expect.poll(async () => (await probeTrail(page)).alpha).toBeLessThan(0.01);
    for (let i = 0; i < 10; i++) await page.mouse.move(300 + i * 20, 300);
    await page.waitForTimeout(200);
    t = await probeTrail(page);
    expect(t.count).toBe(0);
    expect(t.bbox).toBeNull();
    await context.close();
  });

  test('is not created under reduced motion', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(SCENELESS);
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    await expect(page.locator('.binary-trail')).toHaveCount(0);
    expect(await page.evaluate(() => window.__trail ?? null)).toBeNull();
    await context.close();
  });
});

interface GateProbe {
  programs: number;
  gates: { serviceOpaque: boolean; blackOut: boolean; offScreen: boolean };
  renders: { main: number; mission: number; service: number; frames: number };
  version: number;
  dive: { cognexaIn: number; cognexaView: number; cognexaFade: number };
}

const probeGates = (page: Page): Promise<GateProbe> =>
  page.evaluate(() => {
    const stage = window.__px?.stage;
    if (!stage) throw new Error('no stage');
    const media = (stage as unknown as { layers: Array<{ serviceVersion?: number }> }).layers.find(
      (l) => l.serviceVersion !== undefined,
    );
    return {
      programs: stage.renderer.info.programs?.length ?? -1,
      gates: { ...stage.gates },
      renders: { ...stage.renderCounts },
      version: media?.serviceVersion ?? -1,
      dive: {
        cognexaIn: stage.dive.cognexaIn,
        cognexaView: stage.dive.cognexaView,
        cognexaFade: stage.dive.cognexaFade,
      },
    };
  });

/** The largest RGB value in a 4×4 grid of the service target, in 0–255 units. */
const serviceTargetMax = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const stage = window.__px?.stage;
    if (!stage) throw new Error('no stage');
    const target = (
      stage as unknown as {
        targets: {
          service: { width: number; height: number; texture: { type: number } };
        };
      }
    ).targets.service;
    const r = stage.renderer;
    const half = target.texture.type !== 1009; // UnsignedByteType
    const toFloat = (h: number) => {
      const e = (h >> 10) & 0x1f;
      const m = h & 0x3ff;
      const v = e === 0 ? m * 2 ** -24 : (1 + m / 1024) * 2 ** (e - 15);
      return h & 0x8000 ? -v : v;
    };
    let max = 0;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const x = Math.floor(((i + 0.5) / 4) * target.width);
        const y = Math.floor(((j + 0.5) / 4) * target.height);
        const px = half ? new Uint16Array(4) : new Uint8Array(4);
        r.readRenderTargetPixels(target as never, x, y, 1, 1, px);
        for (let k = 0; k < 3; k++) {
          const v = half ? toFloat(px[k] ?? 0) * 255 : (px[k] ?? 0);
          max = Math.max(max, v);
        }
      }
    }
    return max;
  });

test.describe('render gates', () => {
  test.skip(({ isMobile }) => isMobile, 'the stage is the same on both; one run is enough');

  test('stop the hidden scenes and the loop, and resume on the way back (§6)', async ({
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
    await page.goto('/experience?debug');
    await page.evaluate(() => window.__px?.ready);
    const slow = { timeout: 150_000 };
    const g = await geometry(page);
    const vt = await page.evaluate(() => window.__px?.engine.runways.span('vision').start ?? 0);
    const start = await probeGates(page);
    expect(start.gates).toEqual({ serviceOpaque: false, blackOut: false, offScreen: false });
    expect(start.renders.main).toBeGreaterThan(0);

    /** Counters after `ms`, minus counters before. */
    const advance = async (ms: number) => {
      const a = await probeGates(page);
      await page.waitForTimeout(ms);
      const b = await probeGates(page);
      return {
        main: b.renders.main - a.renders.main,
        mission: b.renders.mission - a.renders.mission,
        service: b.renders.service - a.renders.service,
        frames: b.renders.frames - a.renders.frames,
        version: b.version - a.version,
        gates: b.gates,
      };
    };

    // A: the service scene covers the screen; main and light scenes stop.
    await holdAt(page, g.s);
    await expect.poll(async () => (await probeGates(page)).gates.serviceOpaque, slow).toBe(true);
    let d = await advance(2500);
    expect(d.gates.serviceOpaque).toBe(true);
    expect(d.main).toBe(0);
    expect(d.mission).toBe(0);
    expect(d.service).toBeGreaterThan(0);
    expect(d.version).toBeGreaterThan(0);

    // B: the reel has peeled and faded; the service scene and its art stop, the target is black.
    await holdAt(page, g.c + 0.71 * g.vh);
    await expect.poll(async () => (await probeGates(page)).gates.blackOut, slow).toBe(true);
    const settled = await probeGates(page);
    expect(settled.dive.cognexaIn).toBeGreaterThan(0.99);
    expect(settled.dive.cognexaView).toBeGreaterThanOrEqual(0.995);
    expect(settled.dive.cognexaFade).toBe(1);
    d = await advance(2500);
    expect(d.service).toBe(0);
    expect(d.version).toBe(0);
    expect(d.main).toBe(0);
    expect(d.frames).toBeGreaterThan(0);
    expect(await serviceTargetMax(page)).toBeLessThanOrEqual(1);

    // C: the stage is a full viewport past the ledger top; no frames at all.
    await holdAt(page, g.ledger + g.vh + 50);
    await expect.poll(async () => (await probeGates(page)).gates.offScreen).toBe(true);
    await page.waitForTimeout(300);
    d = await advance(2500);
    expect(d.frames).toBe(0);

    // Back up: each resumes.
    await holdAt(page, g.c + 0.71 * g.vh);
    await expect.poll(async () => (await probeGates(page)).gates.offScreen).toBe(false);
    d = await advance(2000);
    expect(d.frames).toBeGreaterThan(0);
    await holdAt(page, g.s + 1.4 * g.vh);
    await expect.poll(async () => (await probeGates(page)).gates.blackOut, slow).toBe(false);
    d = await advance(2500);
    expect(d.service).toBeGreaterThan(0);
    expect(d.version).toBeGreaterThan(0);
    await holdAt(page, vt);
    await expect.poll(async () => (await probeGates(page)).gates.serviceOpaque, slow).toBe(false);
    d = await advance(2500);
    expect(d.main).toBeGreaterThan(0);
    expect(d.mission).toBeGreaterThan(0);

    // Nothing compiled after the warm-up, and no errors.
    expect((await probeGates(page)).programs).toBe(start.programs);
    expect(errors).toEqual([]);
    await context.close();
  });

  test('without the gates the service target is just as black at the Cognexa stop', async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const page = await context.newPage();
    await page.goto('/experience?debug&no-gate');
    await page.evaluate(() => window.__px?.ready);
    const g = await geometry(page);
    await holdAt(page, g.c + 0.71 * g.vh);
    await expect
      .poll(
        async () => {
          const p = await probeGates(page);
          return p.dive.cognexaFade >= 1 && p.dive.cognexaView >= 0.995 && p.dive.cognexaIn > 0.99;
        },
        { timeout: 150_000 },
      )
      .toBe(true);
    const p = await probeGates(page);
    expect(p.gates).toEqual({ serviceOpaque: false, blackOut: false, offScreen: false });
    const before = p.renders.service;
    await page.waitForTimeout(1500);
    // Still drawing the scene, and what it draws is black to 8-bit precision.
    expect((await probeGates(page)).renders.service).toBeGreaterThan(before);
    expect(await serviceTargetMax(page)).toBeLessThanOrEqual(1);
    await context.close();
  });
});
