import { expect, test, type Page } from '@playwright/test';

/**
 * These tests time the loader, camera and scroll, not the scenes. Software-rendered WebGL here
 * runs the full hero at a few frames a second, so they load the page without scene layers.
 */
const SCENELESS = '/experience?debug&no-scenes';

// Runway tops and heights measured on the original at 1440×900 (docs/spec/m2-scroll.md).
const RUNWAYS_1440: Array<[string, number, number]> = [
  ['kv', 0, 900],
  ['works-intro', 1000, 2340],
  ['works', 3340, 5670],
  ['works-outro', 9010, 1260],
  ['mission-in', 10270, 900],
  ['mission', 11170, 1890],
  ['calc', 13060, 2340],
  ['vision', 15400, 1620],
  ['vision-out', 17020, 1350],
  ['service-in', 18370, 900],
  ['service', 19270, 4050],
  ['cognexa', 23320, 1710],
];

test.describe('scroll runways', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop geometry');

  test('runway tops and heights match the original at 1440×900', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(SCENELESS);
    const got = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-runway]')].map((el) => [
        el.dataset.runway,
        Math.round(el.getBoundingClientRect().top + window.scrollY),
        el.offsetHeight,
      ]),
    );
    expect(got).toEqual(RUNWAYS_1440);
    const ledgerTop = await page
      .locator('.ledger')
      .evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));
    expect(ledgerTop).toBe(25030);
  });

  test('runways follow the viewport height', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(SCENELESS);
    const calc = await page
      .locator('[data-runway="calc"]')
      .evaluate((el) => (el as HTMLElement).offsetHeight);
    expect(calc).toBe(Math.round(768 * 2.6));
  });
});

async function scrollToY(page: Page, y: number) {
  await page.evaluate((top) => {
    const lenis = window.__px?.engine.lenis;
    if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
    else window.scrollTo(0, top);
  }, y);
  await page.waitForTimeout(80);
}

test.describe('scroll chrome', () => {
  test.skip(({ isMobile }) => isMobile, 'rail is desktop only');
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(SCENELESS);
    await page.evaluate(() => document.fonts.ready);
  });

  const read = (page: Page) =>
    page.evaluate(() => ({
      section: document.body.dataset.section,
      light: document.body.dataset.light,
      rail:
        document.querySelector<HTMLElement>('.rail__item[data-active="true"]')?.dataset.rail ??
        null,
      visible: document.querySelector('.rail')?.classList.contains('is-visible'),
      ticks: document.querySelectorAll('.rail__sub[data-active="true"]').length,
    }));

  // [scrollY, section, light, rail item, ticks] sampled on the original at 1440×900.
  const SAMPLES: Array<[number, string, string, string | null, number]> = [
    [0, 'kv', 'false', null, 0],
    [200, 'works_intro', 'false', 'kv', 0],
    [1300, 'works_intro', 'false', 'kv', 1],
    [2500, 'works', 'false', 'works', 2],
    [5800, 'works', 'false', 'works', 3],
    [8200, 'works_outro', 'false', 'works', 3],
    [9414, 'mission_in', 'true', 'works', 4],
    [10300, 'mission', 'true', 'mission', 4],
    [11371, 'mission', 'true', 'mission', 5],
    [12200, 'calc', 'true', 'calc', 6],
    [12832, 'calc', 'true', 'calc', 7],
    [13074, 'calc', 'true', 'calc', 8],
    [14971, 'vision', 'true', 'vision', 9],
    [15400, 'vision', 'true', 'vision', 10],
    // Dark from vision-out on, as the original reads scrolling down (spec m10 §2.3).
    [16200, 'vision_out', 'false', 'service', 10],
    [17200, 'vision_out', 'false', 'service', 11],
    [17950, 'service_in', 'false', 'service', 12],
    [19300, 'service', 'false', 'service', 12],
    [22500, 'cognexa', 'false', null, 12],
    [24200, 'footer', 'false', null, 12],
  ];

  test('section, theme, rail item and ticks match the original along the page', async ({
    page,
  }) => {
    for (const [y, section, light, rail, ticks] of SAMPLES) {
      await scrollToY(page, y);
      expect(await read(page), `at ${y}`).toEqual({
        section,
        light,
        rail,
        visible: rail !== null,
        ticks,
      });
    }
    await expect(page.locator('.header')).toHaveClass(/is-compact/);
  });

  test('header stays over the scenes and hides on the way down past Cognexa', async ({ page }) => {
    await scrollToY(page, 5000);
    await scrollToY(page, 6000);
    await expect(page.locator('body')).toHaveAttribute('data-header-hidden', 'false');
    await scrollToY(page, 22600);
    await scrollToY(page, 22900);
    await expect(page.locator('body')).toHaveAttribute('data-header-hidden', 'true');
    await scrollToY(page, 22500);
    await expect(page.locator('body')).toHaveAttribute('data-header-hidden', 'false');
  });

  test('snaps to the original stops after wheel input, and not in free stretches', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    // [start, expected rest] measured on the original at 1440×900.
    const cases: Array<[number, number | null]> = [
      [2000, null],
      [4500, 4135],
      [6250, 6520],
      [8500, null],
      [9250, 9460],
      [12000, 11170],
      [12250, 13060],
      [17500, 16120],
      [17750, 19270],
      [22000, 20530],
      [22500, 23959],
      [24500, null],
    ];
    for (const [start, rest] of cases) {
      await scrollToY(page, start);
      await page.mouse.move(700, 450);
      await page.mouse.wheel(0, 4);
      await page.waitForTimeout(2200);
      const y = await page.evaluate(() => window.scrollY);
      if (rest === null) expect(Math.abs(y - start), `free at ${start}`).toBeLessThan(40);
      else expect(Math.abs(y - rest), `${start} → ${rest}`).toBeLessThan(3);
    }
  });
});

test.describe('scroll engine edge cases', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop browser with a narrow window');

  test('the page does not scroll under the open phone menu', async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 900 });
    await page.goto(SCENELESS);
    await page.locator('.hamburger').click();
    await page.mouse.move(100, 450);
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.keyboard.press('Escape');
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  });

  test('with reduced motion the page drops the 3D stage for the static layout', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(SCENELESS);
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    expect(await page.evaluate(() => window.__px?.engine.lenis ?? null)).toBeNull();
    expect(await page.evaluate(() => window.__px?.stage ?? null)).toBeNull();
    await expect(page.locator('.gl-stage')).toBeHidden();
    // Runways collapse, so the ledger follows the first screen directly.
    const calc = await page
      .locator('[data-runway="calc"]')
      .evaluate((el) => (el as HTMLElement).offsetHeight);
    expect(calc).toBe(0);
  });

  test('the skip link moves focus to the main content', async ({ page }) => {
    await page.goto(SCENELESS);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
  });
});
