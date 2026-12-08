/**
 * Compares two capture runs (see capture.ts) and writes a PASS/FAIL report for the reviewer agents.
 *
 *   npm run compare:reference -- --ref reference-out/original --build reference-out/build --out reference-out/report
 *
 * Gates (docs/PLAN.md §4.2):
 *   - runways: same names and order, height within 1 px per vh, top/document height close
 *   - screenshots: mean SSIM ≥ 0.97 (override with --ssim), every reference shot has a build shot
 *   - probes: per layer opacity within 0.05 and transform within tolerance, allowing ±2 % scroll
 *     progress; same settled scroll position (snap) within 2 % of the runway; same active rail item
 * Anything missing on the build side is a failure, never a silent skip.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { ssim } from 'ssim.js';
import {
  parseArgs,
  positiveNumber,
  type CaptureMeta,
  type LayerSample,
  type ProbeFile,
  type ProbeSample,
} from './shared.ts';

const args = parseArgs(process.argv.slice(2));
const refDir = args.ref ?? 'reference-out/original';
const buildDir = args.build ?? 'reference-out/build';
const outDir = args.out ?? 'reference-out/report';

const SSIM_MIN = positiveNumber(args.ssim, 0.97, 'ssim');
const OPACITY_MAX_DELTA = 0.05;
const PROGRESS_SLACK = 2; // percent of runway
const SNAP_MAX_RATIO = 0.02;
const TRANSLATE_MAX_RATIO = 0.02; // of viewport height
const SCALE_MAX_DELTA = 0.02;
const ROTATE_MAX_DEG = 1;

type Kind =
  | 'missing'
  | 'extra'
  | 'runway'
  | 'screenshot'
  | 'opacity'
  | 'transform'
  | 'snap'
  | 'rail'
  | 'unsettled';
interface Finding {
  kind: Kind;
  viewport: string;
  subject: string;
  detail: string;
}

const findings: Finding[] = [];
const scores: {
  viewport: string;
  file: string;
  ssim: number;
  minLocalSsim: number;
  diffRatio: number;
}[] = [];
let comparedSamples = 0;
const add = (kind: Kind, viewport: string, subject: string, detail: string) =>
  findings.push({ kind, viewport, subject, detail });

async function readJson<T>(path: string): Promise<T | null> {
  return existsSync(path) ? (JSON.parse(await readFile(path, 'utf8')) as T) : null;
}

async function pngsIn(dir: string): Promise<string[]> {
  return existsSync(dir) ? (await readdir(dir)).filter((f) => f.endsWith('.png')).sort() : [];
}

interface Decomposed {
  tx: number;
  ty: number;
  scale: number;
  rotate: number;
}

function decompose(transform: string): Decomposed {
  const nums = transform.match(/-?[\d.]+(?:e-?\d+)?/g)?.map(Number) ?? [];
  let a = 1;
  let b = 0;
  let tx = 0;
  let ty = 0;
  if (transform.startsWith('matrix3d') && nums.length >= 16) {
    [a, b] = [nums[1] ?? 1, nums[2] ?? 0]; // first number is the "3" of matrix3d
    [tx, ty] = [nums[13] ?? 0, nums[14] ?? 0];
  } else if (transform.startsWith('matrix') && nums.length >= 6) {
    [a, b, tx, ty] = [nums[0] ?? 1, nums[1] ?? 0, nums[4] ?? 0, nums[5] ?? 0];
  }
  return { tx, ty, scale: Math.hypot(a, b), rotate: (Math.atan2(b, a) * 180) / Math.PI };
}

const effectiveOpacity = (l: LayerSample | null) =>
  !l || l.display === 'none' || l.visibility === 'hidden' ? 0 : l.opacity;

/** Linear interpolation of a numeric property along a runway's samples at `percent`. */
function curveAt(
  samples: ProbeSample[],
  percent: number,
  value: (s: ProbeSample) => number,
): number | null {
  const first = samples[0];
  const lastSample = samples.at(-1);
  if (!first || !lastSample) return null;
  const p = Math.min(100, Math.max(0, percent));
  let lo = first;
  let hi = lastSample;
  for (const s of samples) {
    if (s.percent <= p) lo = s;
    if (s.percent >= p) {
      hi = s;
      break;
    }
  }
  if (hi.percent === lo.percent) return value(lo);
  const t = (p - lo.percent) / (hi.percent - lo.percent);
  return value(lo) + (value(hi) - value(lo)) * t;
}

/** True if the build curve matches `target` somewhere within ±PROGRESS_SLACK of `percent`. */
function matchesWithSlack(
  samples: ProbeSample[],
  percent: number,
  target: number,
  tolerance: number,
  value: (s: ProbeSample) => number,
): { ok: boolean; at: number | null } {
  let best: number | null = null;
  for (let d = -PROGRESS_SLACK; d <= PROGRESS_SLACK; d += 0.5) {
    const v = curveAt(samples, percent + d, value);
    if (v === null) continue;
    if (best === null || Math.abs(v - target) < Math.abs(best - target)) best = v;
  }
  return { ok: best !== null && Math.abs(best - target) <= tolerance, at: best };
}

