import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import {
  BUILD_DELAY_MS,
  BUILD_MS,
  backingSize,
  buildProgress,
  letterParts,
  markHeight,
  markTarget,
  markWidth,
  OutroTrigger,
  outroPhases,
  triggerRange,
  wordLayout,
} from '../src/ui/outro';

/**
 * M12: ledger fixes, the outro (X slide, XERO construction, glow) and the footer. Numbers from
 * docs/spec/m12-outro-footer.md. Layout and trigger checks load the page without scene layers
 * (`?no-scenes`); the outro runs on the 3D path all the same.
 */
const SCENELESS = '/experience?debug&no-scenes';

const DESKTOP: BrowserContextOptions = { viewport: { width: 1024, height: 768 } };
const PHONE: BrowserContextOptions = {
  viewport: { width: 375, height: 812 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
};

/** Console noise from the network, not the page: the post thumbnails hotlink a remote host. */
const networkNoise = (text: string) => text.startsWith('Failed to load resource');

async function open(browser: Browser, options: BrowserContextOptions, url = SCENELESS) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !networkNoise(m.text())) errors.push(m.text());
  });
  await page.goto(url);
  await page.evaluate(() => window.__px?.ready);
  await page.evaluate(() => document.fonts.ready);
  return { context, page, errors };
}

/** Jump to `y` and hold there (no snap). */
async function holdAt(page: Page, y: number): Promise<void> {
  await page.evaluate((y) => {
    const lenis = window.__px?.engine.lenis;
    if (lenis) {
      lenis.stop();
      lenis.scrollTo(y, { immediate: true, force: true });
    } else window.scrollTo(0, y);
  }, y);
}

const docTop = (page: Page, selector: string) =>
  page.evaluate(
    (s) => (document.querySelector(s)?.getBoundingClientRect().top ?? NaN) + window.scrollY,
    selector,
  );

const outroState = (page: Page) =>
  page.evaluate(() => {
    const s = window.__outro?.state();
    if (!s) throw new Error('no outro');
    return s;
  });

interface Paint {
  /** Bounding box (CSS px) of pixels with alpha > 200, or null. */
  box: [number, number, number, number] | null;
  /** Pixels with any alpha. */
  painted: number;
  /** Painted pixels that are not white (guide grey). */
  grey: number;
}

/** Read a canvas back: the opaque box, painted pixel count and non-white pixels. */
const paintOf = (page: Page, id: string): Promise<Paint> =>
  page.evaluate((id) => {
    const c = document.getElementById(id) as HTMLCanvasElement | null;
    const data = c?.getContext('2d')?.getImageData(0, 0, c.width, c.height).data;
    if (!c || !data) return { box: null, painted: 0, grey: 0 };
    const scale = c.width / c.clientWidth;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let painted = 0;
    let grey = 0;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const a = data[i + 3] ?? 0;
        if (a === 0) continue;
        painted++;
        if ((data[i] ?? 0) < 240) grey++;
        if (a > 200) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x + 1);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y + 1);
        }
      }
    }
    return {
      box:
        x0 === Infinity
          ? null
          : ([x0 / scale, y0 / scale, x1 / scale, y1 / scale] as [number, number, number, number]),
      painted,
      grey,
    };
  }, id);

const markBox = (page: Page) =>
  page.evaluate(() => {
    const r = document.getElementById('outro-mark')?.getBoundingClientRect();
    return r ? [r.x, r.y, r.width, r.height] : [];
  });

