import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import {
  FIELD_FORMATS,
  calculate,
  computeCalc,
  formatCustomers,
  formatRand,
  rangeFill,
} from '../src/ui/calc-math';
import { calcLayerFrame } from '../src/ui/calc';
import { detectCurrency, priceText } from '../src/ui/currency';
import { visionProgress } from '../src/ui/mission';
import type { RunwayName, RunwayRegistry } from '../src/scroll/registry';

/**
 * M9: the revenue calculator on the calc runway. Numbers from docs/spec/m9-calculator.md.
 * Page checks load without scene layers (`?no-scenes`); the HTML layer does not need them.
 */
const SCENELESS = '/experience?debug&no-scenes';

const DESKTOP_VIEW: BrowserContextOptions = { viewport: { width: 1024, height: 768 } };
const PHONE_VIEW: BrowserContextOptions = {
  viewport: { width: 375, height: 812 },
  isMobile: true,
  hasTouch: true,
};

/** The 20 combinations read from the original's DOM (spec §9). */
interface Row {
  set: [number, number, number];
  worth: string;
  leads: string;
  close: string;
  annual: string;
  monthly: string;
  customers: string;
  fill: [string, string, string];
}
const row = (
  set: [number, number, number],
  worth: string,
  leads: string,
  close: string,
  annual: string,
  monthly: string,
  customers: string,
  fill: string,
): Row => ({
  set,
  worth,
  leads,
  close,
  annual,
  monthly,
  customers,
  fill: fill.split(' ') as [string, string, string],
});
const ROWS: Row[] = [
  row([2500, 30, 15], 'R2,500', '30', '15%', 'R135,000', 'R11,250', '4.5', '11.39% 26.32% 28.57%'),
  row([250, 5, 1], 'R250', '5', '1%', 'R150', 'R13', '0.1', '0.00% 0.00% 0.00%'),
  row(
    [20000, 100, 50],
    'R20,000',
    '100',
    '50%',
    'R12,000,000',
    'R1,000,000',
    '50',
    '100.00% 100.00% 100.00%',
  ),
  row([250, 7, 1], 'R250', '7', '1%', 'R210', 'R18', '0.1', '0.00% 2.11% 0.00%'),
  row([250, 5, 2], 'R250', '5', '2%', 'R300', 'R25', '0.1', '0.00% 0.00% 2.04%'),
  row([500, 13, 7], 'R500', '13', '7%', 'R5,460', 'R455', '0.9', '1.27% 8.42% 12.24%'),
  row([750, 33, 3], 'R750', '33', '3%', 'R8,910', 'R743', '1', '2.53% 29.47% 4.08%'),
  row([1000, 10, 10], 'R1,000', '10', '10%', 'R12,000', 'R1,000', '1', '3.80% 5.26% 18.37%'),
  row([1250, 21, 50], 'R1,250', '21', '50%', 'R157,500', 'R13,125', '11', '5.06% 16.84% 100.00%'),
  row([3000, 99, 10], 'R3,000', '99', '10%', 'R356,400', 'R29,700', '9.9', '13.92% 98.95% 18.37%'),
  row([4750, 47, 23], 'R4,750', '47', '23%', 'R616,170', 'R51,348', '11', '22.78% 44.21% 44.90%'),
  row([5000, 50, 25], 'R5,000', '50', '25%', 'R750,000', 'R62,500', '13', '24.05% 47.37% 48.98%'),
  row(
    [7500, 64, 33],
    'R7,500',
    '64',
    '33%',
    'R1,900,800',
    'R158,400',
    '21',
    '36.71% 62.11% 65.31%',
  ),
  row([9750, 8, 17], 'R9,750', '8', '17%', 'R159,120', 'R13,260', '1.4', '48.10% 3.16% 32.65%'),
  row([12500, 100, 1], 'R12,500', '100', '1%', 'R150,000', 'R12,500', '1', '62.03% 100.00% 0.00%'),
  row(
    [15000, 77, 49],
    'R15,000',
    '77',
    '49%',
    'R6,791,400',
    'R565,950',
    '38',
    '74.68% 75.79% 97.96%',
  ),
  // Leads set to 3: the range clamps to its min 5 before the event fires.
  row([17250, 3, 50], 'R17,250', '5', '50%', 'R517,500', 'R43,125', '2.5', '86.08% 0.00% 100.00%'),
  row([20000, 5, 1], 'R20,000', '5', '1%', 'R12,000', 'R1,000', '0.1', '100.00% 0.00% 0.00%'),
  row([6250, 17, 13], 'R6,250', '17', '13%', 'R165,750', 'R13,813', '2.2', '30.38% 12.63% 24.49%'),
  row(
    [19750, 91, 37],
    'R19,750',
    '91',
    '37%',
    'R7,979,790',
    'R664,983',
    '34',
    '98.73% 90.53% 73.47%',
  ),
];

const RANGES = { worth: [250, 20000], leads: [5, 100], close: [1, 50] } as const;
const clampTo = (v: number, [min, max]: readonly [number, number]) =>
  Math.min(max, Math.max(min, v));

