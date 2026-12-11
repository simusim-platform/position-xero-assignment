import { expect, test, type Browser, type Page } from '@playwright/test';
import { fadeWindow } from '../src/ui/works-intro';

/** Scroll position for works-intro progress `p` (runway starts 100 px down, 2.6 vh long). */
const scrollFor = (p: number, vh: number) => 100 + p * 2.6 * vh;

async function scrollTo(page: Page, y: number): Promise<void> {
  await page.evaluate(
    (y) => window.__px?.engine.lenis?.scrollTo(y, { immediate: true, force: true }),
    y,
  );
}

test.describe('works intro fade windows', () => {
  test('ramp the claim and stakes like the original', () => {
    const hero = (p: number) => fadeWindow(p, 0, 0.08, 0.34, 0.1);
    const stakes = (p: number) => fadeWindow(p, 0.52, 0.08, 0.86, 0.14);
    expect(hero(0)).toBe(0);
    expect(hero(0.04)).toBeCloseTo(0.5);
    expect(hero(0.2)).toBe(1);
    expect(hero(0.39)).toBeCloseTo(0.5);
    expect(hero(0.47)).toBe(0);
    expect(stakes(0.47)).toBe(0);
    expect(stakes(0.56)).toBeCloseTo(0.5);
    expect(stakes(0.7)).toBe(1);
    expect(stakes(0.93)).toBeCloseTo(0.5);
    expect(stakes(1)).toBeCloseTo(0);
  });
});

test.describe('works intro layers', () => {
  test('fade with scroll and are inert while hidden', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/experience?debug&no-scenes');
    await page.evaluate(() => window.__px?.ready);
    const vh = await page.evaluate(() => window.innerHeight);
    // The hero's h1 stays exposed; the rest of the hero (with its link) goes inert.
    const hero = page.locator('.hero-layer .hero__sub');
    const claim = page.locator('.hero-layer .hero__claim');
    const stakes = page.locator('.stakes-layer');
    const opacity = (sel: string) =>
      page.evaluate((s) => Number(document.querySelector<HTMLElement>(s)?.style.opacity), sel);

    await expect(hero).toHaveAttribute('inert', '');
    await expect(page.locator('.hero-layer .hero__cta')).toHaveAttribute('inert', '');
    await expect(page.locator('.hero-layer')).not.toHaveAttribute('inert', '');
    const cases: Array<[number, number, number]> = [
      [0.04, 0.5, 0],
      [0.2, 1, 0],
      [0.39, 0.5, 0],
      [0.47, 0, 0],
      [0.56, 0, 0.5],
      [0.7, 0, 1],
      [0.93, 0, 0.5],
    ];
    for (const [p, h, s] of cases) {
      await scrollTo(page, scrollFor(p, vh));
      await expect
        .poll(() => opacity('.hero-layer'), { message: `hero at ${p}` })
        .toBeCloseTo(h, 1);
      await expect
        .poll(() => opacity('.stakes-layer'), { message: `stakes at ${p}` })
        .toBeCloseTo(s, 1);
      if (h < 0.05) await expect(hero).toHaveAttribute('inert', '');
      else await expect(hero).not.toHaveAttribute('inert', '');
      if (s < 0.05) await expect(stakes).toHaveAttribute('inert', '');
      else await expect(stakes).not.toHaveAttribute('inert', '');
      await expect(claim).not.toHaveAttribute('inert', '');
    }
  });

  test('stay in the page flow, visible, without the 3D stage', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/experience?debug');
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    for (const sel of ['.hero-layer', '.stakes-layer']) {
      const layer = page.locator(sel);
      await expect(layer).toHaveCSS('opacity', '1');
      await expect(layer).toHaveCSS('position', 'relative');
      await expect(layer).not.toHaveAttribute('inert', '');
    }
    await expect(page.locator('.hero-layer .hero__cta')).toBeVisible();
    await context.close();
  });

  test('carry the original copy, with the page’s only h1', async ({ page }) => {
    await page.goto('/experience?debug&no-scenes');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('.hero__claim span')).toHaveText([
      'Web design and SEO',
      'for South African businesses',
    ]);
    await expect(page.locator('.hero__services li')).toHaveText([
      'WEB DEVELOPMENT',
      'SEARCH & AI VISIBILITY',
      'LEAD SYSTEMS',
    ]);
    await expect(page.locator('.stakes__line')).toHaveText([
      'Right now, someone within 16 km of you is searching for exactly what you do.',
      'They’ll call whoever looks like the answer.',
      'Today that’s an ad, a map pin, and increasingly a sentence an AI wrote about your competitor.',
    ]);
    await expect(page.locator('.stakes__kicker')).toHaveText(
      'POSITION ZERO IS WHERE THAT DECISION GETS MADE',
    );
  });
});

