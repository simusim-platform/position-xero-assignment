import { expect, test, type Browser, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import { outlineGeometry } from '../src/gl/hero/glass-x';
import {
  calcInProgress,
  lineReveal,
  maskHeight,
  missionInProgress,
  mvFade,
  mvMagnet,
  mvVisible,
  worksOutroProgress,
} from '../src/ui/mission';
import type { RunwayName, RunwayRegistry } from '../src/scroll/registry';

/**
 * M8: works outro, mission copy, light theme. Numbers from docs/spec/m8-mission.md.
 * HTML and timing checks load the page without scene layers (`?no-scenes`); the scene test
 * runs the full stage, which is software-rendered here at a few frames a second.
 */
const SCENELESS = '/experience?no-scenes';

interface Geometry {
  vh: number;
  wo: number;
  mi: number;
  ca: number;
}
/** Runway tops (works-outro, mission-in, calc) measured on the original (spec §2.1). */
const DESKTOP: Geometry = { vh: 768, wo: 7703.2, mi: 8778.4, ca: 11159.2 };
const PHONE: Geometry = { vh: 812, wo: 8138.8, mi: 9275.6, ca: 11792.8 };

function runwaysFor(g: Geometry): RunwayRegistry {
  const spans: Partial<Record<RunwayName, { start: number; end: number }>> = {
    'works-outro': { start: g.wo, end: g.wo + 1.4 * g.vh },
    'mission-in': { start: g.mi, end: g.mi + g.vh },
    calc: { start: g.ca, end: g.ca + 2.6 * g.vh },
  };
  return {
    span: (name: RunwayName) => spans[name] ?? { start: 0, end: 0 },
  } as unknown as RunwayRegistry;
}

/** The spec's formulas (§2.2), written out independently of the code under test. */
const expected = (g: Geometry, y: number) => {
  const c = (v: number) => Math.min(1, Math.max(0, v));
  return {
    worksOutro: c((y - (g.wo - g.vh)) / (1.4 * g.vh)),
    missionIn: c((y - (g.mi - g.vh)) / g.vh),
    calcIn: c((y - (g.ca - g.vh)) / g.vh),
  };
};

test.describe('mission maths', () => {
  test('progress values at the scroll map positions (1024×768 and 375×812)', () => {
    const desk = runwaysFor(DESKTOP);
    const at = (y: number) => ({
      wo: worksOutroProgress(desk, y, 768),
      mi: missionInProgress(desk, y, 768),
      ca: calcInProgress(desk, y, 768),
    });
    expect(at(6935.2).wo).toBeCloseTo(0, 4);
    expect(at(7204.0).wo).toBeCloseTo(0.25, 3);
    expect(at(7472.8).wo).toBeCloseTo(0.5, 3);
    expect(at(7741.6).wo).toBeCloseTo(0.75, 3);
    expect(at(8010.4).wo).toBeCloseTo(1, 4);
    expect(at(8010.4).mi).toBeCloseTo(0, 4);
    expect(at(8087.2).mi).toBeCloseTo(0.1, 3);
    expect(at(8394.4).mi).toBeCloseTo(0.5, 3);
    expect(at(8778.4).mi).toBeCloseTo(1, 4);
    expect(at(10391.2).ca).toBeCloseTo(0, 4);
    expect(at(10775.2).ca).toBeCloseTo(0.5, 3);
    expect(at(11143.8).ca).toBeCloseTo(0.98, 2);
    // worksOutro reaches 1 exactly where missionIn starts.
    expect(at(8010.4).wo).toBe(1);
    expect(at(8011).mi).toBeGreaterThan(0);

    const phone = runwaysFor(PHONE);
    expect(worksOutroProgress(phone, 7326.8, 812)).toBeCloseTo(0, 4);
    expect(worksOutroProgress(phone, 7895.2, 812)).toBeCloseTo(0.5, 3);
    expect(worksOutroProgress(phone, 8463.6, 812)).toBeCloseTo(1, 4);
    expect(missionInProgress(phone, 8544.8, 812)).toBeCloseTo(0.1, 3);
    expect(missionInProgress(phone, 8869.6, 812)).toBeCloseTo(0.5, 3);
    expect(missionInProgress(phone, 9275.6, 812)).toBeCloseTo(1, 4);
    expect(calcInProgress(phone, 10980.8, 812)).toBeCloseTo(0, 4);
    expect(calcInProgress(phone, 11386.8, 812)).toBeCloseTo(0.5, 3);
    expect(calcInProgress(phone, 11776.6, 812)).toBeCloseTo(0.98, 3);
  });

  test('magnet, line reveals, exit fade and mask follow §9.2', () => {
    // Settled shown progress (§9.3).
    const settled: Array<[number, number]> = [
      [0, 0],
      [0.1, 0.07],
      [0.3, 0.21],
      [0.4999, 0.35],
      [0.5, 0.65],
      [0.75, 0.825],
      [1, 1],
    ];
    for (const [m, o] of settled) expect(mvMagnet(m), `m ${m}`).toBeCloseTo(o, 3);
    // Line starts 0, 0.2667, 0.5333; 0.1 ramp; ease-out cubic.
    expect(lineReveal(0.05, 0, 3)).toBeCloseTo(1 - 0.5 ** 3, 6);
    expect(lineReveal(0.1, 0, 3)).toBe(1);
    expect(lineReveal(0.2666, 1, 3)).toBe(0);
    expect(lineReveal(0.3167, 1, 3)).toBeCloseTo(1 - 0.5 ** 3, 2);
    expect(lineReveal(0.53, 2, 3)).toBe(0);
    expect(lineReveal(0.65, 2, 3)).toBe(1);
    expect(mvFade(0)).toBe(1);
    expect(mvFade(0.25)).toBe(0.5);
    expect(mvFade(0.5)).toBe(0);
    expect(mvFade(0.9)).toBe(0);
    expect(mvVisible(0.02, 0)).toBe(false);
    expect(mvVisible(0.021, 0)).toBe(true);
    expect(mvVisible(1, 0.979)).toBe(true);
    expect(mvVisible(1, 0.98)).toBe(false);
    expect(maskHeight(0.015)).toBe(0);
    expect(maskHeight(0.5)).toBeCloseTo(48.5, 6);
    expect(maskHeight(1)).toBeCloseTo(98.5, 6);
  });

  test('outline geometry: 27 segments per half at the cap planes', () => {
    const square: Array<[number, number]> = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0.5, 1.5],
      [0, 1],
      [-0.5, 0.5],
      [-1, 0],
      [-1, -1],
      [0, -1],
    ];
    const pos = outlineGeometry(square).getAttribute('position');
    expect(pos.count).toBe(54);
    const zs = new Set(Array.from({ length: pos.count }, (_, i) => pos.getZ(i).toFixed(3)));
    expect([...zs].sort()).toEqual(['-0.053', '0.053']);
    // Segment 8 closes the front contour: last point back to the first.
    expect([pos.getX(16), pos.getY(16), pos.getX(17), pos.getY(17)]).toEqual([0, -1, 0, 0]);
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

/** Runway tops measured in the page (they match the spec to 0.1 px, see the layout test). */
const tops = (page: Page) =>
  page.evaluate(() => {
    const r = window.__px?.engine.runways;
    return {
      vh: window.innerHeight,
      wo: r?.span('works-outro').start ?? 0,
      mi: r?.span('mission-in').start ?? 0,
      ms: r?.span('mission').start ?? 0,
      ca: r?.span('calc').start ?? 0,
    };
  });

const readScroll = (page: Page) =>
  page.evaluate(() => {
    const s = window.__px?.stage?.scroll;
    const mv = document.querySelector<HTMLElement>('.mv--mission');
    return {
      section: document.body.dataset.section,
      light: document.body.dataset.light,
      worksOutro: s?.worksOutro ?? -1,
      missionIn: s?.missionIn ?? -1,
      calcIn: s?.calcIn ?? -1,
      visible: mv?.dataset.visible,
      mask: parseFloat(mv?.style.getPropertyValue('--mask-height') ?? 'NaN'),
    };
  });

/**
 * [scrollY, section, light, mv visible]: each event of §2.4 sampled a few px either side
 * (M2 switches sections 2 px after the edge, so a snap that stops a pixel short still counts).
 */
function eventSamples(g: Geometry): Array<[number, string, string, string]> {
  const woStart = g.wo - g.vh;
  const miStart = g.mi - g.vh;
  const caStart = g.ca - g.vh;
  const vis0 = miStart + 0.02 * g.vh;
  const vis1 = caStart + 0.98 * g.vh;
  return [
    [woStart - 4, 'works', 'false', 'false'],
    [woStart + 3, 'works_outro', 'false', 'false'],
    [woStart + 0.25 * 1.4 * g.vh, 'works_outro', 'false', 'false'],
    [woStart + 0.5 * 1.4 * g.vh, 'works_outro', 'false', 'false'],
    [woStart + 0.75 * 1.4 * g.vh, 'works_outro', 'false', 'false'],
    [miStart - 4, 'works_outro', 'false', 'false'],
    [miStart + 3, 'mission_in', 'true', 'false'],
    [vis0 - 3, 'mission_in', 'true', 'false'],
    [vis0 + 3, 'mission_in', 'true', 'true'],
    [g.wo + 0.5 * g.vh, 'mission_in', 'true', 'true'],
    [miStart + 0.5 * g.vh, 'mission_in', 'true', 'true'],
    [g.mi - 4, 'mission_in', 'true', 'true'],
    [g.mi + 3, 'mission', 'true', 'true'],
    [caStart - 4, 'mission', 'true', 'true'],
    [caStart + 3, 'calc', 'true', 'true'],
    [caStart + 0.5 * g.vh, 'calc', 'true', 'true'],
    [vis1 - 4, 'calc', 'true', 'true'],
    [vis1 + 4, 'calc', 'true', 'false'],
    [g.ca, 'calc', 'true', 'false'],
  ];
}

async function checkEvents(browser: Browser, phone: boolean): Promise<void> {
  const context = await browser.newContext(
    phone
      ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1024, height: 768 } },
  );
  const page = await context.newPage();
  await page.goto(SCENELESS);
  await page.evaluate(() => window.__px?.stage?.ready);
  await page.evaluate(() => document.fonts.ready);
  const g = phone ? PHONE : DESKTOP;
  const got = await tops(page);
  expect(Math.abs(got.wo - g.wo), 'works-outro top').toBeLessThan(1);
  expect(Math.abs(got.mi - g.mi), 'mission-in top').toBeLessThan(1);
  expect(Math.abs(got.ca - g.ca), 'calc top').toBeLessThan(1);
  expect(Math.abs(got.ms - (g.mi + g.vh)), 'mission top').toBeLessThan(1);
  for (const [y, section, light, visible] of eventSamples(g)) {
    await holdAt(page, y);
    const want = expected(g, y);
    await expect
      .poll(
        async () => {
          const s = await readScroll(page);
          return (
            s.section === section &&
            s.light === light &&
            s.visible === visible &&
            Math.abs(s.worksOutro - want.worksOutro) < 0.005 &&
            Math.abs(s.missionIn - want.missionIn) < 0.005 &&
            Math.abs(s.calcIn - want.calcIn) < 0.005 &&
            Math.abs(s.mask - Math.max(0, want.missionIn * 100 - 1.5)) < 0.5
          );
        },
        { message: `at ${y.toFixed(1)}: ${JSON.stringify(await readScroll(page))}` },
      )
      .toBe(true);
  }
  await context.close();
}

test.describe('mission scroll map', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('progress, sections and theme at 1024×768', async ({ browser }) => {
    test.setTimeout(90_000);
    await checkEvents(browser, false);
  });

  test('progress, sections and theme at 375×812', async ({ browser }) => {
    test.setTimeout(90_000);
    await checkEvents(browser, true);
  });

  test('settles on the snap stops around the mission', async ({ browser }) => {
    test.setTimeout(90_000);
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const page = await context.newPage();
    await page.goto(SCENELESS);
    await page.evaluate(() => window.__px?.stage?.ready);
    // [released at, rests on] (spec §14.4).
    const cases: Array<[number, number]> = [
      [8060, 8087.2],
      [8700, 8778.4],
      [9500, 9546.4],
      [11100, 11159.2],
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

/** Inline styles the controller writes, read as numbers. */
const readCopy = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('.mv--mission');
    const title = document.querySelector<SVGElement>('.mv__ttl-text');
    const lines = Array.from(document.querySelectorAll<HTMLElement>('.mv__line'));
    const en = document.querySelector<HTMLElement>('.mv__en');
    return {
      dash: parseFloat(title?.style.getPropertyValue('stroke-dashoffset') ?? 'NaN'),
      dasharray: title?.style.getPropertyValue('stroke-dasharray'),
      fill: parseFloat(title?.style.getPropertyValue('--fill') ?? 'NaN'),
      lines: lines.map((l) => ({
        opacity: parseFloat(l.style.opacity),
        rise: parseFloat(/translateY\(([-\d.e]+)px\)/.exec(l.style.transform)?.[1] ?? 'NaN'),
      })),
      en: parseFloat(en?.style.opacity ?? 'NaN'),
      opacity: root?.style.opacity,
      filter: root?.style.filter,
      visible: root?.dataset.visible,
      mask: root?.style.getPropertyValue('--mask-height'),
    };
  });

test.describe('mission copy', () => {
  test('reveals in two beats with the wipe and fades into the calculator', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'controller maths are size independent');
    test.setTimeout(90_000);
    await page.goto(SCENELESS);
    await page.evaluate(() => window.__px?.stage?.ready);
    const t = await tops(page);

    // Before the light scene: nothing written but the start state.
    const start = await readCopy(page);
    expect(start.dasharray).toBe('500');
    expect(start.dash).toBe(500);
    expect(start.lines.map((l) => l.opacity)).toEqual([0, 0, 0]);
    expect(start.lines.map((l) => l.rise)).toEqual([8, 8, 8]);
    expect(start.en).toBe(0);
    expect(start.visible).toBe('false');
    expect(start.opacity).toBe('0');
    await expect(page.locator('.mv--mission')).toHaveCSS('transition-duration', '0s');

    for (const m of [0.1, 0.3, 0.45, 0.55, 0.75, 1]) {
      const y = t.mi - t.vh + m * t.vh;
      await holdAt(page, y);
      const o = mvMagnet(m);
      // Settled once the sentence (opacity = shown progress) stops moving.
      await expect
        .poll(async () => Math.abs((await readCopy(page)).en - o), { message: `m ${m}` })
        .toBeLessThan(0.003);
      const got = await readCopy(page);
      expect(got.dash / 500, `dash at m ${m}`).toBeCloseTo(1 - o, 1);
      expect(Math.abs(got.dash - 500 * (1 - o))).toBeLessThan(0.02 * 500);
      expect(Math.abs(got.fill - Math.max(0, (o - 0.55) / 0.45))).toBeLessThan(0.02);
      got.lines.forEach((line, i) => {
        const e = lineReveal(o, i, 3);
        expect(Math.abs(line.opacity - e), `line ${i} at m ${m}`).toBeLessThan(0.02);
        expect(Math.abs(line.rise - (1 - e) * 8), `line ${i} rise at m ${m}`).toBeLessThan(0.2);
      });
      expect(parseFloat(got.mask ?? 'NaN')).toBeCloseTo(Math.max(0, m * 100 - 1.5), 1);
      expect(got.visible).toBe('true');
      expect(got.opacity).toBe('1');
      expect(got.filter).toBe('blur(0px)');
    }
    // The magnet jump: the third line is in by 0.55, out at 0.45.
    expect(lineReveal(mvMagnet(0.45), 2, 3)).toBe(0);
    expect(lineReveal(mvMagnet(0.55), 2, 3)).toBe(1);

    // Into the calculator: linear fade and blur, then hidden.
    const exits: Array<[number, number, number, string]> = [
      [0.25, 0.5, 5, 'true'],
      [0.5, 0, 10, 'true'],
      [0.99, 0, 10, 'false'],
    ];
    for (const [c, opacity, blur, visible] of exits) {
      await holdAt(page, t.ca - t.vh + c * t.vh);
      await expect
        .poll(
          async () => {
            const s = await readCopy(page);
            const b = parseFloat(/blur\(([\d.e-]+)px\)/.exec(s.filter ?? '')?.[1] ?? 'NaN');
            return (
              Math.abs(Number(s.opacity) - opacity) < 0.01 &&
              Math.abs(b - blur) < 0.1 &&
              s.visible === visible
            );
          },
          { message: `calcIn ${c}` },
        )
        .toBe(true);
    }
    // And back.
    await holdAt(page, t.ms);
    await expect.poll(async () => (await readCopy(page)).opacity).toBe('1');
    expect((await readCopy(page)).filter).toBe('blur(0px)');
  });

  test('carries the original copy, after the works layer', async ({ page }) => {
    await page.goto(SCENELESS);
    const mv = page.locator('.mv.mv--mission');
    await expect(mv).toHaveCount(1);
    await expect(mv).toHaveAttribute('data-visible', /true|false/);
    const order = await page.evaluate(() => {
      const el = document.querySelector('.mv--mission');
      return [el?.previousElementSibling?.className, el?.nextElementSibling?.className];
    });
    // M9 puts the calculator layer between the mission copy and <main>.
    expect(order).toEqual(['works-layer', 'calc']);
    await expect(mv.locator('h2.mv__heading .visually-hidden')).toHaveText('Position zero');
    const svg = mv.locator('svg.mv__ttl');
    await expect(svg).toHaveAttribute('viewBox', '0 0 980 99');
    await expect(svg).toHaveAttribute('aria-hidden', 'true');
    const text = svg.locator('text.mv__ttl-text');
    await expect(text).toHaveText('POSITION ZERO');
    await expect(text).toHaveAttribute('x', '0');
    await expect(text).toHaveAttribute('y', '78');
    await expect(mv.locator('.mv__line')).toHaveCount(3);
    await expect(mv.locator('i.mv__rank')).toHaveText(['03', '02', '01']);
    await expect(mv.locator('.mv__row')).toHaveText([
      'Every enquiry is tracked.',
      'Reports show cost per lead.',
      'We judge the work by enquiries.',
    ]);
    await expect(mv.locator('.mv__en')).toHaveText(
      'Position zero is the answer above the answers. That’s where we put service businesses.',
    );
    // Accessible name: the heading reads as the hidden text only.
    await expect(page.getByRole('heading', { name: 'Position zero', exact: true })).toHaveCount(1);
  });
});

/** Boxes of the copy, settled at the mission top with fonts loaded. */
async function measure(browser: Browser, phone: boolean) {
  const context = await browser.newContext(
    phone
      ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1024, height: 768 } },
  );
  const page = await context.newPage();
  await page.goto(SCENELESS);
  await page.evaluate(() => window.__px?.stage?.ready);
  await page.evaluate(() => document.fonts.ready);
  const t = await tops(page);
  await holdAt(page, t.ms);
  await expect
    .poll(async () => (await readCopy(page)).lines.every((l) => l.opacity === 1 && l.rise === 0))
    .toBe(true);
  const boxes = await page.evaluate(() => {
    const box = (el: Element | null) => {
      const r = el?.getBoundingClientRect();
      return r ? [r.x, r.y, r.width, r.height] : null;
    };
    const all = (s: string) => Array.from(document.querySelectorAll(s)).map(box);
    const text = document.querySelector<SVGTextElement>('.mv__ttl-text');
    return {
      layoutWidth: document.documentElement.clientWidth,
      mv: box(document.querySelector('.mv--mission')),
      inner: box(document.querySelector('.mv--mission .mv__inner')),
      ttl: box(document.querySelector('.mv--mission svg.mv__ttl')),
      text: box(text),
      p: box(document.querySelector('.mv--mission .mv__text')),
      lines: all('.mv--mission .mv__line'),
      ranks: all('.mv--mission .mv__rank'),
      rows: all('.mv--mission .mv__row'),
      en: box(document.querySelector('.mv--mission .mv__en')),
    };
  });
  await context.close();
  return boxes;
}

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

