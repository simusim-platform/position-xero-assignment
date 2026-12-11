import { expect, test, type Browser, type Page } from '@playwright/test';
import { WORKS } from '../src/content/works';
import { rng } from '../src/gl/works/media';
import { magnet, panelsInRange } from '../src/gl/works/panels';
import { itemAtCentre, worksProgress } from '../src/ui/works';
import type { RunwayName, RunwayRegistry } from '../src/scroll/registry';

/** A registry stub with the works runway where it sits at 1024×768 (spec m7 §2.1). */
function runwaysAt(top: number, vh: number): RunwayRegistry {
  return {
    span: (name: RunwayName) =>
      name === 'works' ? { start: top, end: top + 6.3 * vh } : { start: 0, end: 0 },
  } as unknown as RunwayRegistry;
}

/** Active project by gallery progress P, first pass from the top (spec m7 §2.6). */
const ACTIVE_DOWN: Array<[p: number, current: number]> = [
  [0.0, -1],
  [0.05, -1],
  [0.1, 0],
  [0.15, 0],
  [0.2, 1],
  [0.25, 1],
  [0.3, 1],
  [0.35, 2],
  [0.4, 2],
  [0.45, 3],
  [0.5, 3],
  [0.55, 3],
  [0.6, 4],
  [0.65, 4],
  [0.7, 5],
  [0.75, 5],
  [0.8, 5],
  [0.85, 6],
  [0.9, 6],
  [0.95, 6],
  [1.0, 6],
];

test.describe('works gallery maths', () => {
  test('progress spans 7.3 screens from the runway top at the viewport bottom', () => {
    const r = runwaysAt(2864.8, 768);
    expect(worksProgress(r, 2096.8, 768)).toBeCloseTo(0, 6);
    expect(worksProgress(r, 4900, 768)).toBeCloseTo(0.5, 4);
    expect(worksProgress(r, 7703.2, 768)).toBeCloseTo(1, 6);
    expect(worksProgress(r, 9000, 768)).toBe(1);
  });

  test('the centre line picks the item, as in the table', () => {
    const r = runwaysAt(2864.8, 768);
    const enters = [2480.8, 3172.0, 3863.2, 4554.4, 5245.6, 5936.8, 6628.0];
    enters.forEach((y, d) => {
      expect(itemAtCentre(r, y + 0.5, 768), `item ${d}`).toBe(d);
      expect(itemAtCentre(r, y - 0.5, 768), `before item ${d}`).toBe(d - 1);
    });
    expect(itemAtCentre(r, 6628.0 + 0.9 * 768 + 0.5, 768)).toBe(-1);
  });

  test('the magnet pulls the panel index toward whole values', () => {
    // Snap stops (spec m7 §2.5): 8·P → l.
    const stops: Array<[number, number]> = [
      [1.096, 1.038],
      [2.064, 2.026],
      [4, 4],
      [4.968, 4.987],
      [6.904, 6.962],
    ];
    for (const [a, l] of stops) expect(magnet(a)).toBeCloseTo(l, 3);
    // §2.6 rows.
    expect(magnet(0.4)).toBeCloseTo(0.16, 6);
    expect(magnet(0.8)).toBeCloseTo(0.92, 6);
    expect(magnet(7.6)).toBeCloseTo(7.84, 6);
    expect(panelsInRange(0.04, 7)).toBe(false);
    expect(panelsInRange(0.06, 7)).toBe(true);
    expect(panelsInRange(7.96, 7)).toBe(false);
  });

  test('generated art is seeded and the data matches the spec', () => {
    const a = rng(3);
    const b = rng(3);
    const seq = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(seq);
    for (const v of seq) expect(v).toBeGreaterThanOrEqual(0);
    for (const v of seq) expect(v).toBeLessThan(1);
    expect(rng(4)()).not.toBe(seq[0]);
    expect(WORKS.map((w) => w.title)).toEqual([
      'COGNEXA',
      'TINY HOMES SA',
      'OTAKU KULTURE',
      'CAJEE BOTES',
      'VITAL SOCKS',
      'AUSTEK ENGINEERING',
      'PEAK LEADS',
    ]);
    expect(WORKS.map((w) => w.sub)).toEqual([
      'AI SYSTEMS + AUTOMATION',
      'CONFIGURATOR + PAID SEARCH',
      'ANIME + CAR CULTURE MERCH',
      'BOOKINGS + LOCAL SEARCH',
      'CUSTOM SHOPIFY + SEO',
      'INDUSTRIAL SITE + LOCAL SEO',
      '3D SITE + SEO',
    ]);
    expect(WORKS.map((w) => w.pal[0])).toEqual([
      '#2EE6FF',
      '#FF6A1F',
      '#2EE6FF',
      '#2EE6FF',
      '#2EE6FF',
      '#FF6A1F',
      '#2EE6FF',
    ]);
    // Screenshots are client assets: nothing is requested until one is set.
    expect(WORKS.every((w) => w.img === undefined)).toBe(true);
  });
});

