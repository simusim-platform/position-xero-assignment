import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';

/**
 * Accessibility (M13): axe on the 3D path and the static layout, at the desktop and phone
 * projects' sizes; keyboard focus order; and the phone menu's focus trap.
 */

/**
 * Known match-the-original exception (docs/reviews/M13.md): the calculator's light card uses
 * the original's palette, `--heat` #FF6A1F (2.5:1) and translucent ink (2.7–3.9:1) on #EAF2F5.
 * Only `color-contrast`, and only on these elements, is allowed to fail.
 */
const CONTRAST_EXCEPTIONS = [
  '.calc__kicker',
  '.calc-field__ends',
  '.calc__result-sub',
  '#calc-monthly',
  '#calc-customers',
  '.calc__note',
  '.calc__note-link',
  '.calc__cta-link',
];

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function openPage(browser: Browser, options: BrowserContextOptions, url: string) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(url);
  await page.evaluate(() => window.__px?.ready);
  // The loader has lifted and the header and rail are in.
  await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true', { timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

/** Violations left once the documented exception is taken out. */
async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return results.violations
    .map((v) => ({
      id: v.id,
      nodes: v.nodes
        .map((n) => n.target.join(' '))
        .filter(
          (target) =>
            v.id !== 'color-contrast' || !CONTRAST_EXCEPTIONS.some((s) => target.includes(s)),
        ),
    }))
    .filter((v) => v.nodes.length > 0);
}

test.describe('axe', () => {
  test.setTimeout(90_000);

  for (const layout of ['3D', 'static'] as const) {
    test(`no violations on the ${layout} path`, async ({ browser, viewport, isMobile }) => {
      const { context, page } = await openPage(
        browser,
        {
          ...(viewport ? { viewport } : {}),
          isMobile: !!isMobile,
          hasTouch: !!isMobile,
          reducedMotion: layout === 'static' ? 'reduce' : 'no-preference',
        },
        '/experience?debug&no-scenes',
      );
      if (layout === 'static') await expect(page.locator('body')).toHaveClass(/no-3d/);
      expect(await axeViolations(page)).toEqual([]);
      await context.close();
    });
  }
});

interface Stop {
  label: string;
  region: 'skip' | 'header' | 'intro' | 'main' | 'footer' | 'other';
  /** Visible on screen when focused (not transparent, not hidden). */
  visible: boolean;
  inert: boolean;
}

/** Tab from the top of the page until focus wraps; every stop with where it sits. */
async function tabThrough(page: Page, limit = 260): Promise<Stop[]> {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  const stops: Stop[] = [];
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const region = el.classList.contains('skip-link')
        ? 'skip'
        : el.closest('header')
          ? 'header'
          : el.closest('.content-wrap')
            ? 'intro'
            : el.closest('main')
              ? 'main'
              : el.closest('footer')
                ? 'footer'
                : 'other';
      return {
        label: `${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? '').trim().slice(0, 24)}"`,
        region,
        visible: el.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        inert: !!el.closest('[inert]'),
      } as const;
    });
    if (!stop) break;
    if (stops.length > 0 && stop.region === 'skip') break;
    stops.push(stop);
  }
  return stops;
}

/** Region of each stop, with runs collapsed: e.g. skip, header, main, footer. */
const regionRuns = (stops: Stop[]) =>
  stops.map((s) => s.region).filter((r, i, all) => i === 0 || all[i - 1] !== r);