test.describe('mission copy layout', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('matches the original at 1024×768', async ({ browser }) => {
    test.setTimeout(60_000);
    const got = await measure(browser, false);
    // The original was measured with a 15 px classic scrollbar (layout width 1009); headless
    // Chromium has none, so widths that follow the layout width scale by 1024 / 1009 and
    // everything below the title moves down by the title's extra height (57.7 vs 56.9).
    const k = got.layoutWidth / 1009;
    expect(got.layoutWidth).toBe(1024);
    const dy = 563.0 * k * (99 / 980) - 56.9;
    expectBox(got.mv, [0, 0, 1024, 768], 'mv');
    expectBox(got.inner, [50.4 * k, 0, 908.1 * k, 768], 'inner');
    expectBox(got.ttl, [50.4 * k, 115.2, 563.0 * k, 56.9 * k], 'ttl');
    expectBox(got.text, [50.5 * k, 113.7, 406.2 * k, 57.3 * k], 'title text');
    expectBox(got.p, [50.4 * k, 242.1 + dy, 908.1 * k, 172.3], 'text');
    [242.1, 302.1, 362.2].forEach((y, i) => {
      expectBox(got.lines[i], [50.4 * k, y + dy, 908.1 * k, 52.2], `line ${i}`);
      expectBox(got.rows[i], [86.5 * k, y + dy, [279.9, 316.2, 358.8][i] ?? 0, 47.9], `row ${i}`);
    });
    [268.4, 328.5, 388.5].forEach((y, i) => {
      expectBox(got.ranks[i], [50.4 * k, y + dy, 18.0, 14.3], `rank ${i}`);
    });
    expectBox(got.en, [50.4 * k, 454.4 + dy, 340.8, 38.4], 'en');
  });

  test('matches the original at 375×812', async ({ browser }) => {
    test.setTimeout(60_000);
    const got = await measure(browser, true);
    expectBox(got.inner, [18.8, 0, 337.5, 812], 'inner');
    expectBox(got.ttl, [18.8, 121.8, 209.3, 21.1], 'ttl');
    expectBox(got.text, [18.8, 121.1, 151.0, 21.3], 'title text');
    expectBox(got.p, [18.8, 212.9, 337.5, 111.1], 'text');
    // Line boxes here are 0.7 px taller than the original's (the mono rank's line box with
    // our font files' vertical metrics, as in M1), so each lower line sits 0.7 px further down.
    [212.9, 251.6, 290.2].forEach((y, i) => {
      expectBox(got.lines[i], [18.8, y, 337.5, 33.8], `line ${i}`);
      expectBox(got.rows[i], [58.1, y, [170.9, 193.0, 219.0][i] ?? 0, 33.5], `row ${i}`);
    });
    [226.9, 265.6, 304.2].forEach((y, i) => {
      expectBox(got.ranks[i], [18.8, y, 21.3, 17.0], `rank ${i}`);
    });
    // Three of those lines accumulate: ±2.5 px for the sentence below them.
    expectBox(got.en, [18.8, 364.0, 337.5, 44.8], 'en', 2.5);
  });
});

