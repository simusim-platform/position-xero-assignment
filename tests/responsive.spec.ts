import { expect, test, type Page } from '@playwright/test';

/**
 * No horizontal scroll at any width from 320 to 2560 (M13 gate), on the 3D path and in the
 * static layout. The page clips `overflow-x` on <body>, which would hide an overflow from
 * `scrollWidth`; each position is therefore checked twice: as shipped, and with that clip
 * lifted, so content that only fits because it is cut off still fails.
 */
const WIDTHS = [320, 360, 375, 414, 640, 768, 1024, 1280, 1440, 1920, 2560];

/** A plausible screen height for each width (phones are tall, desktops 16:9). */
const heightFor = (w: number) => (w < 700 ? 740 : w < 1100 ? 1000 : Math.round(w * 0.5625));

async function scrollToY(page: Page, y: number): Promise<void> {
  await page.evaluate((y) => {
    const lenis = window.__px?.engine.lenis;
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
  }, y);
  // Two frames: the scroll listeners run, then the layers they moved are laid out.
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
}

const widths = (page: Page) =>
  page.evaluate(() => {
    const root = document.documentElement;
    const shipped = { scroll: root.scrollWidth, client: root.clientWidth };
    document.body.style.overflowX = 'visible';
    const unclipped = { scroll: root.scrollWidth, client: root.clientWidth };
    document.body.style.overflowX = '';
    return { shipped, unclipped };
  });

test.describe('no horizontal overflow, 320–2560', () => {
  test.skip(({ isMobile }) => !!isMobile, 'each case sets its own viewport');

  for (const layout of ['3D', 'static'] as const) {
    for (const width of WIDTHS) {
      test(`${layout} layout at ${width} px`, async ({ browser }) => {
        // Software WebGL draws a 2560 px frame slowly; each position waits for two frames.
        test.setTimeout(180_000);
        const height = heightFor(width);
        const context = await browser.newContext({
          viewport: { width, height },
          reducedMotion: layout === 'static' ? 'reduce' : 'no-preference',
        });
        const page = await context.newPage();
        await page.goto('/experience?debug&no-scenes');
        await page.evaluate(() => window.__px?.ready);
        await page.evaluate(() => document.fonts.ready);
        if (layout === 'static') await expect(page.locator('body')).toHaveClass(/no-3d/);

        // Every half screen from the top to the footer passes through every section.
        const total = await page.evaluate(() => document.documentElement.scrollHeight);
        const failures: string[] = [];
        for (let y = 0; y <= total; y += height / 2) {
          await scrollToY(page, y);
          const w = await widths(page);
          if (w.shipped.scroll > w.shipped.client || w.unclipped.scroll > w.unclipped.client) {
            failures.push(`y=${Math.round(y)} ${JSON.stringify(w)}`);
          }
        }
        expect(failures).toEqual([]);
        await context.close();
      });
    }
  }
});