/** Jump to gallery progress `p` without the snap moving the page afterwards. */
async function jumpToProgress(page: Page, p: number): Promise<void> {
  await page.evaluate((p) => {
    const px = window.__px;
    if (!px) return;
    const top = px.engine.runways.span('works').start;
    const vh = window.innerHeight;
    px.engine.lenis?.stop();
    px.engine.lenis?.scrollTo(top - vh + p * 7.3 * vh, { immediate: true, force: true });
  }, p);
}

const currentItem = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('.works-item[data-current="true"]');
    return el ? Number(el.dataset.workItem) : -1;
  });

test.describe('works layer', () => {
  test('shows the project under the centre line, scrolling down and back up', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/experience?debug&no-scenes');
    await page.evaluate(() => window.__px?.ready);
    const layer = page.locator('.works-layer');
    await expect(layer).toHaveAttribute('data-visible', 'false');
    await expect(layer).toHaveAttribute('inert', '');

    for (const [p, want] of ACTIVE_DOWN) {
      // P = 0 is the section edge itself; just inside it the layer is up.
      await jumpToProgress(page, p === 0 ? 0.002 : p);
      await expect(layer, `visible at ${p}`).toHaveAttribute('data-visible', 'true');
      await expect.poll(() => currentItem(page), { message: `P ${p}` }).toBe(want);
    }
    // Back up: the same boundaries, and the first project stays above the first item.
    for (const [p, down] of [...ACTIVE_DOWN].reverse()) {
      await jumpToProgress(page, p === 0 ? 0.002 : p);
      const want = down === -1 ? 0 : down;
      await expect.poll(() => currentItem(page), { message: `P ${p} (up)` }).toBe(want);
    }
  });

  test('cross-fades the articles and keeps hidden ones out of reach', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/experience?debug&no-scenes');
    await page.evaluate(() => window.__px?.ready);
    const layer = page.locator('.works-layer');
    const more = page.locator('.works-more a');
    await expect(layer).toHaveCSS('transition-duration', '0.5s');
    await expect(more).toHaveAttribute('tabindex', '-1');
    await expect(page.locator('.works-item[style*="opacity"]')).toHaveCount(7);

    await jumpToProgress(page, 0.5);
    await expect(layer).toHaveAttribute('data-visible', 'true');
    await expect(layer).not.toHaveAttribute('inert', '');
    await expect(layer).toHaveCSS('opacity', '1');
    await expect(more).not.toHaveAttribute('tabindex');
    const items = page.locator('.works-item');
    for (let i = 0; i < 7; i++) {
      const item = items.nth(i);
      const link = item.locator('.works-item__title a');
      if (i === 3) {
        await expect(item).toHaveAttribute('data-current', 'true');
        await expect(item).not.toHaveAttribute('inert', '');
        await expect(link).not.toHaveAttribute('tabindex');
        await expect(link).toHaveCSS('pointer-events', 'auto');
        await expect(item).toHaveCSS('opacity', '1');
      } else {
        await expect(item).toHaveAttribute('data-current', 'false');
        await expect(item).toHaveAttribute('inert', '');
        await expect(link).toHaveAttribute('tabindex', '-1');
        await expect(link).toHaveCSS('pointer-events', 'none');
        await expect(item).toHaveCSS('opacity', '0');
      }
    }
    // Letters land in place.
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(
            document.querySelectorAll<HTMLElement>(
              '.works-item[data-work-item="3"] .works-item__title a span span',
            ),
          ).every((c) => {
            const t = getComputedStyle(c).transform;
            return c.style.opacity === '1' && (t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)');
          }),
        ),
      )
      .toBe(true);

    // Switch project: 3 goes out, 4 comes in, in the same place.
    await jumpToProgress(page, 0.6);
    await expect(items.nth(4)).toHaveCSS('opacity', '1');
    await expect(items.nth(3)).toHaveCSS('opacity', '0');

    // Still up through the works outro, hidden from mission-in on.
    await page.evaluate(() => {
      const px = window.__px;
      const span = px?.engine.runways.span('works-outro');
      if (span) px?.engine.lenis?.scrollTo(span.start + 50, { immediate: true, force: true });
    });
    await expect(page.locator('body')).toHaveAttribute('data-section', 'works_outro');
    await expect(layer).toHaveAttribute('data-visible', 'true');
    await page.evaluate(() => {
      const px = window.__px;
      const span = px?.engine.runways.span('mission-in');
      if (span)
        px?.engine.lenis?.scrollTo(span.start - window.innerHeight + 50, {
          immediate: true,
          force: true,
        });
    });
    await expect(page.locator('body')).toHaveAttribute('data-section', 'mission_in');
    await expect(layer).toHaveAttribute('data-visible', 'false');
    await expect(layer).toHaveAttribute('inert', '');
    await expect(layer).toHaveCSS('opacity', '0');
    await expect(more).toHaveAttribute('tabindex', '-1');
    await expect(more).toHaveCSS('pointer-events', 'none');
    // The project stays current underneath; it simply fades with the layer.
    await expect(items.nth(4)).toHaveCSS('opacity', '1');
  });

  test('carries the original copy for all seven projects', async ({ page }) => {
    await page.goto('/experience?debug&no-scenes');
    await page.evaluate(() => window.__px?.ready);
    const items = page.locator('.works-item');
    await expect(items).toHaveCount(7);
    await expect(page.locator('.works-item__result b')).toHaveText([
      'AI systems',
      'Online quotes',
      'Online orders',
      'WhatsApp bookings',
      'Online store',
      'Quote requests',
      'Booked calls',
    ]);
    await expect(page.locator('.works-item__result i')).toHaveText([
      'AUTOMATION + CUSTOM BUILDS',
      'CONFIGURATOR + PAID SEARCH',
      'STORE + SOCIAL DEMAND',
      'LOCAL SEO + BOOKING',
      'CUSTOM SHOPIFY + SEO',
      'INDUSTRIAL SITE + LOCAL SEO',
      '3D SITE + SEO',
    ]);
    const titles = [
      'Cognexa',
      'Tiny Homes SA',
      'Otaku Kulture',
      'Cajee Botes',
      'Vital Socks',
      'Austek Engineering',
      'Peak Leads',
    ];
    const links = page.locator('.works-item__title a');
    await expect(links).toHaveText(titles);
    for (let i = 0; i < 7; i++) {
      await expect(links.nth(i)).toHaveAttribute('aria-label', titles[i] ?? '');
    }
    await expect(page.locator('h2.works-item__title')).toHaveCount(7);
    await expect(links.first()).toHaveAttribute('href', 'https://www.cognexa.co.za');
    await expect(links.first()).toHaveAttribute('target', '_blank');
    await expect(links.first()).toHaveAttribute('rel', 'noopener noreferrer');
    const anchors = ['tiny-homes-sa', 'otaku-kulture', 'cajee-botes', 'vital-socks'];
    for (const [i, a] of [...anchors, 'austek-engineering', 'peak-leads'].entries()) {
      await expect(links.nth(i + 1)).toHaveAttribute(
        'href',
        `https://www.positionxero.com/work#${a}`,
      );
    }
    await expect(page.locator('.works-item__desc')).toHaveText([
      'Our own AI company: the automation and custom AI builds behind the AI-search work that ships with every engagement here.',
      'Prefab homes specced, priced and enquired for without a showroom visit.',
      'Anime and car-culture merch sold to a fandom that scrolls first and checks out fast.',
      'Orthotics, prosthetics and compression care: assessments booked on WhatsApp, found locally.',
      'Compression socks for nurses, runners and long office days, with a fit finder that sizes every pair by the ankle.',
      'Coded welding and stainless steel fabrication for Gauteng’s production plants, with every service set out and a quote request one click away.',
      'Lead generation for South African trades: a scroll-driven 3D site, a page for every service and a call booking flow.',
    ]);
    const cats = await page
      .locator('.works-item__cats')
      .evaluateAll((uls) =>
        uls.map((ul) => Array.from(ul.querySelectorAll('li')).map((li) => li.textContent)),
      );
    expect(cats).toEqual([
      ['automation', 'ai-search', 'custom-ai'],
      ['lead-gen', 'e-commerce', 'paid-ads'],
      ['e-commerce', 'paid-ads', 'seo'],
      ['healthcare', 'local-seo', 'booking'],
      ['e-commerce', 'web-design', 'seo'],
      ['industrial', 'web-design', 'local-seo'],
      ['lead-gen', 'web-design', 'seo'],
    ]);
    await expect(page.locator('.works-more a')).toHaveText('SELECTED WORK');
    await expect(page.locator('.works-more a')).toHaveAttribute(
      'href',
      'https://www.positionxero.com/work',
    );
    // Seven runway items of 90lvh each.
    const runway = await page.evaluate(() => ({
      items: document.querySelectorAll('[data-runway="works"] .works-scroll__item').length,
      height: document.querySelector<HTMLElement>('[data-runway="works"]')?.offsetHeight ?? 0,
      vh: window.innerHeight,
    }));
    expect(runway.items).toBe(7);
    expect(Math.abs(runway.height - 6.3 * runway.vh)).toBeLessThan(1);
  });

  test('stays in the page flow, visible, without the 3D stage', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/experience?debug');
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    const layer = page.locator('.works-layer');
    await expect(layer).toHaveCSS('position', 'relative');
    await expect(layer).toHaveCSS('opacity', '1');
    await expect(layer).not.toHaveAttribute('inert', '');
    await expect(page.locator('.works-scroll')).toBeHidden();
    const items = page.locator('.works-item');
    for (let i = 0; i < 7; i++) {
      await expect(items.nth(i)).toHaveCSS('position', 'static');
      await expect(items.nth(i)).toHaveCSS('opacity', '1');
      await expect(items.nth(i)).not.toHaveAttribute('style');
    }
    await expect(page.locator('.works-more a')).toBeVisible();
    await expect(page.locator('.works-item__title a').first()).toHaveText('Cognexa');
    await context.close();
  });
});

