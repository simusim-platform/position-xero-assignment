import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { detectCurrency, type CurrencyEnv } from '../src/ui/currency';

/**
 * The currency rules live twice: in index.html's inline <head> script (it must run before first
 * paint) and in `detectCurrency` (src/ui/currency.ts). This runs the served head script against
 * stubbed browser globals for every combination below and checks both pick the same currency.
 */

/** The inline script that adds `px-cur px-…` to <html>, as served. */
function headScript(): string {
  const html = readFileSync('index.html', 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? '');
  const script = scripts.find((s) => s.includes("'px-cur'"));
  if (!script) throw new Error('currency head script not found in index.html');
  return script;
}

/** Run the head script with stubbed globals; returns the currency class it added. */
function runHeadScript(script: string, env: CurrencyEnv, failStorage = false): string {
  const classes: string[] = [];
  const globals = {
    localStorage: {
      getItem: (key: string) => {
        if (failStorage) throw new Error('storage blocked');
        return key === 'px-currency' ? env.stored : null;
      },
    },
    navigator: { userAgent: env.userAgent, language: env.language },
    Intl: {
      DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: env.timeZone }) }),
    },
    document: { documentElement: { classList: { add: (...c: string[]) => classes.push(...c) } } },
  };

  const run = new Function(...Object.keys(globals), script) as (...args: unknown[]) => void;
  run(...Object.values(globals));
  const picked = classes.filter((c) => c === 'px-usd' || c === 'px-zar');
  expect(classes).toContain('px-cur');
  expect(picked).toHaveLength(1);
  return (picked[0] ?? '').replace('px-', '');
}

const STORED = [null, 'usd', 'zar', 'eur', ''];
const AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36',
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Mozilla/5.0 (compatible; bingbot/2.0)',
  'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; Google-InspectionTool/1.0)',
  'Mediapartners-Google',
];
const ZONES = [
  'Africa/Johannesburg',
  'Africa/Maseru',
  'Africa/Mbabane',
  'Africa/Windhoek',
  'Africa/Harare',
  'Africa/Johannesburg2',
  'Europe/London',
  'America/New_York',
  'UTC',
  'GMT',
  'UCT',
  'Universal',
  'Zulu',
  'Etc/GMT-2',
  'Etc/UTC',
  '',
];
const LANGUAGES = ['en-ZA', 'af-za', 'zu-ZA', 'en-US', 'en', 'en-ZAX', ''];

test.describe('currency detection: head script and detectCurrency agree', () => {
  test.skip(({ isMobile }) => !!isMobile, 'pure logic; one run is enough');

  test(`matrix of ${STORED.length * AGENTS.length * ZONES.length * LANGUAGES.length} inputs`, () => {
    const script = headScript();
    let zar = 0;
    for (const stored of STORED) {
      for (const userAgent of AGENTS) {
        for (const timeZone of ZONES) {
          for (const language of LANGUAGES) {
            const env: CurrencyEnv = { stored, userAgent, timeZone, language };
            const expected = detectCurrency(env);
            expect(runHeadScript(script, env), JSON.stringify(env)).toBe(expected);
            if (expected === 'zar') zar++;
          }
        }
      }
    }
    // Both outcomes are covered.
    expect(zar).toBeGreaterThan(0);
  });

  test('blocked storage behaves as no saved choice', () => {
    const script = headScript();
    for (const timeZone of ['Africa/Johannesburg', 'Europe/Paris']) {
      const env: CurrencyEnv = { stored: 'usd', userAgent: 'Mozilla/5.0', timeZone, language: '' };
      expect(runHeadScript(script, env, true)).toBe(detectCurrency({ ...env, stored: null }));
    }
  });
});
