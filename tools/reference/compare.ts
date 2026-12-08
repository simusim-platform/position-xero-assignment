/**
 * Compares two capture runs (see capture.ts) and writes a report the reviewer agents use.
 *
 *   npm run compare:reference -- --ref reference-out/original --build reference-out/build --out reference-out/report
 *
 * Thresholds (docs/PLAN.md §4.2): SSIM ≥ 0.97 per screenshot, opacity Δ ≤ 0.05 per probe sample,
 * runway heights within 1 % and snap positions within 2 % of the runway.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { ssim } from 'ssim.js';
import { parseArgs, type ProbeFile } from './shared.ts';

const SSIM_MIN = 0.97;
const OPACITY_MAX_DELTA = 0.05;
const HEIGHT_MAX_RATIO = 0.01;
const SNAP_MAX_RATIO = 0.02;

const args = parseArgs(process.argv.slice(2));
const refDir = args.ref ?? 'reference-out/original';
const buildDir = args.build ?? 'reference-out/build';
const outDir = args.out ?? 'reference-out/report';

interface Finding {
  kind: 'screenshot' | 'runway' | 'opacity' | 'snap' | 'rail' | 'missing';
  viewport: string;
  subject: string;
  detail: string;
}

const findings: Finding[] = [];
const scores: { viewport: string; file: string; ssim: number }[] = [];

async function readPng(path: string): Promise<PNG> {
  return PNG.sync.read(await readFile(path));
}

const viewports = (await readdir(refDir, { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

for (const vp of viewports) {
  const refShots = (await readdir(join(refDir, vp))).filter((f) => f.endsWith('.png'));
  await mkdir(join(outDir, vp), { recursive: true });

  for (const file of refShots) {
    const buildPath = join(buildDir, vp, file);
    if (!existsSync(buildPath)) {
      findings.push({ kind: 'missing', viewport: vp, subject: file, detail: 'no build capture' });
      continue;
    }
    const a = await readPng(join(refDir, vp, file));
    const b = await readPng(buildPath);
    if (a.width !== b.width || a.height !== b.height) {
      findings.push({
        kind: 'screenshot',
        viewport: vp,
        subject: file,
        detail: `size ${a.width}x${a.height} vs ${b.width}x${b.height}`,
      });
      continue;
    }
    const { mssim } = ssim(
      { data: new Uint8ClampedArray(a.data), width: a.width, height: a.height },
      { data: new Uint8ClampedArray(b.data), width: b.width, height: b.height },
    );
    scores.push({ viewport: vp, file, ssim: Number(mssim.toFixed(4)) });
    const diff = new PNG({ width: a.width, height: a.height });
    pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
    await writeFile(join(outDir, vp, file.replace('.png', '.diff.png')), PNG.sync.write(diff));
    if (mssim < SSIM_MIN) {
      findings.push({
        kind: 'screenshot',
        viewport: vp,
        subject: file,
        detail: `SSIM ${mssim.toFixed(3)} < ${SSIM_MIN}`,
      });
    }
  }

  const refProbePath = join(refDir, `probe-${vp}.json`);
  const buildProbePath = join(buildDir, `probe-${vp}.json`);
  if (!existsSync(refProbePath) || !existsSync(buildProbePath)) continue;
  const ref = JSON.parse(await readFile(refProbePath, 'utf8')) as ProbeFile;
  const build = JSON.parse(await readFile(buildProbePath, 'utf8')) as ProbeFile;

  for (const rw of ref.runways) {
    const other = build.runways.find((r) => r.name === rw.name);
    if (!other) {
      findings.push({ kind: 'runway', viewport: vp, subject: rw.name, detail: 'runway missing' });
    } else if (Math.abs(other.height - rw.height) / rw.height > HEIGHT_MAX_RATIO) {
      findings.push({
        kind: 'runway',
        viewport: vp,
        subject: rw.name,
        detail: `height ${other.height}px vs ${rw.height}px`,
      });
    }
  }

  for (const s of ref.samples) {
    const t = build.samples.find((x) => x.runway === s.runway && x.progress === s.progress);
    if (!t) continue;
    const subject = `${s.runway}@${Math.round(s.progress * 100)}%`;
    const rwRef = ref.runways.find((r) => r.name === s.runway);
    const rwBuild = build.runways.find((r) => r.name === s.runway);
    if (rwRef && rwBuild) {
      const refRel = (s.actualY - rwRef.top) / rwRef.height;
      const buildRel = (t.actualY - rwBuild.top) / rwBuild.height;
      if (Math.abs(refRel - buildRel) > SNAP_MAX_RATIO) {
        findings.push({
          kind: 'snap',
          viewport: vp,
          subject,
          detail: `settled at ${(buildRel * 100).toFixed(1)}% vs ${(refRel * 100).toFixed(1)}%`,
        });
      }
    }
    if (s.activeRail !== t.activeRail) {
      findings.push({
        kind: 'rail',
        viewport: vp,
        subject,
        detail: `rail "${t.activeRail}" vs "${s.activeRail}"`,
      });
    }
    for (const [sel, layer] of Object.entries(s.layers)) {
      const other = t.layers[sel];
      if (!layer) continue;
      if (!other) {
        findings.push({
          kind: 'missing',
          viewport: vp,
          subject: `${subject} ${sel}`,
          detail: 'layer missing',
        });
        continue;
      }
      const visible = (l: typeof layer) =>
        l.display === 'none' || l.visibility === 'hidden' ? 0 : l.opacity;
      const delta = Math.abs(visible(layer) - visible(other));
      if (delta > OPACITY_MAX_DELTA) {
        findings.push({
          kind: 'opacity',
          viewport: vp,
          subject: `${subject} ${sel}`,
          detail: `opacity ${visible(other).toFixed(2)} vs ${visible(layer).toFixed(2)}`,
        });
      }
    }
  }
}

const pass = findings.length === 0;
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'report.json'), JSON.stringify({ pass, findings, scores }, null, 2));
const lines = [
  `# Fidelity report: ${pass ? 'PASS' : 'FAIL'}`,
  '',
  `Reference: \`${refDir}\` · Build: \`${buildDir}\``,
  '',
  `Screenshots compared: ${scores.length}, findings: ${findings.length}`,
  '',
  '| Kind | Viewport | Subject | Detail |',
  '|---|---|---|---|',
  ...findings.map((f) => `| ${f.kind} | ${f.viewport} | ${f.subject} | ${f.detail} |`),
];
await writeFile(join(outDir, 'report.md'), lines.join('\n') + '\n');
console.log(lines.slice(0, 6).join('\n'));
process.exitCode = pass ? 0 : 1;