test.describe('calculator maths', () => {
  test('all 20 sampled rows (spec §9)', () => {
    expect(ROWS).toHaveLength(20);
    for (const [i, r] of ROWS.entries()) {
      // The browser clamps before the controller reads the value (row 17).
      const worth = clampTo(r.set[0], RANGES.worth);
      const leads = clampTo(r.set[1], RANGES.leads);
      const close = clampTo(r.set[2], RANGES.close);
      const label = `row ${i + 1}`;
      expect(FIELD_FORMATS.worth(worth), label).toBe(r.worth);
      expect(FIELD_FORMATS.leads(leads), label).toBe(r.leads);
      expect(FIELD_FORMATS.close(close), label).toBe(r.close);
      expect(calculate(worth, leads, close), label).toEqual({
        annual: r.annual,
        monthly: r.monthly,
        customers: r.customers,
      });
      expect(
        [
          rangeFill(worth, ...RANGES.worth),
          rangeFill(leads, ...RANGES.leads),
          rangeFill(close, ...RANGES.close),
        ],
        label,
      ).toEqual(r.fill);
    }
  });

  test('rounding and expression order (spec §4)', () => {
    expect(formatRand(51347.5)).toBe('R51,348');
    expect(formatRand(13812.5)).toBe('R13,813');
    expect(formatRand(742.5)).toBe('R743');
    expect(formatRand(12.5)).toBe('R13');
    expect(formatRand(1_000_000)).toBe('R1,000,000');
    // The annual figure comes from the unrounded monthly one.
    const r = computeCalc(4750, 47, 23);
    expect(r.monthly).toBeCloseTo(51347.5, 6);
    expect(formatRand(r.annual)).toBe('R616,170');
    expect(computeCalc(10, 7, 1).monthly).toBe(7 * (1 / 100) * 10);
    for (const [x, s] of [
      [1, '1'],
      [0.05, '0.1'],
      [0.07, '0.1'],
      [9.9, '9.9'],
      [10.5, '11'],
      [4.5, '4.5'],
    ] as const) {
      expect(formatCustomers(x), String(x)).toBe(s);
    }
    expect(rangeFill(5, 5, 5)).toBe('0.00%');
  });

  test('layer fade: ×1.6 entry, 8·dt smoothing, exit on vision (spec §5)', () => {
    const settle = (c: number, v: number) => {
      let f = calcLayerFrame(0, c, v, 0.016);
      for (let i = 0; i < 400; i++) f = calcLayerFrame(f.g, c, v, 0.016);
      return f;
    };
    // One frame moves 8·dt of the way; dt ≥ 0.125 jumps straight to the target.
    expect(calcLayerFrame(0, 1, 0, 0.05).g).toBeCloseTo(0.4, 6);
    expect(calcLayerFrame(0, 1, 0, 0.2).g).toBe(1);
    const cases: Array<[number, number, number, number, boolean]> = [
      [0.01, 0, 0, 7.872, false],
      [0.25, 0, 0.4, 4.8, true],
      [0.625, 0, 1, 0, true],
      [1, 0.25, 0.5, 4, true],
      [1, 0.5, 0, 8, true],
      [1, 0.98, 0, 8, false],
    ];
    for (const [c, v, opacity, blur, visible] of cases) {
      const f = settle(c, v);
      expect(f.opacity, `c ${c} v ${v}`).toBeCloseTo(opacity, 3);
      expect(f.blur, `c ${c} v ${v}`).toBeCloseTo(blur, 2);
      expect(f.visible, `c ${c} v ${v}`).toBe(visible);
    }
    expect(settle(0.021, 0).visible).toBe(true);
    expect(settle(1, 0.979).visible).toBe(true);
  });

  test('vision progress at the scroll map positions', () => {
    const at = (ca: number, vh: number) => {
      const vt = ca + 2.6 * vh;
      const r = {
        span: (name: RunwayName) => (name === 'vision' ? { start: vt, end: vt + 1.8 * vh } : null),
      } as unknown as RunwayRegistry;
      return (y: number) => visionProgress(r, y, vh);
    };
    const desk = at(11159.2, 768);
    expect(desk(12388.0)).toBeCloseTo(0, 4);
    expect(desk(12580.0)).toBeCloseTo(0.25, 3);
    expect(desk(12772.0)).toBeCloseTo(0.5, 3);
    expect(desk(13140.6)).toBeCloseTo(0.98, 3);
    const phone = at(11792.8, 812);
    expect(phone(13092.0)).toBeCloseTo(0, 3);
    expect(phone(13295.0)).toBeCloseTo(0.25, 3);
    expect(phone(13887.8)).toBeCloseTo(0.98, 3);
  });

  test('currency detection and price text (spec §6)', () => {
    const env = { stored: null, userAgent: 'Mozilla/5.0', timeZone: '', language: 'en-US' };
    expect(detectCurrency({ ...env, timeZone: 'Africa/Johannesburg' })).toBe('zar');
    expect(detectCurrency({ ...env, timeZone: 'Africa/Windhoek' })).toBe('zar');
    expect(detectCurrency({ ...env, timeZone: 'Africa/Accra' })).toBe('usd');
    expect(detectCurrency({ ...env, timeZone: 'Europe/London' })).toBe('usd');
    expect(detectCurrency({ ...env, timeZone: 'UTC', language: 'en-ZA' })).toBe('zar');
    expect(detectCurrency({ ...env, timeZone: 'Etc/GMT+2', language: 'af-za' })).toBe('zar');
    expect(detectCurrency({ ...env, timeZone: 'UTC' })).toBe('usd');
    expect(detectCurrency({ ...env, userAgent: 'Googlebot/2.1', timeZone: 'Europe/Paris' })).toBe(
      'zar',
    );
    expect(detectCurrency({ ...env, stored: 'usd', timeZone: 'Africa/Johannesburg' })).toBe('usd');
    expect(detectCurrency({ ...env, stored: 'eur', timeZone: 'Africa/Johannesburg' })).toBe('zar');
    expect(priceText(49.9, 'usd')).toBe('$49.90');
    expect(priceText(49.9, 'zar')).toBe('R499');
    expect(priceText(99.9, 'zar')).toBe('R999');
    expect(priceText(149.9, 'zar')).toBe('R1,499');
  });
});