test.describe('light theme', () => {
  test.skip(({ isMobile }) => isMobile, 'covers both sizes in its own contexts');

  test('header and rail turn dark from mission-in and back in the works outro', async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const page = await context.newPage();
    await page.goto(SCENELESS);
    await page.evaluate(() => window.__px?.stage?.ready);
    const t = await tops(page);
    const body = page.locator('body');
    const polygon = page.locator('.header__logo polygon');
    const word = page.locator('.header__logo .logo-word');
    const nav = page.locator('.header__nav a').first();
    const activeLine = page.locator('.rail__item[data-active="true"] .rail__line');
    const idleLine = page.locator('.rail__item[data-active="false"] .rail__line').first();
    const activeLabel = page.locator('.rail__item[data-active="true"] .rail__label');
    const idleLabel = page.locator('.rail__item[data-active="false"] .rail__label').first();

    await expect(page.locator('.header')).toHaveCSS('transition-duration', /^0\.5s/);
    await expect(word).toHaveCSS('transition-duration', '0.5s');
    await expect(nav).toHaveCSS('transition-duration', '0.3s');
    await expect(idleLine).toHaveCSS('transition-duration', '0.3s');
    await expect(idleLabel).toHaveCSS('transition-duration', '0.3s');

    const dark = async () => {
      await expect(body).toHaveAttribute('data-light', 'false');
      await expect(polygon).toHaveCSS('fill', 'rgb(242, 245, 247)');
      await expect(word).toHaveCSS('color', 'rgb(242, 245, 247)');
      await expect(activeLine).toHaveCSS('background-color', 'rgb(46, 230, 255)');
    };

    await holdAt(page, t.wo + 10);
    await expect(body).toHaveAttribute('data-section', 'works_outro');
    await dark();

    await holdAt(page, t.mi - t.vh + 5);
    await expect(body).toHaveAttribute('data-section', 'mission_in');
    await expect(body).toHaveAttribute('data-light', 'true');
    await expect(polygon).toHaveCSS('fill', 'rgb(5, 7, 10)');
    await expect(word).toHaveCSS('color', 'rgb(5, 7, 10)');
    await expect(nav).toHaveCSS('color', 'rgba(5, 7, 10, 0.55)');
    await expect(page.locator('.rail__item[data-active="true"]')).toHaveAttribute(
      'data-rail',
      'works',
    );
    await expect(activeLine).toHaveCSS('background-color', 'rgb(255, 106, 31)');
    await expect(idleLine).toHaveCSS('background-color', 'rgb(26, 33, 41)');
    await expect(activeLabel).toHaveCSS('color', 'rgb(5, 7, 10)');
    await expect(idleLabel).toHaveCSS('color', 'rgb(58, 69, 79)');

    await holdAt(page, t.ms);
    await expect(page.locator('.rail__item[data-active="true"]')).toHaveAttribute(
      'data-rail',
      'mission',
    );
    await expect(body).toHaveAttribute('data-light', 'true');
    await holdAt(page, t.ca);
    await expect(body).toHaveAttribute('data-light', 'true');

    // Back up into the works outro: everything returns.
    await holdAt(page, t.wo);
    await dark();
    await expect(nav).toHaveCSS('color', 'rgb(163, 174, 184)');
    await context.close();
  });

  test('phone: logo and hamburger turn dark', async ({ browser }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto(SCENELESS);
    await page.evaluate(() => window.__px?.stage?.ready);
    const t = await tops(page);
    const bar = page.locator('.hamburger span').first();
    await expect(bar).toHaveCSS('background-color', 'rgb(242, 245, 247)');
    await holdAt(page, t.mi);
    await expect(page.locator('body')).toHaveAttribute('data-light', 'true');
    await expect(bar).toHaveCSS('background-color', 'rgb(5, 7, 10)');
    await expect(page.locator('.header__logo polygon')).toHaveCSS('fill', 'rgb(5, 7, 10)');
    await expect(page.locator('.rail')).toBeHidden();
    await context.close();
  });
});

