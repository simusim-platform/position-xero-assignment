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
});