test.describe('outro maths', () => {
  test.skip(({ isMobile }) => isMobile, 'pure functions; one run is enough');

  test('timeline phases at the spec spot checks (§10)', () => {
    const at = (ms: number) => outroPhases(buildProgress(ms));
    const near = (got: number, want: number, label: string) =>
      expect(Math.abs(got - want), `${label} = ${got}`).toBeLessThan(0.005);

    expect(buildProgress(0)).toBe(0);
    expect(buildProgress(BUILD_DELAY_MS)).toBe(0);
    expect(buildProgress(BUILD_DELAY_MS + BUILD_MS)).toBe(1);
    expect(buildProgress(9000)).toBe(1);

    near(buildProgress(1500), 0.1008, 't 1500');
    let p = at(1500);
    near(p.o, 0.53, 'o');
    near(p.a, 0.004, 'a');
    expect(p.l).toBe(0);
    expect(p.c).toBe(0);

    near(buildProgress(2000), 0.2267, 't 2000');
    p = at(2000);
    expect(p.o).toBe(1);
    near(p.a, 0.634, 'a');
    near(p.l, 0.436, 'l');

    near(buildProgress(2600), 0.3778, 't 2600');
    p = at(2600);
    near(p.c, 0.452, 'c');
    expect(p.letters.map((l) => l.outline)).toEqual([1, expect.any(Number), 0]);
    near(p.letters[1].outline, 0.82, 'R outline');

    near(buildProgress(3300), 0.5542, 't 3300');
    p = at(3300);
    expect(p.letters.map((l) => l.outline)).toEqual([1, 1, 1]);
    near(p.u, 0.412, 'u');
    expect(p.letters[0].fill).toBe(1);
    near(p.letters[1].fill, 0.67, 'R fill');
    expect(p.letters[2].fill).toBe(0);

    p = at(3800);
    expect(p.letters.map((l) => l.fill)).toEqual([1, 1, 1]);
    near(p.f, 0.555, 'f');

    p = at(4300);
    expect(p.f).toBe(0);

    // Before the construction starts nothing is under way; at the end everything is done.
    p = outroPhases(0);
    expect([p.o, p.a, p.l, p.c, p.u, p.f]).toEqual([0, 0, 0, 0, 0, 1]);
    p = outroPhases(1);
    expect([p.o, p.a, p.l, p.c, p.u, p.f]).toEqual([1, 1, 1, 1, 1, 0]);
  });

  test('per-letter stagger windows (§5.2)', () => {
    const windows: Array<[number, number, number, number]> = [
      [0.31, 0.3495, 0.48, 0.5274],
      [0.3455, 0.385, 0.5226, 0.57],
      [0.3811, 0.4205, 0.5653, 0.6126],
    ];
    windows.forEach(([o0, o1, f0, f1], k) => {
      const letter = (t: number) => outroPhases(t).letters[k as 0 | 1 | 2];
      expect(letter(o0 - 0.001).outline).toBe(0);
      expect(letter(o1 + 0.001).outline).toBe(1);
      expect(letter(f0 - 0.001).fill).toBe(0);
      expect(letter(f1 + 0.001).fill).toBe(1);
    });
  });

  test('sizing and letter layout (§5.3)', () => {
    // At the original's layout width 1009 (desktop) and at 375 (phone).
    const m = markHeight(1009, 768);
    expect(m).toBeCloseTo(132.93, 1);
    expect(markWidth(m)).toBeCloseTo(152.93, 1);
    const mp = markHeight(375, 812);
    expect(mp).toBeCloseTo(73.69, 1);
    expect(markWidth(mp)).toBeCloseTo(84.77, 1);
    // Height cap: a short, wide window.
    expect(markHeight(2000, 300)).toBeCloseTo(90, 5);
    expect(markTarget(1009)).toBe(36);
    expect(markTarget(768)).toBe(6);

    const d = wordLayout(363.24, 317.54, markWidth(m), m);
    expect(d.w).toBeCloseTo(126.28, 1);
    expect(d.gap).toBeCloseTo(27.78, 1);
    expect(d.bar).toBeCloseTo(32.83, 1);
    expect([d.x0, d.x1, d.x2].map((v) => +v.toFixed(1))).toEqual([524.1, 678.2, 832.3]);
    expect(d.x2 + d.w).toBeCloseTo(958.55, 1);
    const p = wordLayout(22.5, 689.59, markWidth(mp), mp);
    expect([p.x0, p.x1, p.x2].map((v) => +v.toFixed(1))).toEqual([111.7, 197.1, 282.5]);
    expect(p.x2 + p.w).toBeCloseTo(352.5, 1);

    // E: four bars; R: four bars and a leg; O: four bars, all inside the letter box.
    const parts = [0, 1, 2].map((k) => letterParts(k, 0, 0, 95, 100));
    expect(parts.map((l) => l.length)).toEqual([4, 5, 4]);
    for (const letter of parts) {
      for (const poly of letter) {
        for (const [x, y] of poly) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(95);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(100);
        }
      }
    }
    // The R's leg runs from under the bowl to the bottom-right corner.
    expect(parts[1]?.[4]?.[2]).toEqual([95, 100]);
  });

  test('canvas backing size (§5.7)', () => {
    expect(backingSize(1009, 3)).toBe(1009);
    expect(backingSize(375, 2)).toBe(375);
    expect(backingSize(1024, 1)).toBe(512);
    expect(backingSize(1009, 1)).toBe(504);
    expect(backingSize(0, 1)).toBe(2);
  });

  test('trigger: plays at 300 px past "top bottom", reverses above it (§5.1)', () => {
    const { start, end } = triggerRange(27429.6, 768);
    expect(start).toBeCloseTo(26661.6, 3);
    expect(end).toBeCloseTo(26961.6, 3);
    const phone = triggerRange(34921.9, 812);
    expect(phone.end).toBeCloseTo(34409.9, 3);

    const trigger = new OutroTrigger();
    expect(trigger.update(start - 100, start, end)).toBeNull();
    expect(trigger.update(end - 1, start, end)).toBeNull();
    expect(trigger.played).toBe(false);
    expect(trigger.update(end + 1, start, end)).toBe('play');
    expect(trigger.played).toBe(true);
    // Plays once.
    expect(trigger.update(end + 500, start, end)).toBeNull();
    expect(trigger.update(start + 10, start, end)).toBeNull();
    expect(trigger.update(start - 1, start, end)).toBe('reverse');
    expect(trigger.played).toBe(false);
    expect(trigger.update(start - 50, start, end)).toBeNull();
    expect(trigger.update(end, start, end)).toBe('play');

    // A leave-back reverses even without having played.
    const early = new OutroTrigger();
    early.update(start + 50, start, end);
    expect(early.update(start - 1, start, end)).toBe('reverse');

    // Loading below the end plays at once.
    expect(new OutroTrigger().update(end + 2000, start, end)).toBe('play');
  });
});

