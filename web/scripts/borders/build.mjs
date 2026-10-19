// Builds historical border snapshots from historical-basemaps (pinned commit) into <out>/borders/.
// Usage: node scripts/borders/build.mjs --out <dir> [--bbox w,s,e,n] [--years 1500,1783,1900] [--cache <dir>]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSnapshot, landMask, yearFromFile } from './lib.mjs';

const COMMIT = 'da7a4b735ecef70aebdc9c73e409d8a2500d50f3';
const REPO = 'https://github.com/aourednik/historical-basemaps';
const RAW = `https://raw.githubusercontent.com/aourednik/historical-basemaps/${COMMIT}`;
const NE_COMMIT = '693f11422f4e08d2da4566b854dda53eb7c39fb3';
const NE_RAW = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NE_COMMIT}/geojson`;
const ATTRIBUTION = 'Historical borders: historical-basemaps by A. Ourednik and contributors, GPL-3.0';

const here = dirname(fileURLToPath(import.meta.url));
const pinned = JSON.parse(readFileSync(join(here, 'files.json'), 'utf8'));

// Own parser: values like `--bbox -12,34,42,62` start with a dash, which node:util parseArgs refuses.
const args = { cache: resolve(here, '../../../../histmap-borders-cache') };
for (let i = 2; i < process.argv.length; i += 2) {
  const m = /^--(out|bbox|years|cache)$/.exec(process.argv[i]);
  if (!m || process.argv[i + 1] === undefined) {
    args.out = undefined;
    break;
  }
  args[m[1]] = process.argv[i + 1];
}
if (!args.out) {
  console.error('usage: node scripts/borders/build.mjs --out <dir> [--bbox w,s,e,n] [--years 1500,1783,1900] [--cache <dir>]');
  process.exit(1);
}

function urlOf(file) {
  if (file.startsWith('world_')) return `${RAW}/geojson/${file}`;
  if (file.startsWith('ne_')) return `${NE_RAW}/${file}`;
  return `${RAW}/${file}`;
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Path of the cached file; downloads it when it is missing or its checksum is wrong. */
async function cached(file) {
  const path = join(args.cache, file);
  if (existsSync(path) && sha256(readFileSync(path)) === pinned[file]) return path;
  console.log(`download ${file}`);
  const res = await fetch(urlOf(file));
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha256(buf) !== pinned[file]) throw new Error(`${file}: checksum does not match files.json`);
  writeFileSync(`${path}.part`, buf);
  renameSync(`${path}.part`, path);
  return path;
}

const readJson = async (file) => JSON.parse(readFileSync(await cached(file), 'utf8'));

function bboxOf(geometry) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const visit = (c) => {
    if (typeof c[0] === 'number') {
      b[0] = Math.min(b[0], c[0]);
      b[1] = Math.min(b[1], c[1]);
      b[2] = Math.max(b[2], c[0]);
      b[3] = Math.max(b[3], c[1]);
    } else c.forEach(visit);
  };
  visit(geometry.coordinates);
  return b;
}

const box = args.bbox?.split(',').map(Number);
const inBox = (f) => {
  const b = bboxOf(f.geometry);
  return b[0] <= box[2] && b[2] >= box[0] && b[1] <= box[3] && b[3] >= box[1];
};

mkdirSync(args.cache, { recursive: true });
const wanted = args.years?.split(',').map(Number);
const files = Object.keys(pinned)
  .filter((f) => f.startsWith('world_'))
  .filter((f) => !wanted || wanted.includes(yearFromFile(f)));
if (wanted && files.length !== wanted.length) throw new Error('some --years have no snapshot');

// Natural lakes only: a border may follow a lake shore, never a modern reservoir.
const lakes = await readJson('ne_10m_lakes.geojson');
lakes.features = lakes.features.filter((f) => f.properties.featurecla !== 'Reservoir');
const mask = landMask(await readJson('ne_50m_land.geojson'), lakes);
const outDir = join(args.out, 'borders');
mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (f.endsWith('.geojson')) rmSync(join(outDir, f));

const index = [];
for (const file of files) {
  const year = yearFromFile(file);
  const snap = buildSnapshot(await readJson(file), mask);
  if (box) snap.features = snap.features.filter(inBox);
  const name = `${year}.geojson`;
  writeFileSync(join(outDir, name), JSON.stringify(snap));
  index.push({ year, file: name });
  const count = (k) => snap.features.filter((x) => x.properties.k === k).length;
  console.log(`${name}: ${count('area')} areas, ${count('line')} lines, ${count('label')} labels`);
}
index.sort((a, b) => a.year - b.year);
writeFileSync(join(outDir, 'index.json'), `${JSON.stringify(index)}\n`);
writeFileSync(join(outDir, 'LICENSE-borders.txt'), readFileSync(await cached('LICENSE')));
writeFileSync(
  join(outDir, 'SOURCE.txt'),
  [
    ATTRIBUTION,
    `Source: ${REPO} (commit ${COMMIT})`,
    'Changed: coordinates rounded to 4 decimals, rings re-oriented, border lines and label points',
    'derived, country colour indexes added. The derived files are GPL-3.0 (see LICENSE-borders.txt).',
    `Coast mask: Natural Earth 1:50m land and 1:10m lakes (public domain), nvkelso/natural-earth-vector commit ${NE_COMMIT}.`,
    '',
  ].join('\n'),
);