/** Jump to `y` and hold there (no snap). */
async function holdAt(page: Page, y: number): Promise<void> {
  await page.evaluate((y) => {
    const lenis = window.__px?.engine.lenis;
    lenis?.stop();
    lenis?.scrollTo(y, { immediate: true, force: true });
  }, y);
}

const tops = (page: Page) =>
  page.evaluate(() => {
    const r = window.__px?.engine.runways;
    return {
      vh: window.innerHeight,
      ca: r?.span('calc').start ?? 0,
      vt: r?.span('vision').start ?? 0,
    };
  });

async function openPage(browser: Browser, view: BrowserContextOptions, url = SCENELESS) {
  const context = await browser.newContext(view);
  const page = await context.newPage();
  await page.goto(url);
  await page.evaluate(() => window.__px?.ready);
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

/** Everything the controller writes, read from the DOM. */
const readOutputs = (page: Page) =>
  page.evaluate(() => {
    const text = (id: string) => document.getElementById(id)?.textContent ?? null;
    const fill = (id: string) =>
      document.getElementById(id)?.style.getPropertyValue('--fill') ?? null;
    return {
      worth: text('calc-worth-out'),
      leads: text('calc-leads-out'),
      close: text('calc-close-out'),
      annual: text('calc-annual'),
      monthly: text('calc-monthly'),
      customers: text('calc-customers'),
      fill: [fill('calc-worth'), fill('calc-leads'), fill('calc-close')],
    };
  });

const expectRow = async (page: Page, r: Row, label: string) => {
  expect(await readOutputs(page), label).toEqual({
    worth: r.worth,
    leads: r.leads,
    close: r.close,
    annual: r.annual,
    monthly: r.monthly,
    customers: r.customers,
    fill: r.fill,
  });
};

/** Set the three ranges the way the spec's probe did: value, then an `input` event. */
const setValues = (page: Page, values: [number, number, number]) =>
  page.evaluate((values) => {
    ['calc-worth', 'calc-leads', 'calc-close'].forEach((id, i) => {
      const input = document.getElementById(id) as HTMLInputElement;
      input.value = String(values[i]);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }, values);

test.describe('calculator markup and outputs', () => {
  test('carries the original copy, ids and slider parameters (spec §3)', async ({ page }) => {
    await page.goto(SCENELESS);
    const calc = page.locator('.calc');
    await expect(calc).toHaveCount(1);
    const order = await page.evaluate(() => {
      const el = document.querySelector('.calc');
      return [
        el?.parentElement?.tagName,
        el?.previousElementSibling?.className,
        el?.nextElementSibling?.className,
      ];
    });
    // Between the mission and vision copy; since M13 the fixed copy layers sit inside <main>.
    expect(order).toEqual(['MAIN', 'mv mv--mission', 'mv mv--vision']);
    await expect(calc).toHaveAttribute('data-visible', /true|false/);
    await expect(calc.locator('.calc__kicker')).toHaveText('FREE TOOL');
    await expect(calc.locator('h2.calc__title')).toHaveText(
      'How much revenue are missed leads costing you?',
    );
    await expect(calc.locator('.calc__text')).toHaveText(
      'Set your own three numbers to see what a month of qualified leads would be worth to your business.',
    );
    await expect(calc.locator('label.calc-field__label')).toHaveText([
      'What’s a new customer worth to you?',
      'How many qualified leads a month?',
      'What share of those do you close?',
    ]);
    const params = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLInputElement>('.calc input')).map((i) => [
        i.id,
        i.type,
        i.min,
        i.max,
        i.step,
        i.getAttribute('value'),
      ]),
    );
    expect(params).toEqual([
      ['calc-worth', 'range', '250', '20000', '250', '2500'],
      ['calc-leads', 'range', '5', '100', '1', '30'],
      ['calc-close', 'range', '1', '50', '1', '15'],
    ]);
    await expect(calc.locator('.calc-field__ends span')).toHaveText([
      'R250',
      'R20,000+',
      '5',
      '100',
      '1%',
      '50%',
    ]);
    await expect(calc.locator('.calc__total')).toHaveText('R135,000/year');
    await expect(calc.locator('.calc__result-label')).toHaveText(
      'in revenue at the numbers you entered',
    );
    await expect(calc.locator('.calc__result-sub')).toHaveText('R11,250/mo · 4.5 new customers/mo');
    await expect(calc.locator('.calc__note')).toHaveText(
      'This is arithmetic on the three numbers you set above (customer value × leads × close rate), not a projection of what we would deliver. If you don’t know your close rate yet, that’s the first thing worth measuring. See how to count your enquiries for realistic starting inputs.',
    );
    await expect(calc.locator('a.calc__note-link')).toHaveAttribute(
      'href',
      'https://www.positionxero.com/blog/conversion-tracking-for-lead-generation',
    );
    const cta = calc.locator('.calc__cta a.calc__cta-link');
    await expect(cta).toHaveText('Talk through your numbers →');
    await expect(cta).toHaveAttribute('href', 'https://www.positionxero.com/contact');
  });

  test('initial outputs and track fills (spec §14.3)', async ({ page }) => {
    await page.goto(SCENELESS);
    const first = ROWS[0];
    if (!first) throw new Error('no rows');
    await expectRow(page, first, 'initial');
  });

  test('all 20 rows through the page, in rand for both page currencies', async ({ page }) => {
    await page.goto(SCENELESS);
    for (const cls of ['px-zar', 'px-usd']) {
      await page.evaluate((cls) => {
        document.documentElement.classList.remove('px-zar', 'px-usd');
        document.documentElement.classList.add(cls);
      }, cls);
      for (const [i, r] of ROWS.entries()) {
        await setValues(page, r.set);
        await expectRow(page, r, `${cls} row ${i + 1}`);
        expect(await page.locator('.calc').textContent()).not.toContain('$');
      }
    }
  });

  test('a few rows through the real sliders', async ({ browser, isMobile }) => {
    test.skip(isMobile, 'runs in its own desktop context');
    const { context, page } = await openPage(browser, DESKTOP_VIEW);
    const t = await tops(page);
    await holdAt(page, t.ca);
    await expect(page.locator('.calc')).toHaveAttribute('data-visible', 'true');
    for (const i of [10, 18, 6, 13]) {
      const r = ROWS[i];
      if (!r) throw new Error(`row ${i}`);
      await page.locator('#calc-worth').fill(String(r.set[0]));
      await page.locator('#calc-leads').fill(String(r.set[1]));
      await page.locator('#calc-close').fill(String(r.set[2]));
      await expectRow(page, r, `row ${i + 1}`);
    }
    // Pointer: clicking the track's ends jumps to the min and max.
    const box = await page.locator('#calc-close').boundingBox();
    if (!box) throw new Error('no close slider');
    await page.mouse.click(box.x + box.width - 1, box.y + box.height / 2);
    await expect(page.locator('#calc-close-out')).toHaveText('50%');
    await page.mouse.click(box.x + 1, box.y + box.height / 2);
    await expect(page.locator('#calc-close-out')).toHaveText('1%');
    await expect(page.locator('#calc-close')).toHaveJSProperty('value', '1');
    await context.close();
  });
});

test.describe('calculator keyboard and ARIA', () => {
  test.skip(({ isMobile }) => isMobile, 'runs in its own desktop context');

  test('arrows, Page Up/Down and Home/End move one slider without scrolling (spec §10)', async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const { context, page } = await openPage(browser, DESKTOP_VIEW);
    const t = await tops(page);
    // Settle on the calc snap stop with smooth scrolling left running.
    await page.evaluate((y) => window.__px?.engine.lenis?.scrollTo(y, { immediate: true }), t.ca);
    await expect(page.locator('.calc')).toHaveAttribute('data-visible', 'true');
    const y0 = await page.evaluate(() => window.scrollY);

    const leads = page.locator('#calc-leads');
    await leads.focus();
    const steps: Array<[string, string]> = [
      ['ArrowRight', '31'],
      ['ArrowUp', '32'],
      ['ArrowLeft', '31'],
      ['ArrowDown', '30'],
      ['ArrowRight', '31'],
      ['PageUp', '41'],
      ['PageDown', '32'],
      ['Home', '5'],
      ['End', '100'],
    ];
    for (const [key, value] of steps) {
      await page.keyboard.press(key);
      await expect(leads, key).toHaveJSProperty('value', value);
      await expect(page.locator('#calc-leads-out'), key).toHaveText(value);
    }
    // At 100 leads, 15 % close, R2,500: 15 customers, R37,500 a month.
    await expect(page.locator('#calc-customers')).toHaveText('15');
    await expect(page.locator('#calc-monthly')).toHaveText('R37,500');
    await expect(page.locator('#calc-annual')).toHaveText('R450,000');
    expect(await leads.evaluate((el) => el.style.getPropertyValue('--fill'))).toBe('100.00%');
    expect(await leads.evaluate((el) => el.matches(':focus-visible'))).toBe(true);

    // Worth: ±1975, snapped to the 250 grid.
    const worth = page.locator('#calc-worth');
    await worth.focus();
    await page.keyboard.press('PageUp');
    await expect(worth).toHaveJSProperty('value', '4500');
    await expect(page.locator('#calc-worth-out')).toHaveText('R4,500');
    await page.keyboard.press('PageDown');
    await expect(worth).toHaveJSProperty('value', '2500');
    await page.keyboard.press('End');
    await expect(page.locator('#calc-worth-out')).toHaveText('R20,000');

    await page.waitForTimeout(400);
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - y0)).toBeLessThan(1);
    await context.close();
  });

  test('tab order, focus halo and inert while hidden', async ({ browser }) => {
    test.setTimeout(60_000);
    const { context, page } = await openPage(browser, DESKTOP_VIEW);
    const t = await tops(page);
    const calc = page.locator('.calc');

    // Before the calculator arrives it is inert: nothing in it takes focus or the pointer.
    await holdAt(page, t.ca - t.vh * 1.5);
    await expect(calc).toHaveAttribute('inert', '');
    await expect(calc).toHaveAttribute('data-visible', 'false');
    await expect(calc).toHaveCSS('pointer-events', 'none');
    await page.locator('#calc-worth').focus();
    expect(await page.evaluate(() => document.activeElement?.id ?? '')).not.toBe('calc-worth');

    await holdAt(page, t.ca);
    await expect(calc).not.toHaveAttribute('inert');
    await expect(calc).toHaveCSS('pointer-events', 'auto');
    await page.locator('#calc-worth').focus();
    const active = () =>
      page.evaluate(() => document.activeElement?.id || document.activeElement?.className || '');
    await page.keyboard.press('Tab');
    expect(await active()).toBe('calc-leads');
    await page.keyboard.press('Tab');
    expect(await active()).toBe('calc-close');

    // Ranges drop the outline for the thumb halo. getComputedStyle cannot read the thumb
    // pseudo-element, so check the halo rule exists and applies (`:focus-visible` matches
    // after keyboard focus), and that the rendered thumb changes when focus moves on.
    const close = page.locator('#calc-close');
    await expect(close).toHaveCSS('outline-style', 'none');
    const halo = await page.evaluate(() =>
      Array.from(document.styleSheets)
        .flatMap((sheet) => Array.from(sheet.cssRules))
        .filter(
          (r): r is CSSStyleRule =>
            r instanceof CSSStyleRule &&
            r.selectorText === '.calc-field__range:focus-visible::-webkit-slider-thumb',
        )
        .map((r) => r.style.boxShadow),
    );
    expect(halo).toHaveLength(1);
    // The build minifies the colour (rgba(255,106,31,.3) → #ff6a1f4d).
    expect(halo[0]).toMatch(/^0 0 0 4px (#ff6a1f4d|rgba\(255, ?106, ?31, ?0?\.3\)),/);
    expect(await close.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
    const focused = await close.screenshot();

    await page.keyboard.press('Tab');
    expect(await active()).toBe('calc__note-link');
    expect(Buffer.compare(focused, await close.screenshot())).not.toBe(0);
    await page.keyboard.press('Tab');
    expect(await active()).toBe('calc__cta-link');
    await expect(page.locator('.calc__cta-link')).toHaveCSS('outline-color', 'rgb(46, 230, 255)');

    // Faded out into the vision copy: inert again.
    await holdAt(page, t.vt);
    await expect(calc).toHaveAttribute('inert', '');
    await expect(calc).toHaveCSS('pointer-events', 'none');
    expect(await page.evaluate(() => document.activeElement?.closest('.calc') ?? null)).toBeNull();
    await context.close();
  });

  test('labels, descriptions and output semantics (spec §3.2)', async ({ browser }) => {
    const { context, page } = await openPage(browser, DESKTOP_VIEW);
    const t = await tops(page);
    await holdAt(page, t.ca);
    await expect(page.locator('.calc')).toHaveAttribute('data-visible', 'true');
    const sliders: Array<[string, string, string]> = [
      ['What’s a new customer worth to you?', 'R2,500', 'calc-worth'],
      ['How many qualified leads a month?', '30', 'calc-leads'],
      ['What share of those do you close?', '15%', 'calc-close'],
    ];
    for (const [name, , id] of sliders) {
      const slider = page.getByRole('slider', { name, exact: true });
      await expect(slider).toHaveCount(1);
      await expect(slider).toHaveAttribute('id', id);
      await expect(slider).toHaveAttribute('aria-describedby', `${id}-out`);
      await expect(slider).not.toHaveAttribute('aria-valuetext');
      await expect(slider).not.toHaveAttribute('aria-label');
      await expect(slider).not.toHaveAttribute('role');
      await expect(page.locator(`output#${id}-out`)).toHaveAttribute('for', id);
    }
    // Chromium's own accessibility tree: Playwright's description helper skips <output>.
    const cdp = await context.newCDPSession(page);
    const tree = async () => {
      const { nodes } = (await cdp.send('Accessibility.getFullAXTree')) as {
        nodes: Array<{
          ignored: boolean;
          role?: { value: string };
          name?: { value: string };
          description?: { value: string };
        }>;
      };
      const live = nodes.filter((n) => !n.ignored);
      return {
        sliders: live
          .filter((n) => n.role?.value === 'slider')
          .map((n) => [n.name?.value, n.description?.value]),
        statuses: live.filter((n) => n.role?.value === 'status').length,
      };
    };
    expect(await tree()).toEqual({
      sliders: sliders.map(([name, description]) => [name, description]),
      statuses: 3,
    });
    // The description follows the output text.
    await page.locator('#calc-worth').fill('4750');
    await expect
      .poll(async () => (await tree()).sliders[0])
      .toEqual(['What’s a new customer worth to you?', 'R4,750']);
    // No live regions or roles of our own; <output> brings its implicit status role.
    await expect(page.locator('.calc [aria-live], .calc [role]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'How much revenue' })).toHaveCount(1);

    // Hidden (inert): out of the accessibility tree.
    await holdAt(page, t.ca - t.vh);
    await expect(page.locator('.calc')).toHaveAttribute('inert', '');
    await expect.poll(async () => (await tree()).sliders).toEqual([]);
    await context.close();
  });
});

/** Inline styles the fade controller writes. */
const readLayer = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('.calc');
    const blur = /blur\(([-\d.e+]+)px\)/.exec(el?.style.filter ?? '')?.[1];
    return {
      opacity: Number(el?.style.opacity ?? NaN),
      blur: Number(blur ?? NaN),
      visible: el?.dataset.visible,
      inert: el?.hasAttribute('inert') ?? false,
      section: document.body.dataset.section,
      light: document.body.dataset.light,
      rail: document.querySelector<HTMLElement>('.rail__item[data-active="true"]')?.dataset.rail,
    };
  });

async function checkFade(browser: Browser, view: BrowserContextOptions): Promise<void> {
  const { context, page } = await openPage(browser, view);
  const t = await tops(page);
  const c = (v: number) => t.ca - t.vh + v * t.vh;
  const v = (x: number) => t.vt - t.vh + x * t.vh;
  // Runway geometry from the original (spec §2.1): vision top = calc top + 2.6 vh.
  expect(Math.abs(t.vt - t.ca - 2.6 * t.vh)).toBeLessThan(1);
  // [scrollY, calcIn, vision, visible, section, rail]
  const probes: Array<[number, number, number, string, string]> = [
    [c(0) - 4, 0, 0, 'false', 'mission'],
    [c(0.02) - 3, 0.02 - 3 / t.vh, 0, 'false', 'calc'],
    [c(0.02) + 3, 0.02 + 3 / t.vh, 0, 'true', 'calc'],
    [c(0.25), 0.25, 0, 'true', 'calc'],
    [c(0.5), 0.5, 0, 'true', 'calc'],
    [c(0.7), 0.7, 0, 'true', 'calc'],
    [t.ca, 1, 0, 'true', 'calc'],
    [v(0) - 4, 1, 0, 'true', 'calc'],
    [v(0) + 4, 1, 4 / t.vh, 'true', 'vision'],
    [v(0.25), 1, 0.25, 'true', 'vision'],
    [v(0.5), 1, 0.5, 'true', 'vision'],
    [v(0.98) - 3, 1, 0.98 - 3 / t.vh, 'true', 'vision'],
    [v(0.98) + 3, 1, 0.98 + 3 / t.vh, 'false', 'vision'],
    [t.vt, 1, 1, 'false', 'vision'],
  ];
  for (const [y, calcIn, vision, visible, section] of probes) {
    // Settled values of the spec's formulas (§5), written out independently.
    const o = Math.min(Math.min(1, 1.6 * calcIn), Math.max(0, 1 - 2 * vision));
    const opacity = visible === 'true' ? o : 0;
    const blur = (1 - o) * 8;
    const rail = section;
    await holdAt(page, y);
    await expect
      .poll(
        async () => {
          const s = await readLayer(page);
          return (
            Math.abs(s.opacity - opacity) < 0.01 &&
            Math.abs(s.blur - blur) < 0.1 &&
            s.visible === visible &&
            s.inert === (visible !== 'true' || opacity < 0.01) &&
            s.section === section &&
            (view.isMobile || s.rail === rail) &&
            s.light === 'true'
          );
        },
        { message: `at ${y.toFixed(1)}: ${JSON.stringify(await readLayer(page))}` },
      )
      .toBe(true);
  }
  // No CSS transitions on the layer: every value is per frame.
  await expect(page.locator('.calc')).toHaveCSS('transition-duration', '0s');
  await context.close();
}

test.describe('calculator fade across the calc runway', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('fades in with calcIn and out with vision at 1024×768 (spec §2.5, §5)', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    await checkFade(browser, DESKTOP_VIEW);
  });

  test('fades in with calcIn and out with vision at 375×812', async ({ browser }) => {
    test.setTimeout(90_000);
    await checkFade(browser, PHONE_VIEW);
  });

  test('a released scroll settles on calc top or vision top (spec §2.4)', async ({ browser }) => {
    test.setTimeout(90_000);
    const { context, page } = await openPage(browser, DESKTOP_VIEW);
    const t = await tops(page);
    for (const [from, to] of [
      [t.ca + 300, t.ca],
      [t.vt - 300, t.vt],
    ] as const) {
      await page.evaluate((y) => {
        const lenis = window.__px?.engine.lenis;
        lenis?.start();
        lenis?.scrollTo(y, { immediate: true, force: true });
      }, from);
      await page.mouse.move(500, 400);
      await page.mouse.wheel(0, 2);
      await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 })
        .toBeGreaterThan(to - 2);
      await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 })
        .toBeLessThan(to + 2);
    }
    await context.close();
  });
});