test.describe('outro on the 3D path', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  for (const [label, options] of [
    ['1024×768', DESKTOP],
    ['375×812', PHONE],
  ] as const) {
    test(`trigger, X slide, construction and glow at ${label}`, async ({ browser }) => {
      test.setTimeout(90_000);
      const phone = label.startsWith('375');
      const { context, page, errors } = await open(browser, options);
      const vh = options.viewport?.height ?? 0;
      const lw = options.viewport?.width ?? 0;
      const top = await docTop(page, '.outro');

      // Script sizes the X: width m·237/206, height m.
      const m = markHeight(lw, vh);
      let mark = await markBox(page);
      expect(Math.abs((mark[2] ?? 0) - markWidth(m))).toBeLessThan(0.5);
      expect(Math.abs((mark[3] ?? 0) - m)).toBeLessThan(0.5);
      await expect(page.locator('#outro-mark polygon')).toHaveCSS('fill', 'rgb(242, 245, 247)');

      // Canvases: half the device resolution, capped at 1×.
      const dpr = options.deviceScaleFactor ?? 1;
      const sizes = await page.evaluate(() =>
        ['outro-glow', 'outro-canvas'].map((id) => {
          const c = document.getElementById(id) as HTMLCanvasElement;
          return [c.width, c.height, c.clientWidth, c.clientHeight];
        }),
      );
      for (const [w, h, cw, ch] of sizes) {
        expect(w).toBe(backingSize(cw ?? 0, dpr));
        expect(h).toBe(backingSize(ch ?? 0, dpr));
      }

      // Just short of the play point: not played, nothing drawn.
      await holdAt(page, top - vh + 299);
      await page.waitForTimeout(300);
      let s = await outroState(page);
      expect(s.played).toBe(false);
      expect(s.t).toBe(0);
      expect((await paintOf(page, 'outro-canvas')).painted).toBe(0);
      expect((await paintOf(page, 'outro-glow')).painted).toBe(0);

      // Past it: plays, the X slides to 36 % (6 % on phones) and the glow comes up.
      await holdAt(page, top - vh + 301);
      await expect.poll(async () => (await outroState(page)).played).toBe(true);
      await holdAt(page, phone ? top : top + 0.3 * vh);
      await expect
        .poll(async () => (await outroState(page)).markLeft, { timeout: 10_000 })
        .toBe(phone ? 6 : 36);
      mark = await markBox(page);
      expect(Math.abs((mark[0] ?? 0) - (phone ? 0.06 : 0.36) * lw)).toBeLessThan(1);
      // The construction draws once its clock starts.
      await expect
        .poll(async () => (await paintOf(page, 'outro-canvas')).painted, { timeout: 10_000 })
        .toBeGreaterThan(0);
      await expect
        .poll(async () => (await outroState(page)).vis, { timeout: 10_000 })
        .toBeGreaterThan(0.9);
      expect((await paintOf(page, 'outro-glow')).painted).toBeGreaterThan(0);

      // Back above "top bottom": reversed, construction gone, X heads for 50 %, glow fades.
      await holdAt(page, top - vh - 5);
      await expect.poll(async () => (await outroState(page)).played).toBe(false);
      s = await outroState(page);
      expect(s.t).toBe(0);
      await expect
        .poll(async () => (await outroState(page)).markLeft, { timeout: 10_000 })
        .toBe(50);
      await expect
        .poll(async () => (await outroState(page)).vis, { timeout: 10_000 })
        .toBeLessThan(0.05);
      expect((await paintOf(page, 'outro-canvas')).painted).toBe(0);
      expect(errors).toEqual([]);
      await context.close();
    });

    test(`end state shows XERO at ${label}`, async ({ browser }) => {
      test.setTimeout(60_000);
      const phone = label.startsWith('375');
      // DPR 2: the build canvas backing equals its CSS size, so pixels map 1:1.
      const { context, page } = await open(browser, { ...options, deviceScaleFactor: 2 });
      const vh = options.viewport?.height ?? 0;
      const lw = options.viewport?.width ?? 0;
      const top = await docTop(page, '.outro');
      await holdAt(page, phone ? top : top + 0.3 * vh);
      await page.evaluate(() => window.__outro?.seek(1));
      await expect.poll(async () => (await outroState(page)).t).toBe(1);
      const mark = await markBox(page);
      const [mx = 0, my = 0, mw = 0, mh = 0] = mark;
      const word = wordLayout(mx, my, mw, mh);
      // The construction ends with E R O filled white next to the X, and no guides left.
      await expect
        .poll(async () => (await paintOf(page, 'outro-canvas')).box, { timeout: 5000 })
        .not.toBeNull();
      const paint = await paintOf(page, 'outro-canvas');
      const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = paint.box ?? [];
      expect(Math.abs(x0 - word.x0), `left ${x0}`).toBeLessThan(2);
      expect(Math.abs(x1 - (word.x2 + word.w)), `right ${x1}`).toBeLessThan(2);
      expect(Math.abs(y0 - my), `top ${y0}`).toBeLessThan(2);
      expect(Math.abs(y1 - (my + mh)), `bottom ${y1}`).toBeLessThan(2);
      expect(paint.grey).toBe(0);
      // The word spans 59 % of the width from 36 % (88 % from 6 % on phones).
      expect(Math.abs(mx - (phone ? 0.06 : 0.36) * lw)).toBeLessThan(1);
      expect(Math.abs(x1 - (phone ? 0.94 : 0.95) * lw)).toBeLessThan(2);
      // Each letter's centre is filled (the O's centre is its counter, so test its left bar).
      const filled = await page.evaluate(
        ([xs, y]) => {
          const c = document.getElementById('outro-canvas') as HTMLCanvasElement;
          const ctx = c.getContext('2d');
          return xs.map((x) => ctx?.getImageData(Math.round(x), Math.round(y), 1, 1).data[3]);
        },
        [[word.x0 + word.bar / 2, word.x1 + word.bar / 2, word.x2 + word.bar / 2], my + mh / 2] as [
          number[],
          number,
        ],
      );
      expect(filled).toEqual([255, 255, 255]);
      await context.close();
    });
  }

  test('draws nothing while the outro is far below the viewport (§5.5)', async ({ browser }) => {
    const { context, page } = await open(browser, DESKTOP);
    const top = await docTop(page, '.outro');
    await holdAt(page, top - 2 * 768);
    const before = (await outroState(page)).frames;
    await page.waitForTimeout(500);
    expect((await outroState(page)).frames).toBe(before);
    await holdAt(page, top - 768);
    await expect.poll(async () => (await outroState(page)).frames).toBeGreaterThan(before);
    await context.close();
  });
});

