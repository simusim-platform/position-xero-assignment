import { expect, test } from '@playwright/test';

const TAGLINE = 'Web development & SEO for service businesses.';

test.describe('loader', () => {
  test('plays on the first visit: tagline resolves, then it fades and reveals the header', async ({
    page,
  }) => {
    await page.goto('/experience');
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
    await page.goto('/experience');
    const t0 = Date.now();
    await page.evaluate(() => window.__px?.loader.loader?.finished);
    const elapsed = Date.now() - t0;
    expect(elapsed).toBeLessThan(1800);
  });

  test('a second visit in the same session skips the drawing', async ({ page }) => {
    await page.goto('/experience');
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true', { timeout: 4000 });
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/intro-seen/);
    await expect(page.locator('.loading__stage')).toBeHidden();
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true');
    expect(await page.evaluate(() => window.__px?.loader.loader ?? null)).toBeNull();
  });

  test('reduced motion shows no loader', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/experience');
    await expect(page.locator('#loading')).toBeHidden();
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true');
  });

  test('reveals the header about 600 ms after the fade starts, as the original does', async ({
    page,
  }) => {
    await page.goto('/experience');
    const gap = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let fadeAt = 0;
          const loading = document.getElementById('loading');
          const check = () => {
            if (!fadeAt && loading?.dataset.done === 'true') fadeAt = performance.now();
            if (fadeAt && document.body.dataset.glReady === 'true')
              resolve(performance.now() - fadeAt);
            else requestAnimationFrame(check);
          };
          check();
        }),
    );
    expect(gap).toBeGreaterThan(520);
    expect(gap).toBeLessThan(760);
  });

  test('the loader still leaves if the page never reports ready', async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(document.fonts, 'ready', { value: new Promise(() => {}) }),
    );
    const t0 = Date.now();
    await page.goto('/experience');
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true', {
      timeout: 9000,
    });
    // Released by the safety exit, not by the (blocked) ready signal.
    expect(Date.now() - t0).toBeGreaterThan(5500);
  });
});