type Box = Array<number | null>;

/** ±2 px on position and width (±tol), ±4 px on heights; null skips a value. */
function expectBox(got: number[] | null | undefined, want: Box, label: string, tol = 2): void {
  expect(got, label).toBeTruthy();
  want.forEach((v, i) => {
    if (v === null) return;
    expect(Math.abs((got?.[i] ?? 0) - v), `${label}[${i}] = ${got?.[i]}`).toBeLessThan(
      i === 3 ? 4 : tol,
    );
  });
}

/** Boxes and a few computed styles at calc top, fonts loaded, layer settled. */
async function measure(browser: Browser, view: BrowserContextOptions) {
  const { context, page } = await openPage(browser, view);
  const t = await tops(page);
  await holdAt(page, t.ca);
  await expect.poll(async () => (await readLayer(page)).opacity).toBe(1);
  const got = await page.evaluate(() => {
    const box = (s: string) => {
      const r = document.querySelector(s)?.getBoundingClientRect();
      return r ? [r.x, r.y, r.width, r.height] : null;
    };
    const all = (s: string) =>
      Array.from(document.querySelectorAll(s)).map((el) => {
        const r = el.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height];
      });
    const css = (s: string, ...props: string[]) => {
      const el = document.querySelector(s);
      const cs = el ? getComputedStyle(el) : null;
      return props.map((p) => cs?.getPropertyValue(p) ?? '');
    };
    // Pseudo-element styles are not computable; read the thumb and track rules instead.
    const rule = (selector: string) =>
      Array.from(document.styleSheets)
        .flatMap((sheet) => Array.from(sheet.cssRules))
        .find((r): r is CSSStyleRule => r instanceof CSSStyleRule && r.selectorText === selector)
        ?.style;
    const thumb = rule('.calc-field__range::-webkit-slider-thumb');
    const track = rule('.calc-field__range::-webkit-slider-runnable-track');
    return {
      layoutWidth: document.documentElement.clientWidth,
      calc: box('.calc'),
      inner: box('.calc__inner'),
      kicker: box('.calc__kicker'),
      title: box('.calc__title'),
      text: box('.calc__text'),
      fields: box('.calc__fields'),
      field: all('.calc-field'),
      label: box('.calc-field__label'),
      value: box('.calc-field__value'),
      range: box('.calc-field__range'),
      ends: box('.calc-field__ends'),
      endSpans: all('.calc-field:first-child .calc-field__ends span'),
      result: box('.calc__result'),
      total: box('.calc__total'),
      totalNum: box('.calc__total-num'),
      totalUnit: box('.calc__total-unit'),
      resultLabel: box('.calc__result-label'),
      resultSub: box('.calc__result-sub'),
      note: box('.calc__note'),
      cta: box('.calc__cta'),
      ctaLink: box('.calc__cta-link'),
      styles: {
        calc: css('.calc', 'padding-top', 'padding-bottom'),
        kicker: css('.calc__kicker', 'font-size', 'letter-spacing', 'color'),
        title: css('.calc__title', 'font-size', 'font-weight', 'color'),
        label: css('.calc-field__label', 'font-size', 'color'),
        value: css('.calc-field__value', 'font-size'),
        ends: css('.calc-field__ends span', 'font-size', 'color'),
        total: css('.calc__total-num', 'font-size'),
        sub: css('.calc__result-sub b', 'color', 'font-weight'),
        note: css('.calc__note', 'font-family', 'font-size', 'line-height'),
        cta: css('.calc__cta-link', 'font-size', 'color'),
      },
      thumb: [thumb?.width, thumb?.height, thumb?.marginTop, thumb?.borderRadius],
      track: [track?.height, track?.cssText.includes('var(--fill)')],
    };
  });
  await context.close();
  return got;
}