/** Element boxes, per project, with the layer in place. */
async function measure(browser: Browser, phone: boolean) {
  const context = await browser.newContext(
    phone
      ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1024, height: 768 } },
  );
  const page = await context.newPage();
  await page.goto('/experience?debug&no-scenes');
  await page.evaluate(() => window.__px?.ready);
  await page.evaluate(() => document.fonts.ready);
  const boxes = await page.evaluate(() => {
    const box = (el: Element | null) => {
      const r = el?.getBoundingClientRect();
      return r ? [r.x, r.y, r.width, r.height] : null;
    };
    return {
      more: box(document.querySelector('.works-more')),
      moreLink: box(document.querySelector('.works-more a')),
      items: Array.from(document.querySelectorAll('.works-item')).map((item) => ({
        item: box(item),
        result: box(item.querySelector('.works-item__result')),
        b: box(item.querySelector('.works-item__result b')),
        i: box(item.querySelector('.works-item__result i')),
        title: box(item.querySelector('.works-item__title')),
        desc: box(item.querySelector('.works-item__desc')),
        cats: box(item.querySelector('.works-item__cats')),
      })),
    };
  });
  await context.close();
  return boxes;
}

type Box = Array<number | null>;

/** Compare with ±2 px on position and width, ±4 px on wrapped heights; null skips a value. */
function expectBox(got: number[] | null, want: Box, label: string): void {
  expect(got, label).not.toBeNull();
  want.forEach((v, i) => {
    if (v === null) return;
    expect(Math.abs((got?.[i] ?? 0) - v), `${label}[${i}]`).toBeLessThan(i === 3 ? 4 : 2);
  });
}

