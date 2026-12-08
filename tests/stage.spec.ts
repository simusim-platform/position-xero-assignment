import { expect, test } from '@playwright/test';

/**
 * These tests time the loader, camera and scroll, not the scenes. Software-rendered WebGL here
 * runs the full hero at a few frames a second, so they load the page without scene layers.
 */
const SCENELESS = '/experience?no-scenes';

test.describe('WebGL stage', () => {
  test('mounts a sticky canvas over the runways and starts without console errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/experience');
    const canvas = page.locator('#gl-canvas canvas');
    await expect(canvas).toHaveCount(1);
    await expect(canvas).toHaveAttribute('aria-hidden', 'true');
    await page.evaluate(() => window.__px?.stage?.ready);
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true', { timeout: 8000 });
    const box = await canvas.boundingBox();
    const vp = page.viewportSize();
    expect(box?.width).toBe(vp?.width);
    expect(box?.height).toBe(vp?.height);
    // Still pinned to the viewport deep inside the runways.
    await page.evaluate(() => window.scrollTo(0, 6000));
    await expect.poll(async () => (await canvas.boundingBox())?.y).toBe(0);
    expect(errors).toEqual([]);
  });

  test('caps the drawing buffer at 1.5× device pixels', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 800, height: 600 },
      deviceScaleFactor: 3,
    });
    const page = await context.newPage();
    await page.goto(SCENELESS);
    const size = await page
      .locator('#gl-canvas canvas')
      .evaluate((c) => [(c as HTMLCanvasElement).width, (c as HTMLCanvasElement).height]);
    expect(size).toEqual([1200, 900]);
    await context.close();
  });

  test('reveals the scene from the loader over 3 s after the intro', async ({ page }) => {
    test.setTimeout(40_000);
    await page.goto(SCENELESS);
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true', { timeout: 8000 });
    const early = await page.evaluate(() => window.__px?.stage?.animator.get('loaded') ?? -1);
    expect(early).toBeLessThan(0.9);
    await expect
      // Headless software WebGL runs below 30 fps, which stretches the tween; allow for it.
      .poll(() => page.evaluate(() => window.__px?.stage?.animator.get('loaded') ?? -1), {
        timeout: 20_000,
      })
      .toBe(1);
  });

  test('tightens the camera on the first screen and relaxes it after', async ({ page }) => {
    await page.goto(SCENELESS);
    await page.evaluate(() => window.__px?.stage?.ready);
    expect(await page.evaluate(() => window.__px?.stage?.animator.get('kvZoom'))).toBe(1);
    await page.evaluate(() =>
      window.__px?.engine.lenis?.scrollTo(3000, { immediate: true, force: true }),
    );
    await expect.poll(() => page.evaluate(() => window.__px?.stage?.currentSection)).toBe('works');
    await expect
      .poll(() => page.evaluate(() => window.__px?.stage?.animator.get('kvZoom') ?? 1), {
        timeout: 4000,
      })
      .toBe(0);
  });

  test('survives losing and regaining the WebGL context', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(SCENELESS);
    await page.evaluate(() => window.__px?.stage?.ready);
    const lost = await page.evaluate(() => {
      const gl = window.__px?.stage?.renderer.getContext();
      const ext = gl?.getExtension('WEBGL_lose_context');
      if (!ext) return false;
      (window as unknown as { __lose: WEBGL_lose_context }).__lose = ext;
      ext.loseContext();
      return true;
    });
    test.skip(!lost, 'WEBGL_lose_context unavailable');
    await page.waitForTimeout(300);
    await page.evaluate(() =>
      (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext(),
    );
    // Frames keep rendering after the restore: the reveal tween still reaches the end.
    await expect
      .poll(() => page.evaluate(() => window.__px?.stage?.animator.get('loaded') ?? -1), {
        timeout: 25_000,
      })
      .toBe(1);
    expect(
      await page.evaluate(() => window.__px?.stage?.renderer.getContext().isContextLost()),
    ).toBe(false);
    expect(errors).toEqual([]);
  });
  test('starts drawing when the tab is hidden and shown before the first frame', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      let hidden = false;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.addEventListener('DOMContentLoaded', () => {
        hidden = true;
        document.dispatchEvent(new Event('visibilitychange'));
        hidden = false;
        document.dispatchEvent(new Event('visibilitychange'));
      });
    });
    await page.goto(SCENELESS);
    await expect
      .poll(() => page.evaluate(() => window.__px?.stage?.animator.get('loaded') ?? -1), {
        timeout: 25_000,
      })
      .toBe(1);
  });
});