test.describe('calculator layout', () => {
  test.skip(({ isMobile }) => isMobile, 'one run covers both sizes');

  test('matches the original at 1024×768 (spec §8.3, §8.4)', async ({ browser }) => {
    test.setTimeout(60_000);
    const got = await measure(browser, DESKTOP_VIEW);
    // Measured with a 15 px classic scrollbar (layout width 1009); headless Chromium has none,
    // so the centred column sits 7.5 px further right. Widths and vw-based sizes are unchanged.
    expect(got.layoutWidth).toBe(1024);
    const dx = (1024 - 1009) / 2;
    const at = (x: number, y: number, w: number, h: number): Box => [x + dx, y, w, h];
    expectBox(got.calc, [0, 0, 1024, 768], 'calc');
    expectBox(got.inner, at(224.5, 130, 560, 597.5), 'inner');
    expectBox(got.kicker, at(224.5, 130, 560, 13), 'kicker');
    expectBox(got.title, at(357.1, 153, 294.9, 49.6), 'title');
    expectBox(got.text, at(319.9, 212.6, 369.2, 41.6), 'text');
    expectBox(got.fields, at(224.5, 270.2, 560, 260), 'fields');
    [270.2, 360.8, 451.5].forEach((y, i) =>
      expectBox(got.field[i], at(224.5, y, 560, 78.7), `field ${i}`),
    );
    expectBox(got.label, at(224.5, 270.2, 560, 14.7), 'label');
    expectBox(got.value, at(224.5, 288.8, 560, 20.3), 'value');
    expectBox(got.range, at(224.5, 317.2, 560, 18), 'range');
    expectBox(got.ends, at(224.5, 337.2, 560, 11.7), 'ends');
    expectBox(got.result, at(224.5, 546.2, 560, 92.5), 'result');
    expectBox(got.total, at(224.5, 561.2, 560, 36.9), 'total');
    expectBox(got.totalNum, at(403.3, 561.2, 161.6, 36.9), 'total-num');
    // Our font files' line boxes are a fraction of a pixel shorter (label 15 vs 14.7, the total
    // 1 px less from top to the unit's baseline), so the unit sits 2.3 px higher: ±2.5 px.
    expectBox(got.totalUnit, at(571, 578.2, 34.7, 17), 'total-unit', 2.5);
    expectBox(got.resultLabel, at(224.5, 605, 560, 14.7), 'result-label');
    expectBox(got.resultSub, at(224.5, 625.7, 560, 13), 'result-sub');
    expectBox(got.note, at(224.5, 650.7, 560, 43.2), 'note');
    expectBox(got.cta, at(224.5, 703.9, 560, 23.7), 'cta');
    expectBox(got.ctaLink, at(394.9, 708.2, 219.2, 19.3), 'cta-link');

    expect(got.styles).toEqual({
      calc: ['128px', '38.4px'],
      kicker: ['10px', '2.8px', 'rgb(255, 106, 31)'],
      title: ['22.528px', '700', 'rgb(16, 22, 28)'],
      label: ['12px', 'rgb(70, 82, 92)'],
      value: ['18.432px'],
      ends: ['9px', 'rgba(16, 22, 28, 0.42)'],
      total: ['36.864px'],
      sub: ['rgb(255, 106, 31)', '400'],
      note: [expect.stringContaining('IBM Plex Mono'), '8px', '14.4px'],
      cta: ['11px', 'rgb(255, 106, 31)'],
    });
    expect(got.thumb).toEqual(['15px', '15px', '-6.5px', '50%']);
    expect(got.track).toEqual(['2px', true]);
  });

  test('matches the original at 375×812 (spec §8.3, §8.4)', async ({ browser }) => {
    test.setTimeout(60_000);
    const got = await measure(browser, PHONE_VIEW);
    expectBox(got.calc, [0, 0, 375, 812], 'calc');
    expectBox(got.inner, [22.5, 139.4, 330, 577.2], 'inner');
    expectBox(got.kicker, [22.5, 139.4, 330, 17], 'kicker');
    expectBox(got.title, [63.1, 164.4, 248.7, 41.8], 'title');
    expectBox(got.text, [22.5, 214.2, 330, 39], 'text');
    expectBox(got.fields, [22.5, 265.2, 330, 200], 'fields');
    [265.2, 334.8, 404.5].forEach((y, i) =>
      expectBox(got.field[i], [22.5, y, 330, 60.7], `field ${i}`),
    );
    expectBox(got.label, [22.5, 265.2, 330, 17], 'label');
    expectBox(got.value, [159.4, 284.2, 56.3, 18.7], 'value');
    expectBox(got.endSpans[0], [22.5, 285.8, 33.3, 17], 'end min');
    expectBox(got.endSpans[1], [285.9, 285.8, 66.6, 17], 'end max');
    expectBox(got.range, [22.5, 294.8, 330, 44], 'range');
    expectBox(got.result, [22.5, 476.2, 330, 83], 'result');
    expectBox(got.totalNum, [102.6, 486.2, 131.6, 30], 'total-num');
    expectBox(got.totalUnit, [240.2, 498.5, 32.2, 15.7], 'total-unit');
    expectBox(got.resultLabel, [22.5, 521.2, 330, 17], 'result-label');
    expectBox(got.resultSub, [22.5, 542.2, 330, 17], 'result-sub');
    expectBox(got.note, [22.5, 568.2, 330, 113.1], 'note');
    expectBox(got.ctaLink, [59.3, 681.3, 256.3, 35.3], 'cta-link');

    expect(got.styles).toEqual({
      calc: ['62px', '18px'],
      kicker: ['13px', '2.6px', 'rgb(255, 106, 31)'],
      title: ['19px', '700', 'rgb(16, 22, 28)'],
      label: ['14px', 'rgb(70, 82, 92)'],
      value: ['17px'],
      ends: ['13px', 'rgba(16, 22, 28, 0.55)'],
      total: ['30px'],
      sub: ['rgb(255, 106, 31)', '400'],
      note: [expect.stringContaining('Inter'), '13px', '18.85px'],
      cta: ['14px', 'rgb(255, 106, 31)'],
    });
  });
});

