import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
  rewrites: { source: string; destination: string }[];
}

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as VercelConfig;

test('vercel.json sends X-Robots-Tag noindex on every path', () => {
  const rule = vercel.headers.find((h) => h.source === '/(.*)');
  expect(rule?.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow' });
});

test('vercel.json serves the page at /experience', () => {
  expect(vercel.rewrites).toContainEqual({ source: '/experience', destination: '/index.html' });
});

for (const path of ['/', '/experience']) {
  test(`${path} responds with the noindex header`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.headers()['x-robots-tag']).toBe('noindex, nofollow');
  });
}