/** Element boxes measured on the original (spec m6 §6.5 / §6.6). */
async function measure(browser: Browser, phone: boolean) {
  const context = await browser.newContext(
    phone
      ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1024, height: 768 } },
  );
  const page = await context.newPage();
  await page.goto('/experience?debug&no-scenes');
  await page.evaluate(() => document.fonts.ready);
  const boxes = await page.evaluate(() =>
    Object.fromEntries(
      ['.hero__inner', '.hero__claim', '.hero__cta', '.stakes__inner', '.stakes__kicker'].map(
        (sel) => {
          const r = document.querySelector(sel)?.getBoundingClientRect();
          return [sel, r ? [r.x, r.y, r.width, r.height] : null];
        },
      ),
    ),
  );
  await context.close();
  return boxes;
}

test.describe('works intro layout', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('matches the original at 1024×768 and 375×812', async ({ browser }) => {
    const expected = {
      desktop: {
        '.hero__inner': [51.2, 247.6, 532.5, 428.2],
        '.hero__claim': [51.2, 247.6, 532.5, 137.9],
        '.hero__cta': [51.2, 632.2, 425.9, 43.7],
        '.stakes__inner': [51.2, 230.4, 327.7, 334.6],
        '.stakes__kicker': [51.2, 524, 327.7, 41],
      },
      phone: {
        '.hero__inner': [22.5, 183.1, 330, 515.2],
        '.hero__claim': [22.5, 183.1, 330, 104],
        '.hero__cta': [22.5, 633.7, 330, 64.7],
        '.stakes__inner': [22.5, 211.1, 330, 342.4],
        '.stakes__kicker': [22.5, 499.5, 330, 54],
      },
    };
    for (const phone of [false, true]) {
      const boxes = await measure(browser, phone);
      const want = phone ? expected.phone : expected.desktop;
      for (const [sel, box] of Object.entries(want)) {
        const got = boxes[sel] as number[] | null;
        expect(got, sel).not.toBeNull();
        box.forEach((v, i) =>
          expect(
            Math.abs((got?.[i] ?? 0) - v),
            `${sel}[${i}] ${phone ? 'phone' : 'desk'}`,
          ).toBeLessThan(
            // Text-wrapped heights depend on font rasterising; allow a little more there.
            i === 3 ? 4 : 2,
          ),
        );
      }
    }
  });
});

test.describe('works intro scene', () => {
  test('shows the WORKS field and spins the X, and settles back on the first screen', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/experience?debug');
    await page.evaluate(() => window.__px?.ready);
    const vh = await page.evaluate(() => window.innerHeight);
    const state = () =>
      page.evaluate(() => {
        const stage = window.__px?.stage;
        const wall = stage?.scene.children[0] as unknown as {
          material: { uniforms: { uWorksTitleProgress: { value: number } } };
        };
        const q = stage?.refractive?.children[0]?.quaternion;
        return {
          band: wall.material.uniforms.uWorksTitleProgress.value,
          turn: q ? 2 * Math.acos(Math.min(1, Math.abs(q.w))) : 0,
        };
      });
    await scrollTo(page, scrollFor(0.5, vh));
    await expect.poll(async () => (await state()).band, { timeout: 30_000 }).toBeGreaterThan(0.45);
    await expect.poll(async () => (await state()).turn, { timeout: 30_000 }).toBeGreaterThan(0.3);
    await scrollTo(page, 0);
    await expect.poll(async () => (await state()).band, { timeout: 30_000 }).toBeLessThan(0.05);
  });
});