const viewports = existsSync(refDir)
  ? (await readdir(refDir)).filter((f) => f.startsWith('meta-')).map((f) => f.slice(5, -5))
  : [];
if (viewports.length === 0) add('missing', '-', refDir, 'reference capture has no meta-*.json');

for (const vp of viewports) {
  const refMeta = await readJson<CaptureMeta>(join(refDir, `meta-${vp}.json`));
  if (!refMeta) continue;
  const buildMeta = await readJson<CaptureMeta>(join(buildDir, `meta-${vp}.json`));
  if (!buildMeta) {
    add('missing', vp, `meta-${vp}.json`, 'no build capture for this viewport');
    continue;
  }

  // ---- Runways -------------------------------------------------------------------------------
  const refNames = refMeta.runways.map((r) => r.name).join(',');
  const buildNames = buildMeta.runways.map((r) => r.name).join(',');
  if (refNames !== buildNames)
    add('runway', vp, 'order', `build [${buildNames}] vs ref [${refNames}]`);
  for (const rw of refMeta.runways) {
    const other = buildMeta.runways.find((r) => r.name === rw.name);
    if (!other) {
      add('missing', vp, `runway ${rw.name}`, 'runway missing');
      continue;
    }
    const heightTol = Math.max(1, Math.ceil(rw.vh));
    if (Math.abs(other.height - rw.height) > heightTol) {
      add('runway', vp, rw.name, `height ${other.height}px vs ${rw.height}px (±${heightTol})`);
    }
    const before = refMeta.runways.filter((r) => r.top < rw.top).reduce((n, r) => n + r.vh, 0);
    const topTol = Math.max(2, Math.ceil(before + rw.vh));
    if (Math.abs(other.top - rw.top) > topTol) {
      add('runway', vp, rw.name, `top ${other.top}px vs ${rw.top}px (±${topTol})`);
    }
  }
  for (const rw of buildMeta.runways) {
    if (!refMeta.runways.some((r) => r.name === rw.name))
      add('extra', vp, `runway ${rw.name}`, 'not in reference');
  }
  const docTol = Math.max(4, Math.round(refMeta.documentHeight * 0.002));
  if (Math.abs(buildMeta.documentHeight - refMeta.documentHeight) > docTol) {
    add(
      'runway',
      vp,
      'document',
      `height ${buildMeta.documentHeight}px vs ${refMeta.documentHeight}px (±${docTol})`,
    );
  }

  // ---- Screenshots ---------------------------------------------------------------------------
  const refShots = await pngsIn(join(refDir, vp));
  const buildShots = await pngsIn(join(buildDir, vp));
  if (refMeta.screenshots && refShots.length === 0)
    add('missing', vp, 'screenshots', 'reference has none');
  if (refMeta.screenshots && !buildMeta.screenshots)
    add('missing', vp, 'screenshots', 'build captured with --no-shots');
  for (const file of buildShots)
    if (!refShots.includes(file)) add('extra', vp, file, 'no reference screenshot');
  await mkdir(join(outDir, vp), { recursive: true });
  for (const file of refShots) {
    if (!buildShots.includes(file)) {
      add('missing', vp, file, 'no build screenshot');
      continue;
    }
    const a = PNG.sync.read(await readFile(join(refDir, vp, file)));
    const b = PNG.sync.read(await readFile(join(buildDir, vp, file)));
    if (a.width !== b.width || a.height !== b.height) {
      add('screenshot', vp, file, `size ${b.width}x${b.height} vs ${a.width}x${a.height}`);
      continue;
    }
    const { mssim, ssim_map } = ssim(
      { data: new Uint8ClampedArray(a.data), width: a.width, height: a.height },
      { data: new Uint8ClampedArray(b.data), width: b.width, height: b.height },
    );
    let minLocal = 1;
    for (const v of ssim_map?.data ?? []) if (v < minLocal) minLocal = v;
    const diff = new PNG({ width: a.width, height: a.height });
    const changed = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
    await writeFile(join(outDir, vp, file.replace('.png', '.diff.png')), PNG.sync.write(diff));
    const diffRatio = changed / (a.width * a.height);
    scores.push({
      viewport: vp,
      file,
      ssim: Number(mssim.toFixed(4)),
      minLocalSsim: Number(minLocal.toFixed(4)),
      diffRatio: Number(diffRatio.toFixed(4)),
    });
    if (mssim < SSIM_MIN)
      add(
        'screenshot',
        vp,
        file,
        `SSIM ${mssim.toFixed(3)} < ${SSIM_MIN}, ${(diffRatio * 100).toFixed(1)}% px differ`,
      );
  }

  // ---- Motion probes -------------------------------------------------------------------------
  const ref = await readJson<ProbeFile>(join(refDir, `probe-${vp}.json`));
  const build = await readJson<ProbeFile>(join(buildDir, `probe-${vp}.json`));
  if (!ref) {
    add('missing', vp, `probe-${vp}.json`, 'reference has no probe');
    continue;
  }
  if (!build) {
    add('missing', vp, `probe-${vp}.json`, 'build has no probe');
    continue;
  }
  if (ref.samples.length === 0) add('missing', vp, 'probe', 'reference probe has no samples');

  for (const s of [...ref.samples, ...build.samples]) {
    if (!s.settled)
      add('unsettled', vp, `${s.runway}@${s.percent}%`, 'page never settled; sample unreliable');
  }

  const vpHeight = refMeta.innerHeight;
  for (const s of ref.samples) {
    const subject = `${s.runway}@${s.percent}%`;
    const t = build.samples.find((x) => x.runway === s.runway && x.percent === s.percent);
    if (!t) {
      add('missing', vp, subject, 'no build sample');
      continue;
    }
    comparedSamples++;
    const rwRef = refMeta.runways.find((r) => r.name === s.runway);
    const rwBuild = buildMeta.runways.find((r) => r.name === s.runway);
    if (rwRef && rwBuild) {
      const refRel = (s.actualY - rwRef.top) / rwRef.height;
      const buildRel = (t.actualY - rwBuild.top) / rwBuild.height;
      if (Math.abs(refRel - buildRel) > SNAP_MAX_RATIO) {
        add(
          'snap',
          vp,
          subject,
          `settled at ${(buildRel * 100).toFixed(1)}% vs ${(refRel * 100).toFixed(1)}%`,
        );
      }
    }
    if (s.activeRail !== t.activeRail)
      add('rail', vp, subject, `rail "${t.activeRail}" vs "${s.activeRail}"`);

    const curve = build.samples
      .filter((x) => x.runway === s.runway)
      .sort((x, y) => x.percent - y.percent);
    for (const [sel, layer] of Object.entries(s.layers)) {
      if (!layer) continue;
      if (!t.layers[sel]) {
        add('missing', vp, `${subject} ${sel}`, 'layer missing');
        continue;
      }
      const target = effectiveOpacity(layer);
      const op = matchesWithSlack(curve, s.percent, target, OPACITY_MAX_DELTA, (x) =>
        effectiveOpacity(x.layers[sel] ?? null),
      );
      if (!op.ok)
        add(
          'opacity',
          vp,
          `${subject} ${sel}`,
          `opacity ${op.at?.toFixed(2)} vs ${target.toFixed(2)}`,
        );
      if (target === 0) continue; // transforms of invisible layers don't matter

      const want = decompose(layer.transform);
      const get = (x: ProbeSample) => decompose(x.layers[sel]?.transform ?? 'none');
      const checks: [keyof Decomposed, number][] = [
        ['tx', TRANSLATE_MAX_RATIO * vpHeight],
        ['ty', TRANSLATE_MAX_RATIO * vpHeight],
        ['scale', SCALE_MAX_DELTA],
        ['rotate', ROTATE_MAX_DEG],
      ];
      for (const [key, tol] of checks) {
        const m = matchesWithSlack(curve, s.percent, want[key], tol, (x) => get(x)[key]);
        if (!m.ok)
          add(
            'transform',
            vp,
            `${subject} ${sel}`,
            `${key} ${m.at?.toFixed(2)} vs ${want[key].toFixed(2)}`,
          );
      }
    }
  }
}

