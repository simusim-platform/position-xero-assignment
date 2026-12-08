import { expect, test } from '@playwright/test';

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
    await page.goto('/experience');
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
    await page.goto('/experience');
    const calc = await page
      .locator('[data-runway="calc"]')
      .evaluate((el) => (el as HTMLElement).offsetHeight);
    expect(calc).toBe(Math.round(768 * 2.6));
  });
});

test.describe('scroll chrome', () => {
  test.skip(({ isMobile }) => isMobile, 'rail is desktop only');

  test('sets section, light theme and rail item as the page scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/experience');
    const at = async (y: number) => {
      await page.evaluate(
        (top) =>
          window.__px?.engine.lenis?.scrollTo(top, { immediate: true }) ?? window.scrollTo(0, top),
        y,
      );
      await page.waitForTimeout(100);
      return page.evaluate(() => ({
        section: document.body.dataset.section,
        light: document.body.dataset.light,
        rail:
          document.querySelector<HTMLElement>('.rail__item[data-active="true"]')?.dataset.rail ??
          null,
      }));
    };
    expect(await at(11500)).toEqual({ section: 'mission', light: 'true', rail: 'mission' });
    expect(await at(14000)).toEqual({ section: 'calc', light: 'true', rail: 'calc' });
    expect(await at(19500)).toEqual({ section: 'service', light: 'false', rail: 'service' });
    expect(await at(24000)).toEqual({ section: 'cognexa', light: 'false', rail: null });
    expect(await at(26000)).toEqual({ section: 'footer', light: 'false', rail: null });
    await expect(page.locator('.header')).toHaveClass(/is-compact/);
  });
});