test.describe('outro in the static layout', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  for (const mode of ['reduced motion', 'no JS'] as const) {
    for (const [label, options] of [
      ['1024×768', DESKTOP],
      ['375×812', PHONE],
    ] as const) {
      test(`X in its CSS place, no glow, no construction (${mode}, ${label})`, async ({
        browser,
      }) => {
        const phone = label.startsWith('375');
        const { context, page, errors } = await open(browser, {
          ...options,
          ...(mode === 'no JS' ? { javaScriptEnabled: false } : { reducedMotion: 'reduce' }),
        });
        if (mode === 'reduced motion') {
          await expect(page.locator('body')).toHaveClass(/no-3d/);
          // The year runs on every JS path.
          await expect(page.locator('[data-year]')).toHaveText(String(new Date().getFullYear()));
        }
        expect(await page.evaluate(() => window.__outro === undefined)).toBe(true);
        const vh = options.viewport?.height ?? 0;
        const lw = options.viewport?.width ?? 0;
        const top = await docTop(page, '.outro');
        // The sticky screen fills the viewport here, and the desktop footer is still below the X.
        await page.evaluate((y) => window.scrollTo(0, y), top);
        await page.waitForTimeout(300);

        const mark = page.locator('#outro-mark');
        await expect(mark).toBeVisible();
        await expect(mark.locator('polygon')).toHaveCSS('fill', 'rgb(242, 245, 247)');
        const [x = 0, y = 0, w = 0, h = 0] = await markBox(page);
        if (phone) {
          // Left edge at 50 %, 6vh above the bottom, 30 % wide.
          expect(Math.abs(x - 0.5 * lw)).toBeLessThan(1);
          expect(Math.abs(w - 0.3 * lw)).toBeLessThan(1);
          expect(Math.abs(y + h - 0.94 * vh)).toBeLessThan(1);
        } else {
          // Right 6vw, centred vertically, 17 % wide.
          expect(Math.abs(x + w - 0.94 * lw)).toBeLessThan(1);
          expect(Math.abs(w - 0.17 * lw)).toBeLessThan(1);
          expect(Math.abs(y + h / 2 - vh / 2)).toBeLessThan(1);
        }
        // Nothing covers it: the X is what is on screen at its centre. (The sticky screen
        // ignores the pointer, so let the X take hits for this probe.)
        const hit = await mark.evaluate((el) => {
          (el as SVGElement).style.pointerEvents = 'auto';
          const r = el.getBoundingClientRect();
          const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return at === el || el.contains(at);
        });
        expect(hit).toBe(true);
        // Both canvases stay blank: no glow, no ERO.
        if (mode === 'reduced motion') {
          for (const id of ['outro-glow', 'outro-canvas']) {
            expect((await paintOf(page, id)).painted, id).toBe(0);
          }
        }
        expect(errors).toEqual([]);
        await context.close();
      });
    }
  }
});