if (scores.length === 0 && comparedSamples === 0) add('missing', '-', '-', 'nothing was compared');

const pass = findings.length === 0;
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'report.json'), JSON.stringify({ pass, findings, scores }, null, 2));
const lines = [
  `# Fidelity report: ${pass ? 'PASS' : 'FAIL'}`,
  '',
  `Reference: \`${refDir}\` · Build: \`${buildDir}\``,
  '',
  `Screenshots compared: ${scores.length} · probe samples compared: ${comparedSamples} · findings: ${findings.length}`,
  '',
  '| Kind | Viewport | Subject | Detail |',
  '|---|---|---|---|',
  ...findings.map((f) => `| ${f.kind} | ${f.viewport} | ${f.subject} | ${f.detail} |`),
  '',
  '## Screenshot scores',
  '',
  '| Viewport | File | SSIM | Min local SSIM | Pixels differing |',
  '|---|---|---|---|---|',
  ...scores.map(
    (s) =>
      `| ${s.viewport} | ${s.file} | ${s.ssim} | ${s.minLocalSsim} | ${(s.diffRatio * 100).toFixed(1)}% |`,
  ),
];
await writeFile(join(outDir, 'report.md'), lines.join('\n') + '\n');
console.log(lines.slice(0, 5).join('\n'));
process.exitCode = pass ? 0 : 1;
