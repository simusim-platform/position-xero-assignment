import { expect, test } from '@playwright/test';
import { XERO_SIZE, drawLettering, xOutline } from '../src/gl/textures/lettering';

test.describe('hero geometry', () => {
  test('X outline has 16 points with the inner notches where the arms cross', () => {
    const points = xOutline(0.4333, 0.3764);
    expect(points).toHaveLength(16);
    // Top notch and right notch depths (spec m5 §6.1).
    expect(points[2]?.[1]).toBeCloseTo(0.12798, 4);
    expect(points[6]?.[0]).toBeCloseTo(0.14732, 4);
    // Point-symmetric outline.
    for (let i = 0; i < 8; i++) {
      const a = points[i];
      const b = points[i + 8];
      expect((a?.[0] ?? 0) + (b?.[0] ?? 0)).toBeCloseTo(0, 6);
      expect((a?.[1] ?? 0) + (b?.[1] ?? 0)).toBeCloseTo(0, 6);
    }
  });

  test('XERO texture is the size the scene expects', () => {
    expect(XERO_SIZE.width / XERO_SIZE.height).toBeCloseTo(4.816, 3);
    expect(typeof drawLettering).toBe('function');
  });
});

test.describe('hero scene', () => {
  test('builds the wall, grid, wordmark and glass X without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/experience?debug');
    await page.evaluate(() => window.__px?.ready);
    const scene = await page.evaluate(() => {
      const stage = window.__px?.stage;
      return {
        children: stage?.scene.children.length,
        refractive: stage?.refractive !== null,
        wordmark: stage?.animator.get('wordmark2D'),
      };
    });
    expect(scene).toEqual({ children: 4, refractive: true, wordmark: 1 });
    // A few frames run with the glitch timers firing.
    await page.waitForTimeout(2500);
    expect(errors).toEqual([]);
  });

  test('compiles every shader before the first frame', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/experience?debug');
    await page.evaluate(() => window.__px?.ready);
    const programs = () =>
      page.evaluate(() => window.__px?.stage?.renderer.info.programs?.length ?? -1);
    const before = await programs();
    // Long enough for the wall to cut through its patterns and glitches a few times.
    await page.waitForTimeout(6000);
    expect(await programs()).toBe(before);
  });

  test('the first-screen text, news and hint hide on leaving and return', async ({
    page,
  }, info) => {
    test.setTimeout(60_000);
    await page.goto('/experience?debug');
    await page.evaluate(() => window.__px?.ready);
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true', {
      timeout: 15_000,
    });
    const news = page.locator('.news-hud');
    const hint = page.locator('.scroll-hint');
    const intro = page.locator('.kv-intro');
    if (info.project.name === 'phone') {
      await expect(news).toBeHidden();
      await expect(page.locator('.kv-intro__cta')).toBeVisible();
    } else {
      await expect(news).toBeVisible();
      await expect(page.locator('.kv-intro__cta')).toBeHidden();
    }
    await expect(intro).toHaveCSS('opacity', '1');

    await page.evaluate(() =>
      window.__px?.engine.lenis?.scrollTo(3000, { immediate: true, force: true }),
    );
    await expect(hint).toHaveAttribute('data-hidden', 'true');
    await expect(news).toHaveAttribute('data-hidden', 'true');
    await expect(intro).toHaveCSS('opacity', '0');
    await expect(intro).toHaveAttribute('inert', '');
    await expect
      .poll(() => page.evaluate(() => window.__px?.stage?.animator.get('wordmark2D')), {
        timeout: 10_000,
      })
      .toBe(0);

    await page.evaluate(() =>
      window.__px?.engine.lenis?.scrollTo(0, { immediate: true, force: true }),
    );
    await expect(hint).toHaveAttribute('data-hidden', 'false');
    await expect(intro).toHaveCSS('opacity', '1');
    await expect(intro).not.toHaveAttribute('inert', '');
    await expect
      .poll(() => page.evaluate(() => window.__px?.stage?.animator.get('wordmark2D')), {
        timeout: 10_000,
      })
      .toBe(1);
  });

  test('the intro text rises in once the scene is revealed', async ({ page }) => {
    await page.goto('/experience?debug');
    const inner = page.locator('.kv-intro__inner');
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true', {
      timeout: 20_000,
    });
    await expect(inner).toHaveCSS('opacity', '1', { timeout: 5000 });
    await expect(inner).toHaveCSS('transform', 'none');
  });
});