test.describe('works layer layout', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('matches the original at 1024×768', async ({ browser }) => {
    const got = await measure(browser, false);
    expectBox(got.more, [51.2, 119.6, 123.6, 22.3], 'more');
    expectBox(got.moreLink, [51.2, 124.9, 123.6, 17], 'more a');
    const titleW = [162.1, 274.3, 245.4, 216.2, 199.1, 351.0, 208.0];
    const bW = [178.5, 224.9, 218.3, 301.4, 196.4, 235.7, 207.9];
    const itemH = [184.4, 184.4, 184.4, 218.4, 184.4, 240.8, 184.4];
    got.items.forEach((it, n) => {
      const two = n === 3 || n === 5;
      const shift = two ? 34 : 0;
      const descH = n === 5 ? 67.2 : 44.8;
      expectBox(it.item, [51.2, 153.6, 471, itemH[n] ?? 0], `item ${n}`);
      expectBox(it.result, [51.2, 153.6, null, two ? 68 : 34], `result ${n}`);
      expectBox(it.b, [67.2, 153.6, bW[n] ?? 0, two ? 68 : 34], `b ${n}`);
      expectBox(it.i, [null, 171.6, null, two ? null : 13], `i ${n}`);
      expectBox(it.title, [51.2, 205.6 + shift, titleW[n] ?? 0, 40], `title ${n}`);
      expectBox(it.desc, [51.2, 255.6 + shift, 471, descH], `desc ${n}`);
      expectBox(it.cats, [51.2, 255.6 + shift + descH + 14, null, 23.6], `cats ${n}`);
    });
  });

  test('matches the original at 375×812', async ({ browser }) => {
    const got = await measure(browser, true);
    expectBox(got.more, [22.5, 99.9, 145.4, 23.3], 'more');
    expectBox(got.moreLink, [22.5, 102.3, 145.4, 21], 'more a');
    const titleW = [121.6, 205.8, 184, 162.1, 149.3, 263.3, 156];
    got.items.forEach((it, n) => {
      const short = n === 1 || n === 2;
      const descH = short ? 44.8 : 67.2;
      expectBox(it.item, [22.5, 129.9, 330, short ? 189.2 : 211.6], `item ${n}`);
      expectBox(it.result, [22.5, 129.9, n === 6 ? 310.1 : 330, 47], `result ${n}`);
      expectBox(it.b, [38.5, 129.9, null, 26], `b ${n}`);
      expectBox(it.i, [38.5, 159.9, n === 6 ? 294.1 : 314, 17], `i ${n}`);
      expectBox(it.title, [22.5, 194.9, titleW[n] ?? 0, 30], `title ${n}`);
      expectBox(it.desc, [22.5, 234.9, 330, descH], `desc ${n}`);
      expectBox(it.cats, [22.5, short ? 293.7 : 316.1, null, 25.4], `cats ${n}`);
    });
  });
});

