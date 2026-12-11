import { expect, test } from '@playwright/test';

test.describe('static shell', () => {
  test('renders every ledger section in order', async ({ page }) => {
    await page.goto('/experience?debug');
    await expect(page.locator('.ledger__label')).toHaveText([
      'Who You’re Working With',
      'The Problem',
      'What We Do',
      'Why Position Xero',
      'Our Process',
      'Industries',
      'Markets',
      'From the Blog',
    ]);
    await expect(page.locator('.rail__label')).toHaveText([
      'DEMAND',
      'PROOF',
      'POSITION ZERO',
      'CALCULATOR',
      'METHOD',
      'SERVICES',
    ]);
  });

  test('uses the original font faces', async ({ page }) => {
    await page.goto('/experience?debug');
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
    });
    expect(new Set(loaded)).toEqual(new Set(['Inter', 'Archivo', 'IBM Plex Mono']));
  });

  test('external links open safely', async ({ page }) => {
    await page.goto('/experience?debug');
    const unsafe = await page.$$eval(
      'a[target="_blank"]',
      (links) => links.filter((a) => !(a.getAttribute('rel') ?? '').includes('noopener')).length,
    );
    expect(unsafe).toBe(0);
  });
});

test.describe('phone menu', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone only');

  test('opens, traps focus start, and closes with Escape and backdrop', async ({ page }) => {
    await page.goto('/experience?debug');
    const toggle = page.locator('.hamburger');
    const menu = page.locator('.side-menu');
    await expect(page.locator('.header__nav')).toBeHidden();
    await expect(page.locator('.rail')).toBeHidden();

    await toggle.click();
    await expect(menu).toHaveClass(/is-open/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.side-menu__nav a').first()).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveClass(/is-open/);
    await expect(toggle).toBeFocused();

    await toggle.click();
    await page.locator('.side-menu__backdrop').click({ position: { x: 10, y: 300 } });
    await expect(menu).not.toHaveClass(/is-open/);
  });
});

test.describe('desktop chrome', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop only');

  test('shows nav, contact button and rail; hides hamburger', async ({ page }) => {
    await page.goto('/experience?debug');
    await expect(page.locator('.header__nav a')).toHaveCount(5);
    // Since M13 the header is also visibility-hidden (out of the tab order) until the loader lifts.
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true', {
      timeout: 20_000,
    });
    await expect(page.locator('.btn-contact')).toBeVisible();
    await expect(page.locator('.hamburger')).toBeHidden();
    // On the first screen the rail is hidden; it fades in with the works intro.
    await expect(page.locator('.rail')).not.toHaveClass(/is-visible/);
    await expect(page.locator('.rail')).toHaveCSS('opacity', '0');
  });
});

test.describe('phone menu keyboard and scroll', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone only');

  test('locks scroll, keeps Tab inside the menu and toggle, closes on link click', async ({
    page,
  }) => {
    await page.goto('/experience?debug');
    await page.locator('.hamburger').click();
    await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');

    const links = await page.locator('.side-menu a').count();
    for (let i = 0; i < links + 3; i++) {
      await page.keyboard.press('Tab');
      // Focus may leave to the browser UI (body), but never to the page behind the menu.
      const inside = await page.evaluate(() => {
        const el = document.activeElement;
        return !el || el === document.body || !!el.closest('.side-menu, .header');
      });
      expect(inside).toBe(true);
    }

    // The toggle stays on top of the panel so it can close the menu.
    const box = await page.locator('.hamburger').boundingBox();
    if (!box) throw new Error('hamburger has no box');
    const hit = await page.evaluate(
      (pt) => document.elementFromPoint(pt.x, pt.y)?.closest('.hamburger') !== null,
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    expect(hit).toBe(true);

    // Keep the page here: the links point at the live site.
    await page.evaluate(() => document.addEventListener('click', (e) => e.preventDefault()));
    await page.locator('.side-menu__nav a[href$="#more"]').first().click();
    await expect(page.locator('.side-menu')).not.toHaveClass(/is-open/);
  });
});

test.describe('landmarks and resize', () => {
  test('main holds the ledger and outro, and the footer follows it', async ({ page }) => {
    await page.goto('/experience?debug');
    await expect(page.locator('main .ledger')).toHaveCount(1);
    await expect(page.locator('main .outro')).toHaveCount(1);
    await expect(page.locator('main .footer')).toHaveCount(0);
  });

  test('ledger buttons keep button colours, not the link colour', async ({ page }) => {
    await page.goto('/experience?debug');
    const btn = page.locator('.ledger__prose .ledger__btn:not(.ledger__btn--solid)').first();
    await expect(btn).toHaveCSS('color', 'rgb(242, 245, 247)');
  });

  test('the phone menu closes when the window grows past phone width', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone only');
    await page.goto('/experience?debug');
    await page.locator('.hamburger').click();
    await expect(page.locator('.side-menu')).toHaveClass(/is-open/);
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator('.side-menu')).not.toHaveClass(/is-open/);
    await expect(page.locator('html')).not.toHaveClass(/menu-open/);
    expect(await page.locator('main').evaluate((m) => (m as HTMLElement).inert)).toBe(false);
  });
});
