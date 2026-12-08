/**
 * Captures screenshots and motion probes of a page so the original and the rebuild can be
 * compared. Works on any URL that uses `section.runway--*` scroll spacers.
 *
 *   npm run capture:reference -- --url https://www.positionxero.com/experience --out reference-out/original
 *   npm run capture:reference -- --url http://localhost:4173/experience --out reference-out/build
 *
 * Options: --viewports desktop-1440,phone-390   --no-probe   --no-shots   --settle 1500
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import {
  PROBE_STEP,
  SCREENSHOT_CHECKPOINTS,
  VIEWPORTS,
  listRunways,
  parseArgs,
  sampleLayers,
  scrollAndSettle,
  waitForLoader,
  type ProbeFile,
  type ProbeSample,
  type ViewportName,
} from './shared.ts';

const args = parseArgs(process.argv.slice(2));
const url = args.url ?? 'https://www.positionxero.com/experience';
const outDir = args.out ?? 'reference-out/original';
const settleMs = Number(args.settle ?? 1500);
const viewportNames = (args.viewports?.split(',') ?? Object.keys(VIEWPORTS)) as ViewportName[];

const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);

try {
  for (const vpName of viewportNames) {
    const vp = VIEWPORTS[vpName];
    if (!vp) throw new Error(`Unknown viewport ${vpName}`);
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.isMobile,
      deviceScaleFactor: 1,
      reducedMotion: 'no-preference',
    });
    const page = await context.newPage();
    console.log(`[${vpName}] loading ${url}`);
    await page.goto(url, { waitUntil: 'networkidle' });
    await waitForLoader(page);

    const dir = join(outDir, vpName);
    await mkdir(dir, { recursive: true });
    const runways = await listRunways(page);
    const documentHeight = await page.evaluate(() => document.documentElement.scrollHeight);

    if (args['no-shots'] !== 'true') {
      for (const rw of runways) {
        for (const p of SCREENSHOT_CHECKPOINTS) {
          await scrollAndSettle(page, Math.round(rw.top + p * rw.height), settleMs);
          const file = join(dir, `${rw.name}-${String(Math.round(p * 100)).padStart(3, '0')}.png`);
          await page.screenshot({ path: file });
        }
      }
      // The ledger, outro and footer sit after the last runway.
      const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      const last = runways.at(-1);
      const from = last ? last.top + last.height : 0;
      for (let i = 0, y = from; y <= end; i++, y += vp.height) {
        await scrollAndSettle(page, y, settleMs);
        await page.screenshot({ path: join(dir, `tail-${String(i).padStart(3, '0')}.png`) });
      }
    }

    if (args['no-probe'] !== 'true') {
      const samples: ProbeSample[] = [];
      for (const rw of runways) {
        for (let p = 0; p <= 1.0001; p += PROBE_STEP) {
          const requestedY = Math.round(rw.top + p * rw.height);
          const actualY = await scrollAndSettle(page, requestedY, 400);
          samples.push({
            runway: rw.name,
            progress: Number(p.toFixed(2)),
            requestedY,
            actualY,
            ...(await sampleLayers(page)),
          });
        }
      }
      const probe: ProbeFile = { url, viewport: vpName, documentHeight, runways, samples };
      await writeFile(join(outDir, `probe-${vpName}.json`), JSON.stringify(probe, null, 2));
    }

    await writeFile(
      join(outDir, `meta-${vpName}.json`),
      JSON.stringify(
        { url, viewport: vp, documentHeight, runways, capturedAt: new Date() },
        null,
        2,
      ),
    );
    await context.close();
    console.log(`[${vpName}] done → ${dir}`);
  }
} finally {
  await browser.close();
}
