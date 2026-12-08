/**
 * Compares two geometry snapshots (see geometry-snippet.js) and lists differences.
 *
 *   npx tsx tools/reference/geometry-compare.ts ref.json build.json [--px 2]
 *
 * Exits 1 when any element is missing, moved or resized by more than --px, or differs in font,
 * colour, background, border or text.
 */
import { readFile } from 'node:fs/promises';
import { parseArgs } from './shared.ts';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  font: string;
  color: string;
  bg: string;
  border: string;
  text: string;
}

const [refPath, buildPath] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!refPath || !buildPath) throw new Error('usage: geometry-compare ref.json build.json');
const args = parseArgs(process.argv.slice(2));
const tol = Number(args.px ?? 2);

const ref = JSON.parse(await readFile(refPath, 'utf8')) as Record<string, Box>;
const build = JSON.parse(await readFile(buildPath, 'utf8')) as Record<string, Box>;
const issues: string[] = [];
for (const [path, a] of Object.entries(ref)) {
  const b = build[path];
  if (!b) {
    issues.push(`MISSING ${path}`);
    continue;
  }
  const geo = (['x', 'y', 'w', 'h'] as const).filter((k) => Math.abs(a[k] - b[k]) > tol);
  if (geo.length) {
    issues.push(`GEOMETRY ${path} ${geo.map((k) => `${k} ${b[k]} vs ${a[k]}`).join(', ')}`);
  }
  for (const k of ['font', 'color', 'bg', 'border', 'text'] as const) {
    if (a[k] !== b[k]) issues.push(`${k.toUpperCase()} ${path}: "${b[k]}" vs "${a[k]}"`);
  }
}
for (const path of Object.keys(build)) if (!ref[path]) issues.push(`EXTRA ${path}`);
console.log(issues.join('\n') || 'PASS');
console.log(`\n${Object.keys(ref).length} reference elements, ${issues.length} issues`);
process.exitCode = issues.length ? 1 : 0;
