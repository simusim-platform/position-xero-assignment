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