interface SceneProbe {
  programs: number;
  ortho: number;
  follow: number;
  wipe: number;
  camX: number;
  p11: number;
  p15: number;
  quatW: number;
  outline: { left: number; right: number; top: number; bottom: number } | null;
  missionChildren: number;
  gridScale: number;
  gridScroll: number;
  missionScroll: number;
  outlinePos: number[];
  outlineScale: number;
}

const probeScene = (page: Page): Promise<SceneProbe> =>
  page.evaluate(() => {
    const stage = window.__px?.stage;
    if (!stage) throw new Error('no stage');
    const mix = (
      stage as unknown as { passes: { mix: { uniforms: Record<string, { value: number }> } } }
    ).passes.mix.uniforms;
    const cam = stage.camera;
    const [grid, outline] = stage.missionScene.children;
    const gridMesh = grid?.children[0] as unknown as {
      material: { uniforms: { uScale: { value: { x: number } }; uScroll: { value: number } } };
    };
    // The outline's corner points projected through the main (blended) camera, in CSS px.
    let box: SceneProbe['outline'] = null;
    if (outline) {
      outline.updateMatrixWorld(true);
      cam.updateMatrixWorld();
      const xs: number[] = [];
      const ys: number[] = [];
      const view = cam.matrixWorldInverse.elements;
      const proj = cam.projectionMatrix.elements;
      const mul = (m: ArrayLike<number>, v: number[]) =>
        [0, 1, 2, 3].map(
          (r) =>
            (m[r] ?? 0) * (v[0] ?? 0) +
            (m[r + 4] ?? 0) * (v[1] ?? 0) +
            (m[r + 8] ?? 0) * (v[2] ?? 0) +
            (m[r + 12] ?? 0) * (v[3] ?? 0),
        );
      outline.traverse((o) => {
        const seg = o as unknown as {
          isLineSegments?: boolean;
          geometry: {
            getAttribute(n: string): {
              count: number;
              getX(i: number): number;
              getY(i: number): number;
              getZ(i: number): number;
            };
          };
          matrixWorld: { elements: ArrayLike<number> };
        };
        if (!seg.isLineSegments) return;
        const pos = seg.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const w = mul(seg.matrixWorld.elements, [pos.getX(i), pos.getY(i), pos.getZ(i), 1]);
          const c = mul(proj, mul(view, w));
          const cw = c[3] ?? 1;
          xs.push((((c[0] ?? 0) / cw + 1) / 2) * window.innerWidth);
          ys.push(((1 - (c[1] ?? 0) / cw) / 2) * window.innerHeight);
        }
      });
      box = {
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
      };
    }
    const glass = stage.refractive?.children[0];
    return {
      programs: stage.renderer.info.programs?.length ?? -1,
      ortho: stage.orthoBlend,
      follow: stage.pointerFollow,
      wipe: mix.uVisibleMission?.value ?? -1,
      camX: cam.position.x,
      p11: cam.projectionMatrix.elements[11] ?? NaN,
      p15: cam.projectionMatrix.elements[15] ?? NaN,
      quatW: Math.abs(glass?.quaternion.w ?? 0),
      outline: box,
      missionChildren: stage.missionScene.children.length,
      gridScale: gridMesh.material.uniforms.uScale.value.x,
      gridScroll: gridMesh.material.uniforms.uScroll.value,
      missionScroll: stage.missionScroll,
      outlinePos: outline ? outline.position.toArray() : [],
      outlineScale: outline?.scale.x ?? 0,
    };
  });