type Box = Array<number | null>;

/** ±2 px on every value; null skips a value. */
function expectBox(got: number[] | null | undefined, want: Box, label: string): void {
  expect(got, label).toBeTruthy();
  want.forEach((v, i) => {
    if (v === null) return;
    expect(Math.abs((got?.[i] ?? 0) - v), `${label}[${i}] = ${got?.[i]}`).toBeLessThan(2);
  });
}

/** Boxes as [x, y relative to `origin`'s document top, w, h]; all matches of each selector. */
const boxesOf = (page: Page, origin: string, selectors: Record<string, string>) =>
  page.evaluate(
    ([origin, selectors]) => {
      const root = document.querySelector(origin);
      const o = root?.getBoundingClientRect().top ?? 0;
      const out: Record<string, number[][]> = {};
      for (const [key, s] of Object.entries(selectors)) {
        const all = root?.matches(s) ? [root] : Array.from(root?.querySelectorAll(s) ?? []);
        out[key] = all.map((el) => {
          const r = el.getBoundingClientRect();
          return [r.x, r.top - o, r.width, r.height];
        });
      }
      return out;
    },
    [origin, selectors] as const,
  );

test.describe('ledger layout', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('matches the original at 1024×768', async ({ browser }) => {
    const { context, page } = await open(browser, DESKTOP);
    // The original was measured with a 15 px classic scrollbar (layout width 1009); headless
    // Chromium has none. The content column is 5vw in from each side, so it is 15 px wider
    // here: full-width boxes grow by 15, grid cells by their share, and y is taken relative to
    // each section's top so wrapping elsewhere does not shift it.
    const lw = await page.evaluate(() => document.documentElement.clientWidth);
    expect(lw).toBe(1024);
    const col = lw - 2 * 51.2;
    const ledger = await boxesOf(page, '.ledger', {
      label: '.ledger__label',
      title: '#founders .ledger__title',
      stat: '.ledger-stat',
      badge: '.ledger__badges li',
      founders: '.ledger__founders',
      photo: '.ledger__photo img',
      prose: '.ledger__prose',
      audit: '.ledger-card--audit',
      cta: '.ledger__prose .ledger__ctas',
      btn: '.ledger__prose .ledger__btn',
    });
    // Original y values minus its ledger top 21373.6.
    expectBox(ledger.label?.[0], [51.2, 107.5, col, 15.7], 'label');
    expectBox(ledger.title?.[0], [51.2, 137.2, 455.7, 75.2], 'title');
    expectBox(ledger.stat?.[0], [51.2, 252.3, col, 140.1], 'stats');
    expectBox(ledger.badge?.[0], [51.2, 414.5, 151, 29.7], 'badge');
    expectBox(ledger.founders?.[0], [51.2, 505.6, col, 770.8], 'founders');
    expectBox(ledger.photo?.[0], [51.2, 505.6, 320, 573.3], 'photo');
    expectBox(ledger.prose?.[0], [419.2, 505.6, col - 367.9, 770.8], 'prose');
    expectBox(ledger.audit?.[0], [419.2, 895.6, col - 367.9, 257.5], 'audit');
    expectBox(ledger.cta?.[0], [419.2, 1225.6, col - 367.9, 50.8], 'cta row');
    expectBox(ledger.btn?.[0], [419.2, 1225.6, 191.5, 50.8], 'button');

    // Three-column cards: (column − 2 gaps) / 3.
    const third = (col - 64) / 3;
    const problem = await boxesOf(page, '.ledger__section:nth-child(2)', {
      card: '.ledger-card',
    });
    expectBox(problem.card?.[0], [51.2, 113.3, third, 336.6], 'problem card');
    const what = await boxesOf(page, '.ledger__section:nth-child(3)', {
      lede: '.ledger__lede',
      more: '.ledger-card__more',
    });
    expectBox(what.lede?.[0], [51.2, 122.9, 658.4, 54], 'lede');
    expect(Math.abs((what.more?.[0]?.[3] ?? 0) - 14.3)).toBeLessThan(2);
    // "Why" tags are pinned to the card bottoms: one y for all three.
    const why = await boxesOf(page, '.ledger__section:nth-child(4)', { tag: '.ledger-card__tag' });
    const tagYs = (why.tag ?? []).map((b) => b[1] ?? 0);
    expect(tagYs).toHaveLength(3);
    expect(Math.max(...tagYs) - Math.min(...tagYs)).toBeLessThan(0.5);
    const industries = await boxesOf(page, '.ledger__section:nth-child(6)', {
      card: '.ledger-card',
    });
    expectBox(industries.card?.[0], [51.2, 158.3, (col - 96) / 4, 130.9], 'industry card');
    const posts = await boxesOf(page, '#latest-insights', {
      card: '.ledger-card--post',
      thumb: '.ledger-card__thumb',
    });
    // The thumbnail keeps 800 : 420, so the card grows with its width.
    const thumbH = ((third - 2) * 420) / 800;
    expectBox(posts.thumb?.[0], [52.2, 159.2, third - 2, thumbH], 'thumb');
    expectBox(posts.card?.[0], [51.2, 158.2, third, 474.2 - 146.4 + thumbH], 'post card');
    await context.close();
  });

  test('matches the original at 375×812', async ({ browser }) => {
    const { context, page } = await open(browser, PHONE);
    const top = await docTop(page, '.ledger');
    expect(Math.abs(top - 22592.3)).toBeLessThan(2);
    const sections = await boxesOf(page, 'body', { s: '.ledger > .ledger__section' });
    const want = [
      [22673.5, 2447.0],
      [25193.6, 1019.7],
      [26286.3, 1975.5],
      [28335.0, 920.5],
      [29328.5, 1119.2],
      [30520.8, 705.1],
      [31299.0, 1810.2],
      [33182.2, 1673.6],
    ];
    expect(sections.s).toHaveLength(8);
    want.forEach(([y, h], i) =>
      expectBox(sections.s?.[i], [22.5, y ?? 0, 330, h ?? 0], `section ${i + 1}`),
    );
    const ledgerH = await page
      .locator('.ledger')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(Math.abs(ledgerH - 12328.4)).toBeLessThan(2);
    // The figcaption is 13 px on phones.
    await expect(page.locator('.ledger__photo figcaption')).toHaveCSS('font-size', '13px');
    // Badges wrap in a row (no column stack).
    await expect(page.locator('.ledger__badges')).toHaveCSS('flex-direction', 'row');
    await context.close();
  });

  test('two columns down to 641 px, one column at 640 (§3.2)', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 700, height: 800 } });
    const page = await context.newPage();
    await page.goto(SCENELESS);
    const read = () =>
      page.evaluate(() => {
        const cols = (s: string) =>
          getComputedStyle(document.querySelector(s) as Element).gridTemplateColumns.split(' ')
            .length;
        const l = getComputedStyle(document.querySelector('.ledger') as Element);
        const second = document.querySelectorAll('.ledger > .ledger__section')[1];
        return {
          grid: cols('.ledger__grid'),
          grid6: cols('.ledger__grid--6'),
          grid4: cols('.ledger__grid--4'),
          padding: [l.paddingTop, l.paddingRight, l.paddingBottom, l.paddingLeft],
          gap: second ? getComputedStyle(second).marginTop : '',
        };
      });
    const px = (v: number) => `${+v.toFixed(3)}px`;
    let got = await read();
    expect([got.grid, got.grid6, got.grid4]).toEqual([2, 2, 2]);
    expect(got.padding).toEqual([px(0.14 * 800), px(0.05 * 700), px(0.1 * 800), px(0.05 * 700)]);
    expect(got.gap).toBe(px(0.12 * 800));

    await page.setViewportSize({ width: 641, height: 800 });
    got = await read();
    expect([got.grid, got.grid6, got.grid4]).toEqual([2, 2, 2]);

    await page.setViewportSize({ width: 640, height: 800 });
    got = await read();
    expect([got.grid, got.grid6, got.grid4]).toEqual([1, 1, 1]);
    expect(got.padding).toEqual([px(0.1 * 800), px(0.06 * 640), px(0.08 * 800), px(0.06 * 640)]);
    expect(got.gap).toBe(px(0.09 * 800));
    await context.close();
  });

  test('post cards carry responsive thumbnails and no link-card class (§3.1)', async ({ page }) => {
    await page.goto(SCENELESS);
    const posts = page.locator('.ledger-card--post');
    await expect(posts).toHaveCount(3);
    await expect(page.locator('.ledger-card--post.ledger-card--link')).toHaveCount(0);
    for (const img of await page.locator('.ledger-card__thumb').all()) {
      await expect(img).toHaveAttribute('decoding', 'async');
      await expect(img).toHaveAttribute(
        'srcset',
        /w=400&h=210.* 400w, .*w=700&h=368.* 700w, .*w=800&h=420.* 800w/,
      );
      await expect(img).toHaveAttribute('sizes', /\(max-width: 640px\) 88vw/);
    }
    await expect(page.locator('.ledger__photo img')).toHaveAttribute('decoding', 'async');
  });
});