test.describe('page currency', () => {
  test.skip(({ isMobile }) => isMobile, 'runs in its own contexts');

  const prices = (page: Page) => page.locator('.price[data-usd]').allTextContents();

  test('prices follow the time zone; the calculator stays in rand (spec §6)', async ({
    browser,
  }) => {
    const cases: Array<[BrowserContextOptions, string | null, string, string]> = [
      [{ timezoneId: 'Africa/Johannesburg' }, null, 'px-zar', 'R'],
      [{ timezoneId: 'Europe/London' }, null, 'px-usd', '$'],
      [{ timezoneId: 'Europe/London' }, 'zar', 'px-zar', 'R'],
      [{ timezoneId: 'Africa/Johannesburg' }, 'usd', 'px-usd', '$'],
    ];
    for (const [options, stored, cls, symbol] of cases) {
      const context = await browser.newContext({ ...DESKTOP_VIEW, ...options });
      if (stored) {
        await context.addInitScript((c) => localStorage.setItem('px-currency', c), stored);
      }
      const page = await context.newPage();
      await page.goto(SCENELESS);
      const label = `${options.timezoneId} / ${stored}`;
      const classes = await page.evaluate(() => [...document.documentElement.classList]);
      expect(classes, label).toEqual(expect.arrayContaining(['px-cur', cls, 'px-cur-on']));
      const texts = await prices(page);
      expect(texts.length, label).toBe(5);
      expect(texts, label).toEqual(
        symbol === 'R'
          ? ['R499', 'R499', 'R499', 'R999', 'R499']
          : ['$49.90', '$49.90', '$49.90', '$99.90', '$49.90'],
      );
      const first = ROWS[0];
      if (!first) throw new Error('no rows');
      await expectRow(page, first, label);
      await context.close();
    }
  });
});

