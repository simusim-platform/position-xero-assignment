import { expect, test, type Page } from '@playwright/test';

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

/** Counts WebGL draw calls and linked programs on every context the page creates. */
const COUNT_GL = () => {
  const counts = { draws: 0, programs: 0 };
  (window as unknown as { __glCounts: typeof counts }).__glCounts = counts;
  for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
    for (const name of ['drawArrays', 'drawElements'] as const) {
      const original = proto[name] as (...args: unknown[]) => void;
      Object.defineProperty(proto, name, {
        value: function (this: unknown, ...args: unknown[]) {
          counts.draws++;
          return original.apply(this, args);
        },
      });
    }
    const link = proto.linkProgram;
    Object.defineProperty(proto, 'linkProgram', {
      value: function (this: WebGLRenderingContext, program: WebGLProgram) {
        counts.programs++;
        return link.call(this, program);
      },
    });
  }
};
const glCounts = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __glCounts: { draws: number; programs: number } }).__glCounts,
  );

test.describe('failed or missing 3D start', () => {
  test.skip(({ isMobile }) => isMobile, 'boot paths are the same on phones');

  test('a controller that throws is undone before the static layout shows', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.addInitScript(COUNT_GL);
    await page.goto('/experience?debug&no-scenes&fail-start');
    await page.evaluate(() => window.__px?.ready);

    // The static layout, with the loader gone.
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true');
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true');
    await expect(page.locator('.header')).toBeVisible();
    expect(await page.evaluate(() => window.__px?.stage ?? null)).toBeNull();
    expect(errors.some((e) => e.includes('fail-start'))).toBe(true);

    // The stage, its canvas and the trail are gone, and nothing draws any more.
    await expect(page.locator('#gl-canvas canvas')).toHaveCount(0);
    await expect(page.locator('.binary-trail')).toHaveCount(0);
    const before = await glCounts(page);
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(800);
    expect((await glCounts(page)).draws).toBe(before.draws);
    // The 3D-only copy controllers let go too: the static layout scrolls with no 3D section.
    await expect(page.locator('body')).toHaveAttribute('data-section', 'kv');
  });

  test('a 3D chunk that never arrives falls back to the static layout', async ({ page }) => {
    test.setTimeout(45_000);
    // Hold the chunk (and its head preload) forever.
    await page.route(/\/assets\/experience-[^/]+\.js$/, () => {});
    await page.goto('/experience?debug&no-scenes');
    await expect(page.locator('#loading')).not.toHaveAttribute('data-done', 'true');
    // Still waiting at 15 s: a slow 3D download gets time before the page gives up on it.
    await page.waitForTimeout(15_000);
    await expect(page.locator('body')).not.toHaveClass(/no-3d/);
    // The 20 s chunk timeout, counted from boot.
    await expect(page.locator('body')).toHaveClass(/no-3d/, { timeout: 9_000 });
    await expect(page.locator('#loading')).toHaveAttribute('data-done', 'true');
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-booted', 'true');
    expect(await page.evaluate(() => window.__px?.stage ?? null)).toBeNull();
  });

  test('without WebGL2 the 3D chunk is never fetched', async ({ page }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type === 'webgl2' || type === 'webgl') return null;
        return (getContext as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof getContext;
    });
    const chunks: string[] = [];
    page.on('request', (req) => {
      if (/\/assets\/experience-[^/]+\.js$/.test(req.url())) chunks.push(req.url());
    });
    await page.goto('/experience?debug');
    await expect(page.locator('html')).toHaveAttribute('data-booted', 'true');
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    await expect(page.locator('html')).toHaveAttribute('data-webgl', '0');
    await page.waitForLoadState('networkidle');
    expect(chunks).toEqual([]);
  });

  test('?no-scenes needs ?debug: production visitors always get the scenes', async ({
    context,
  }) => {
    test.setTimeout(60_000);
    // Shader programs linked by the time the loader lifts: the scenes add many.
    const programs = async (url: string) => {
      const page = await context.newPage();
      await page.addInitScript(COUNT_GL);
      await page.goto(url);
      await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true', {
        timeout: 20_000,
      });
      const count = (await glCounts(page)).programs;
      await page.close();
      return count;
    };
    const scenesless = await programs('/experience?debug&no-scenes');
    const production = await programs('/experience?no-scenes');
    expect(production).toBeGreaterThan(scenesless);
  });
});