/** Decode a screenshot and read one pixel. */
function pixel(png: PNG, x: number, y: number): [number, number, number] {
  const i = (png.width * y + x) * 4;
  return [png.data[i] ?? 0, png.data[i + 1] ?? 0, png.data[i + 2] ?? 0];
}

test.describe('mission scene', () => {
  test.skip(({ isMobile }) => isMobile, 'the scene is the same on both; one run is enough');

  test('ortho blend, pointer follow and the wipe through the works outro', async ({ browser }) => {
    test.setTimeout(420_000);
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/experience');
    await page.evaluate(() => window.__px?.stage?.ready);
    const t = await tops(page);
    const slow = { timeout: 150_000 };
    const start = await probeScene(page);
    expect(start.missionChildren).toBe(2);
    expect(start.gridScale).toBeCloseTo(14.8, 5);
    expect(start.outlineScale).toBe(4);
    expect(start.outlinePos).toEqual([0, -0.15, 0]);

    // End of the gallery (worksOutro 0): perspective, and the camera follows the pointer.
    await holdAt(page, t.wo - t.vh);
    await page.mouse.move(1020, 4);
    await expect.poll(async () => (await probeScene(page)).camX, slow).toBeGreaterThan(0.35);
    let s = await probeScene(page);
    expect(s.ortho).toBeLessThan(0.01);
    expect(s.p15).toBe(0);
    expect(s.p11).toBe(-1);
    expect(s.wipe).toBeLessThan(0.002);

    // Half way through the outro: half blended, half following.
    await holdAt(page, t.wo - t.vh + 0.5 * 1.4 * t.vh);
    await expect
      .poll(async () => {
        const p = await probeScene(page);
        return Math.abs(p.ortho - 0.5) < 0.01 && Math.abs(p.follow - 0.5) < 0.01;
      }, slow)
      .toBe(true);
    s = await probeScene(page);
    expect(s.p15).toBeCloseTo(s.ortho, 2);

    // Snap stop works-outro top + 0.5 vh: flat, no pointer drift, the wipe at 0.1 and the X
    // upright, 499 px wide and centred 14 px below mid-screen.
    await holdAt(page, t.wo + 0.5 * t.vh);
    await page.mouse.move(1000, 30);
    await expect
      .poll(async () => {
        const p = await probeScene(page);
        return p.ortho > 0.9999 && p.follow < 0.001 && Math.abs(p.camX) < 0.01;
      }, slow)
      .toBe(true);
    await expect.poll(async () => (await probeScene(page)).wipe, slow).toBeGreaterThan(0.098);
    await expect.poll(async () => (await probeScene(page)).quatW, slow).toBeGreaterThan(0.9999);
    s = await probeScene(page);
    expect(s.wipe).toBeLessThan(0.102);
    expect(s.p15).toBeCloseTo(1, 3);
    expect(s.p11).toBeCloseTo(0, 3);
    const box = s.outline;
    expect(box).not.toBeNull();
    if (box) {
      expect(Math.abs(box.right - box.left - 499.2)).toBeLessThan(3);
      expect(Math.abs(box.bottom - box.top - 433.6)).toBeLessThan(3);
      expect(Math.abs((box.left + box.right) / 2 - 512)).toBeLessThan(1);
      expect(Math.abs((box.top + box.bottom) / 2 - 384 - 14.4)).toBeLessThan(1);
    }
    // The light scene shows only in the bottom-left corner.
    let shot = PNG.sync.read(await page.screenshot());
    const corner = pixel(shot, 4, 764);
    expect(Math.min(...corner), `corner ${corner}`).toBeGreaterThan(200);
    const above = pixel(shot, 4, 560);
    expect(Math.min(...above), `above the edge ${above}`).toBeLessThan(150);

    // Mission top: fully wiped, near-white centre, cool corners; the grid scrolls with the page.
    await holdAt(page, t.ms);
    await expect.poll(async () => (await probeScene(page)).wipe, slow).toBeGreaterThan(0.999);
    await expect
      .poll(async () => Math.abs((await probeScene(page)).missionScroll - t.ms / t.vh), slow)
      .toBeLessThan(0.01);
    s = await probeScene(page);
    expect(s.gridScroll).toBeCloseTo(s.missionScroll, 5);
    expect(s.gridScale).toBeCloseTo(14.8, 5);
    expect(s.ortho).toBeGreaterThan(0.9999);
    shot = PNG.sync.read(await page.screenshot());
    const centre = pixel(shot, 700, 600);
    expect(Math.min(...centre), `centre ${centre}`).toBeGreaterThan(245);
    const cool = pixel(shot, 2, 2);
    expect(Math.abs(cool[0] - 199), `corner ${cool}`).toBeLessThan(20);
    expect(cool[2]).toBeGreaterThan(cool[0]);

    // Back above the outro: perspective, pointer drift and the dark scene return.
    await holdAt(page, t.wo - t.vh - 50);
    await page.mouse.move(1020, 4);
    await expect
      .poll(async () => {
        const p = await probeScene(page);
        return p.ortho < 0.001 && p.follow > 0.999 && p.wipe < 0.002 && p.camX > 0.35;
      }, slow)
      .toBe(true);
    expect((await probeScene(page)).p11).toBe(-1);

    // Every shader (grid, outline, mask) was compiled during the warm-up frame.
    expect((await probeScene(page)).programs).toBe(start.programs);
    expect(errors).toEqual([]);
    await context.close();
  });
});