test.describe('footer', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('matches the original at 1024×768 and overlays the outro', async ({ browser }) => {
    const { context, page } = await open(browser, DESKTOP);
    // Boxes relative to the footer top (original footer top at viewport 354.3).
    const f = await boxesOf(page, '.footer', {
      footer: '.footer',
      top: '.footer__top',
      cols: '.footer__col',
      link: '.footer__col a',
      sub: '.footer__col .footer__sub',
      social: '.footer__social',
      contact: '.footer__contact',
      btn: '.footer__contact-btn',
      icon: '.footer__contact-icon',
      privacy: '.footer__privacy a',
      copyright: '.footer__copyright',
    });
    expectBox(f.footer?.[0], [0, 0, 1024, 413.7], 'footer');
    expectBox(f.top?.[0], [0, 50, 1024, 285.7], 'top row');
    const cols = [
      [36, 104.2],
      [180.2, 95.5],
      [315.6, 185.4],
      [541, 394.4],
    ];
    cols.forEach(([x, w], i) => expectBox(f.cols?.[i], [x ?? 0, 50, w ?? 0, 173.3], `col ${i}`));
    expectBox(f.link?.[0], [36, 50, null, 18.3], 'first link');
    expectBox(f.sub?.[0], [315.6, null, null, 17], 'sub');
    expectBox(f.social?.[0], [541, 144.3, 394.4, 17], 'social');
    expectBox(f.contact?.[0], [36, 263.3, 283.2, 72.3], 'contact');
    expectBox(f.btn?.[0], [36, 263.3, 107.2, 30], 'button');
    expectBox(f.icon?.[0], [113.2, 263.3, 30, 30], 'icon');
    expectBox(f.privacy?.[0], [null, 317.3, 117.6, 18.3], 'privacy');
    expectBox(f.copyright?.[0], [null, 370.7, null, 17], 'copyright');

    // At the end of the page the footer sits over the outro's bottom.
    await page.evaluate(() => window.__px?.engine.lenis?.resize());
    await holdAt(page, await page.evaluate(() => document.documentElement.scrollHeight - 768));
    await expect
      .poll(() =>
        page.evaluate(() => document.querySelector('.footer')?.getBoundingClientRect().top),
      )
      .toBeCloseTo(768 - 413.7, -0.5);
    const outroBottom = await page.evaluate(
      () => document.querySelector('.outro')?.getBoundingClientRect().bottom,
    );
    expect(Math.abs((outroBottom ?? 0) - 768)).toBeLessThan(2);
    // ▾ visible at every width.
    await expect(page.locator('.footer__links-title span')).toBeVisible();
    await context.close();
  });

  test('matches the original at 375×812 and follows the outro', async ({ browser }) => {
    const { context, page } = await open(browser, PHONE);
    const f = await boxesOf(page, '.footer', {
      links: '.footer__links',
      cols: '.footer__col',
      link: '.footer__col a',
      sub: '.footer__col .footer__sub',
      contact: '.footer__contact',
      btn: '.footer__contact-btn',
      privacy: '.footer__privacy a',
      copyright: '.footer__copyright',
    });
    expectBox(f.links?.[0], [15, 50, 345, null], 'link grid');
    // Two columns of 163.5 with an 18 px gap; the second row starts 297.7 below the footer top.
    expectBox(f.cols?.[0], [15, 50, 163.5, 221.7], 'col 1');
    expectBox(f.cols?.[1], [196.5, 50, 163.5, null], 'col 2');
    expectBox(f.cols?.[2], [15, 297.7, 163.5, null], 'col 3');
    expectBox(f.link?.[0], [15, 50, 163.5, 44.3], 'link');
    // "Web Design South Africa" wraps to two lines.
    expectBox(f.sub?.[0], [15, null, 163.5, 62.7], 'wrapped sub');
    expectBox(f.contact?.[0], [15, null, 345, 98.3], 'contact');
    expectBox(f.btn?.[0], [15, null, null, 44], 'button');
    expectBox(f.privacy?.[0], [15, null, 117.6, 44.3], 'privacy');
    expectBox(f.copyright?.[0], [0, null, 375, 41.6], 'copyright');
    // In flow, right after the outro.
    const [outroBottom, footerTop] = await page.evaluate(() => [
      document.querySelector('.outro')?.getBoundingClientRect().bottom ?? 0,
      document.querySelector('.footer')?.getBoundingClientRect().top ?? 0,
    ]);
    expect(Math.abs(outroBottom - footerTop)).toBeLessThan(0.5);
    await expect(page.locator('.footer')).toHaveCSS('position', 'relative');
    // The footer is 835.6 high on the original. Plex Mono's "normal" line height comes out
    // 0.3 px shorter per line here (18 vs 18.3 at 14 px), which adds up over its 17 lines.
    const h = await page.locator('.footer').evaluate((el) => el.getBoundingClientRect().height);
    expect(Math.abs(h - 835.6)).toBeLessThan(6);
    await expect(page.locator('.footer__links-title span')).toBeVisible();
    await context.close();
  });

  test('contact hover shows a cyan disc with a dark arrow', async ({ page, isMobile }) => {
    test.skip(isMobile, 'hover');
    await page.goto(SCENELESS);
    const btn = page.locator('.footer__contact-btn').first();
    await btn.scrollIntoViewIfNeeded();
    const icon = btn.locator('.footer__contact-icon');
    await expect(icon).toHaveCSS('border-top-color', 'rgb(116, 129, 140)');
    await btn.hover();
    await expect(icon).toHaveCSS('background-color', 'rgb(46, 230, 255)');
    await expect(icon).toHaveCSS('color', 'rgb(5, 7, 10)');
    await expect(btn).toHaveCSS('color', 'rgb(214, 221, 227)');
  });

  test('the year is written at boot (§7.4)', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date('2027-03-01T10:00:00Z'));
    await page.goto('/experience?debug');
    await expect(page.locator('.footer [data-year]')).toHaveText('2027');
    await expect(page.locator('.footer__copyright')).toContainText('© 2027 POSITION XERO');
    await context.close();

    // Without JS the served year stays.
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const plain = await noJs.newPage();
    await plain.goto('/experience?debug');
    await expect(plain.locator('.footer [data-year]')).toHaveText('2026');
    await noJs.close();
  });
});

test.describe('no Lottie', () => {
  test.skip(({ isMobile }) => isMobile, 'one run is enough');

  test('lottie-web is not a dependency and not in the bundle', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })).not.toContain(
      'lottie-web',
    );
    for (const file of readdirSync('dist/assets').filter((f) => f.endsWith('.js'))) {
      const js = readFileSync(`dist/assets/${file}`, 'utf8');
      expect(js, file).not.toMatch(/lottie-web|bodymovin/i);
    }
  });
});
