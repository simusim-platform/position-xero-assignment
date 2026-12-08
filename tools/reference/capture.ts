/**
 * Captures screenshots and motion probes of a page so the original and the rebuild can be
 * compared. Works on any URL that uses `section.runway--*` scroll spacers.
 *
 *   npm run capture:reference -- --url https://www.positionxero.com/experience --out reference-out/original
 *   npm run capture:reference -- --url "http://localhost:4173/experience?capture" --out reference-out/build
 *
 * Options:
 *   --viewports desktop-1440,phone-390   subset of viewports (default: all)
 *   --settle 1200                        quiet time in ms before a sample counts as settled (≥ 800)
 *   --keep                               keep files already in --out (default: --out is cleared)
 *   --no-probe | --no-shots              skip one half (compare.ts reports what is missing)
 *   --hide-canvas                        hide <canvas> elements in screenshots (DOM-only SSIM)
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import {
  MIN_SETTLE_MS,
  PROBE_POINTS,
  SCREENSHOT_CHECKPOINTS,
  VIEWPORTS,
  contextOptionsFor,
  listRunways,
  parseArgs,
  positiveNumber,
  mergeLooping,
  sampleLayers,
  scrollAndSettle,
  waitForReady,
  type CaptureMeta,
  type ProbeFile,
  type ProbeSample,
  type ViewportName,
} from './shared.ts';

const args = parseArgs(process.argv.slice(2));
const url = args.url ?? 'https://www.positionxero.com/experience';
const outDir = args.out ?? 'reference-out/original';
const settleMs = positiveNumber(args.settle, 1200, 'settle', MIN_SETTLE_MS);
const hideCanvas = args['hide-canvas'] === 'true';
const viewportNames = (args.viewports?.split(',') ?? Object.keys(VIEWPORTS)) as ViewportName[];
for (const name of viewportNames) {
  if (!(name in VIEWPORTS)) throw new Error(`Unknown viewport ${name}`);
}
const shots = args['no-shots'] !== 'true';
const probe = args['no-probe'] !== 'true';

// Never let files from an earlier run be compared as if they were fresh.
if (args.keep !== 'true') await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);

try {
  for (const vpName of viewportNames) {
    const dir = join(outDir, vpName);
    await rm(dir, { recursive: true, force: true });
    await rm(join(outDir, `probe-${vpName}.json`), { force: true });
    await rm(join(outDir, `meta-${vpName}.json`), { force: true });
    await mkdir(dir, { recursive: true });

    const context = await browser.newContext(contextOptionsFor(vpName));
    const page = await context.newPage();
    console.log(`[${vpName}] loading ${url}`);
    await page.goto(url, { waitUntil: 'load' });
    await waitForReady(page);
    if (hideCanvas) {
      await page.addStyleTag({ content: 'canvas { visibility: hidden !important; }' });
    }

    const runways = await listRunways(page);
    const { innerHeight, documentHeight } = await page.evaluate(() => ({
      innerHeight: window.innerHeight,
      documentHeight: document.documentElement.scrollHeight,
    }));
    const meta: CaptureMeta = {
      url,
      viewport: vpName,
      innerHeight,
      documentHeight,
      runways,
      screenshots: shots,
      settleMs,
      hideCanvas,
      unsettledShots: [],
      capturedAt: new Date().toISOString(),
    };

    if (shots) {
      for (const rw of runways) {
        for (const p of SCREENSHOT_CHECKPOINTS) {
          const r = await scrollAndSettle(page, Math.round(rw.top + p * rw.height), settleMs);
          const file = `${rw.name}-${String(Math.round(p * 100)).padStart(3, '0')}.png`;
          await page.screenshot({ path: join(dir, file) });
          if (!r.settled) meta.unsettledShots.push(file);
        }
      }
      // Ledger, outro and footer sit after the last runway. Shots are anchored to the page
      // bottom (tail-bottom-000 is the very end, -001 one screen above, …) so a few pixels of
      // document-height difference don't rename every shot.
      const end = await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      );
      const last = runways.at(-1);
      const from = last ? last.top + last.height : 0;
      for (let i = 0, y = end; i === 0 || y > from - innerHeight / 2; i++, y -= innerHeight) {
        const r = await scrollAndSettle(page, Math.max(0, y), settleMs);
        const file = `tail-bottom-${String(i).padStart(3, '0')}.png`;
        await page.screenshot({ path: join(dir, file) });
        if (!r.settled) meta.unsettledShots.push(file);
      }
    }

    if (probe) {
      const samples: ProbeSample[] = [];
      for (const rw of runways) {
        for (const percent of PROBE_POINTS) {
          const requestedY = Math.round(rw.top + (percent / 100) * rw.height);
          const { actualY, settled, looping } = await scrollAndSettle(page, requestedY, settleMs);
          const { activeRail, layers } = await sampleLayers(page);
          samples.push({
            runway: rw.name,
            percent,
            requestedY,
            actualY,
            settled,
            activeRail,
            layers: mergeLooping(layers, looping),
          });
        }
      }
      const file: ProbeFile = { url, viewport: vpName, samples };
      await writeFile(join(outDir, `probe-${vpName}.json`), JSON.stringify(file, null, 2));
    }

    await writeFile(join(outDir, `meta-${vpName}.json`), JSON.stringify(meta, null, 2));
    await context.close();
    console.log(`[${vpName}] done → ${dir}`);
  }
} finally {
  await browser.close();
}