test.describe('keyboard focus order', () => {
  test.setTimeout(120_000);

  test('3D path: skip link, header, first screen, main, footer; hidden layers skipped', async ({
    browser,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'desktop keyboard');
    const { context, page } = await openPage(
      browser,
      { viewport: { width: 1440, height: 900 } },
      '/experience?debug&no-scenes',
    );
    const stops = await tabThrough(page);
    // The first screen (news panel and intro, in the header's wrapper) sits between the header
    // and <main>, as in the DOM.
    expect(regionRuns(stops)).toEqual(['skip', 'header', 'intro', 'main', 'footer']);
    // The hidden hero CTA, gallery, calculator and Cognexa links never take focus.
    expect(stops.filter((s) => !s.visible || s.inert)).toEqual([]);
    // On desktop the first screen's stops are the three news links (the intro CTA is phone-only).
    expect(stops.filter((s) => s.region === 'intro')).toHaveLength(3);
    // (The outro's offer reuses the hero__cta class; the hero's own CTA is in the intro wrapper.)
    expect(stops.some((s) => s.region === 'intro' && s.label.includes('hero__cta'))).toBe(false);
    expect(stops.some((s) => s.label.includes('SELECTED WORK'))).toBe(false);
    await context.close();
  });

  test('static layout: every block in DOM order', async ({ browser, isMobile }) => {
    test.skip(!!isMobile, 'desktop keyboard');
    const { context, page } = await openPage(
      browser,
      { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' },
      '/experience?debug',
    );
    const stops = await tabThrough(page);
    expect(regionRuns(stops)).toEqual(['skip', 'header', 'intro', 'main', 'footer']);
    expect(stops.filter((s) => !s.visible || s.inert)).toEqual([]);
    // In the flow: the gallery, the calculator's sliders and Cognexa are all reachable.
    const labels = stops.map((s) => s.label).join('\n');
    for (const text of ['Cognexa', 'SELECTED WORK', 'calc-field__range', 'cognexa.co.za']) {
      expect(labels).toContain(text);
    }
    await context.close();
  });

  test('skip link is first and moves focus to main', async ({ browser, isMobile }) => {
    test.skip(!!isMobile, 'desktop keyboard');
    const { context, page } = await openPage(
      browser,
      { viewport: { width: 1440, height: 900 } },
      '/experience?debug&no-scenes',
    );
    await page.keyboard.press('Tab');
    const skip = page.locator('.skip-link');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await context.close();
  });
});

test.describe('phone menu focus trap', () => {
  test('Tab and Shift+Tab stay in the menu; closing restores the page as it was', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone only');
    await page.goto('/experience?debug&no-scenes');
    await page.evaluate(() => window.__px?.ready);
    await expect(page.locator('body')).toHaveAttribute('data-gl-ready', 'true', {
      timeout: 20_000,
    });
    // Scroll past the first screen, so the intro copy is hidden (inert) before the menu opens.
    await page.evaluate(() =>
      window.__px?.engine.lenis?.scrollTo(window.innerHeight * 3, { immediate: true, force: true }),
    );
    await expect(page.locator('.kv-intro')).toHaveAttribute('inert', '');

    const toggle = page.locator('.hamburger');
    await toggle.click();
    await expect(page.locator('.side-menu__nav a').first()).toBeFocused();
    const inMenu = () =>
      page.evaluate(() => !!document.activeElement?.closest('.side-menu, .hamburger'));
    const count = await page.locator('.side-menu a').count();
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < count + 2; i++) {
        await page.keyboard.press(key);
        const ok = await page.evaluate(() => {
          const el = document.activeElement;
          // The header stays above the open menu (logo and toggle visible and clickable), so
          // it is part of the trap; nothing behind the menu is.
          return !el || el === document.body || !!el.closest('.side-menu, .header')
            ? true
            : el.outerHTML.slice(0, 120);
        });
        expect(ok, `${key} ×${i + 1}`).toBe(true);
      }
    }
    await page.locator('.side-menu__nav a').first().focus();
    expect(await inMenu()).toBe(true);
    // Everything behind the menu is inert while it is open.
    expect(await page.evaluate(() => (document.querySelector('main') as HTMLElement).inert)).toBe(
      true,
    );

    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    expect(await page.evaluate(() => (document.querySelector('main') as HTMLElement).inert)).toBe(
      false,
    );
    // The hidden intro copy is still inert: closing the menu released only what it locked.
    await expect(page.locator('.kv-intro')).toHaveAttribute('inert', '');
  });
});