test.describe('mission without the 3D stage', () => {
  test('stays in the page flow, fully visible, with light copy', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/experience');
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    const mv = page.locator('.mv--mission');
    await expect(mv).toHaveCSS('position', 'relative');
    await expect(mv).toHaveCSS('opacity', '1');
    // Deliberate fix of the original's fallback, which leaves the closed mask on (spec §8.5).
    await expect(mv).toHaveCSS('mask-image', 'none');
    // No controller ran.
    await expect(mv).not.toHaveAttribute('style');
    await expect(mv.locator('.mv__line').first()).not.toHaveAttribute('style');
    await expect(mv.locator('.mv__ttl-text')).not.toHaveAttribute('style');
    await expect(mv.locator('.mv__ttl-text')).toHaveCSS('fill-opacity', '1');
    await expect(mv.locator('.mv__ttl-text')).toHaveCSS('fill', 'rgb(242, 245, 247)');
    await expect(mv.locator('.mv__text')).toHaveCSS('color', 'rgb(242, 245, 247)');
    await expect(mv.locator('.mv__en')).toHaveCSS('color', 'rgb(163, 174, 184)');
    await expect(mv.locator('.mv__inner')).toHaveCSS('position', 'static');
    // The light theme never turns on here, so the dark header stays readable.
    await mv.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 1));
    await page.waitForTimeout(300);
    await expect(page.locator('body')).not.toHaveAttribute('data-light', 'true');
    await mv.scrollIntoViewIfNeeded();
    for (const sel of ['svg.mv__ttl', '.mv__line', '.mv__en']) {
      await expect(mv.locator(sel).first()).toBeVisible();
    }
    const box = await mv.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan(250);
    // In the flow after the works copy, before the runways.
    const works = await page.locator('.works-layer').boundingBox();
    expect((box?.y ?? 0) >= (works?.y ?? 0) + (works?.height ?? 0) - 1).toBe(true);
    expect(errors).toEqual([]);
    await context.close();
  });
});