test.describe('calculator without the 3D stage', () => {
  test('sits in the flow as a light card and still calculates (deliberate fix)', async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/experience?debug');
    await expect(page.locator('body')).toHaveClass(/no-3d/);
    const calc = page.locator('.calc');
    await expect(calc).toHaveCSS('position', 'relative');
    await expect(calc).toHaveCSS('opacity', '1');
    await expect(calc).toHaveCSS('pointer-events', 'auto');
    await expect(page.locator('.calc__inner')).toHaveCSS('background-color', 'rgb(234, 242, 245)');
    // The fade controller never ran: no inline opacity, blur or inert.
    await expect(calc).not.toHaveAttribute('style');
    await expect(calc).not.toHaveAttribute('inert');

    // The outputs follow the sliders (the original's fallback leaves them frozen).
    await calc.scrollIntoViewIfNeeded();
    expect(
      await page.locator('#calc-worth').evaluate((el) => el.style.getPropertyValue('--fill')),
    ).toBe('11.39%');
    await page.locator('#calc-worth').fill('4750');
    await page.locator('#calc-leads').fill('47');
    await page.locator('#calc-close').focus();
    await page.keyboard.press('End');
    await page.keyboard.press('PageDown');
    await expect(page.locator('#calc-close')).toHaveJSProperty('value', '45');
    await page.keyboard.press('Home');
    for (let i = 0; i < 22; i++) await page.keyboard.press('ArrowRight');
    const r = ROWS[10];
    if (!r) throw new Error('row 11');
    await expectRow(page, r, 'row 11 by keyboard');
    for (const sel of ['.calc__title', '#calc-annual', '.calc__cta-link']) {
      await expect(page.locator(sel)).toBeVisible();
    }
    // Reduced motion: thumb and CTA transitions are instant.
    await expect(page.locator('.calc__cta-link')).toHaveCSS('transition-duration', '0s');
    // In the flow after the mission copy, before the runways.
    const box = await calc.boundingBox();
    const mv = await page.locator('.mv--mission').boundingBox();
    expect((box?.y ?? 0) >= (mv?.y ?? 0) + (mv?.height ?? 0) - 1).toBe(true);
    expect(errors).toEqual([]);
    await context.close();
  });
});
