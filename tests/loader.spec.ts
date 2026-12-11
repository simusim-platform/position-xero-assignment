import { expect, test } from '@playwright/test';

/**
 * These tests time the loader, camera and scroll, not the scenes. Software-rendered WebGL here
 * runs the full hero at a few frames a second, so they load the page without scene layers.
 */
const SCENELESS = '/experience?debug&no-scenes';

const TAGLINE = 'Web development & SEO for service businesses.';

test.describe('loader', () => {
  test('plays on the first visit: tagline resolves, then it fades and reveals the header', async ({
    page,
  }) => {
    await page.goto(SCENELESS);
    const loading = page.locator('#loading');
    await expect(loading).not.toHaveAttribute('data-done', 'true');
    await expect(page.locator('.loading__char')).toHaveCount(TAGLINE.length);
    await expect
      .poll(() =>
        page
          .locator('#loading-text')
          .evaluate((el) => (el.textContent ?? '').split(String.fromCharCode(160)).join(' ')),
      )
      .toBe(TAGLINE);
    await expect(loading).toHaveAttribute('data-done', 'true', { timeout: 4000 });
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true');
    await expect(page.locator('.header')).toHaveCSS('opacity', '1');
    expect(await page.evaluate(() => sessionStorage.getItem('px-intro-seen'))).toBe('1');
  });

  test('the drawing finishes about a second after load, like the original', async ({ page }) => {
    await page.goto(SCENELESS);
    const t0 = Date.now();
    await page.evaluate(() => window.__px?.loader.loader?.finished);
    const elapsed = Date.now() - t0;
    expect(elapsed).toBeLessThan(1800);
  });

  test('a second visit in the same session skips the drawing', async ({ page }) => {
    await page.goto(SCENELESS);
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true', { timeout: 4000 });
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/intro-seen/);
    await expect(page.locator('.loading__stage')).toBeHidden();
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true');
    expect(await page.evaluate(() => window.__px?.loader.loader ?? null)).toBeNull();
  });

  test('reduced motion shows no loader', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(SCENELESS);
    await expect(page.locator('#loading')).toBeHidden();
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true');
  });

  test('reveals the header about 600 ms after the fade starts, as the original does', async ({
    page,
  }) => {
    // Record both attribute changes the moment they happen (rAF polling is too coarse when
    // software WebGL slows frames down).
    await page.addInitScript(() => {
      const marks: Record<string, number> = {};
      (window as unknown as { __marks: typeof marks }).__marks = marks;
      new MutationObserver(() => {
        const loading = document.getElementById('loading');
        if (!marks.fade && loading?.dataset.done === 'true') marks.fade = performance.now();
        if (!marks.reveal && document.body?.dataset.glReady === 'true')
          marks.reveal = performance.now();
      }).observe(document, { attributes: true, subtree: true });
    });
    await page.goto(SCENELESS);
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true', { timeout: 8000 });
    const gap = await page.evaluate(() => {
      const m = (window as unknown as { __marks: Record<string, number> }).__marks;
      return (m.reveal ?? 0) - (m.fade ?? 0);
    });
    expect(gap).toBeGreaterThan(560);
    // Two 300 ms timers; each can fire up to one (slow, software-rendered) frame late here.
    expect(gap).toBeLessThan(1000);
  });

  test('without WebGL the loader lifts at once and the page shows its static layout', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type.startsWith('webgl')) return null;
        return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof original;
    });
    await page.goto(SCENELESS);
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true');
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true');
  });
});
