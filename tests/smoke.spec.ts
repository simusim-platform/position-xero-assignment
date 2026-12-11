import { expect, test } from '@playwright/test';

for (const path of ['/', '/experience']) {
  test(`${path} boots without console errors and is noindex`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(path);

    await expect(page).toHaveTitle('What We Can Build | Position Xero');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );
    await expect(page.locator('html')).toHaveAttribute('data-booted', 'true');
    expect(errors).toEqual([]);
  });
}

test('test hooks are absent without ?debug (production build)', async ({ page }) => {
  await page.goto('/experience');
  await expect(page.locator('html')).toHaveAttribute('data-booted', 'true');
  const hooks = await page.evaluate(() => ({
    px: 'px' + typeof window.__px,
    outro: 'outro' + typeof window.__outro,
    trail: 'trail' + typeof window.__trail,
  }));
  expect(hooks).toEqual({ px: 'pxundefined', outro: 'outroundefined', trail: 'trailundefined' });
});

test('?debug exposes the hooks, and teardown stops the frame loop', async ({ page }) => {
  await page.goto('/experience?debug&no-scenes');
  await page.evaluate(() => window.__px?.ready);
  expect(await page.evaluate(() => typeof window.__outro)).toBe('object');
  const frames = () => page.evaluate(() => window.__px?.stage?.renderCounts.frames ?? -1);
  await expect.poll(frames, { timeout: 15_000 }).toBeGreaterThan(0);
  await page.evaluate(() => window.__px?.teardown());
  const after = await frames();
  await page.waitForTimeout(600);
  expect(await frames()).toBe(after);
  // The trail canvas is gone with the stage's own canvas.
  await expect(page.locator('.binary-trail')).toHaveCount(0);
  await expect(page.locator('#gl-canvas canvas')).toHaveCount(0);
});