interface PanelProbe {
  visible: boolean;
  alpha: number;
  x: number;
}

test.describe('works scene', () => {
  test.skip(({ isMobile }) => isMobile, 'the scene is the same on both; one run is enough');

  test('panels and wall art follow the gallery, with no new shaders', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('request', (r) => {
      if (r.url().includes('/img/works/')) errors.push(`requested ${r.url()}`);
    });
    await page.goto('/experience?debug');
    await page.evaluate(() => window.__px?.ready);
    const probe = () =>
      page.evaluate(() => {
        const stage = window.__px?.stage;
        const group = stage?.thumbsScene.children[0];
        const wall = stage?.scene.children[0] as unknown as {
          material: { uniforms: Record<string, { value: number }> };
        };
        const u = wall.material.uniforms;
        return {
          programs: stage?.renderer.info.programs?.length ?? -1,
          index: stage?.works.index ?? -1,
          active: stage?.thumbsActive ?? false,
          panels: (group?.children ?? []).map((m) => ({
            visible: m.visible,
            alpha: (m as unknown as { material: { uniforms: { uAlpha: { value: number } } } })
              .material.uniforms.uAlpha.value,
            x: m.position.x,
          })) as PanelProbe[],
          wall: {
            scroll: u.uScroll?.value ?? -1,
            page: u.uScrollPage?.value ?? -1,
            loaded1: u.uWorks1Loaded?.value ?? -1,
            loaded2: u.uWorks2Loaded?.value ?? -1,
          },
        };
      });

    // On the first screen: seven panels, none drawn once the warm-up frame is past, no art.
    await expect
      .poll(async () => {
        const s = await probe();
        return !s.active && s.panels.every((p) => !p.visible);
      })
      .toBe(true);
    const start = await probe();
    expect(start.panels).toHaveLength(7);
    expect(start.wall.loaded1).toBe(0);
    expect(start.wall.loaded2).toBe(0);

    // Snap stop 3: Cajee Botes centred, neighbours fading at the sides.
    await jumpToProgress(page, 0.5);
    await expect
      .poll(async () => (await probe()).index, { timeout: 150_000 })
      .toBeGreaterThan(3.97);
    const mid = await probe();
    expect(mid.active).toBe(true);
    const centre = mid.panels[3];
    expect(centre?.visible).toBe(true);
    expect(centre?.alpha ?? 0).toBeGreaterThan(0.95);
    expect(Math.abs(centre?.x ?? 1)).toBeLessThan(0.3);
    expect(mid.panels[2]?.visible && (mid.panels[2]?.x ?? 0) < -8).toBe(true);
    expect(mid.panels[4]?.visible && (mid.panels[4]?.x ?? 0) > 8).toBe(true);
    expect(mid.panels[0]?.visible).toBe(false);
    expect(mid.panels[6]?.visible).toBe(false);
    expect(mid.wall.scroll).toBeCloseTo(0.5, 1);
    expect(mid.wall.loaded1).toBe(1);
    expect(mid.wall.loaded2).toBe(1);
    expect(mid.programs).toBe(start.programs);

    // Back on the first screen the thumbs stop drawing.
    await page.evaluate(() =>
      window.__px?.engine.lenis?.scrollTo(0, { immediate: true, force: true }),
    );
    await expect.poll(async () => (await probe()).active, { timeout: 150_000 }).toBe(false);
    const end = await probe();
    expect(end.index).toBeLessThan(0.05);
    expect(end.programs).toBe(start.programs);
    expect(errors).toEqual([]);
  });
});
