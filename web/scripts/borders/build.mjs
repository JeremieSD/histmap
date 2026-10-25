// Builds historical border snapshots from historical-basemaps and Cliopatria (pinned commits) into <out>/borders/,
// with their PMTiles archives in <out>/borders/tiles/ (tiles.mjs).
// Usage: node scripts/borders/build.mjs --out <dir> [--bbox w,s,e,n] [--years 1500,1783,1900] [--cache <dir>]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCliopatria } from './cliopatria.mjs';
import { buildSnapshot, indexEntry, landMask, splitSnapshot, yearFromFile } from './lib.mjs';
import { mergeAt, snapshotYears } from './merge.mjs';
import { tileBorders } from './tiles.mjs';

const COMMIT = 'da7a4b735ecef70aebdc9c73e409d8a2500d50f3';
const REPO = 'https://github.com/aourednik/historical-basemaps';
const RAW = `https://raw.githubusercontent.com/aourednik/historical-basemaps/${COMMIT}`;
const NE_COMMIT = '693f11422f4e08d2da4566b854dda53eb7c39fb3';
const NE_RAW = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NE_COMMIT}/geojson`;
const CLIO_COMMIT = '5f433377139a6eeaeacbdc894b70f8805b72c8b5'; // release v0.2.1
const CLIO_REPO = 'https://github.com/Seshat-Global-History-Databank/cliopatria';
const CLIO_RAW = `https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/${CLIO_COMMIT}`;
const ATTRIBUTION = 'Historical borders: historical-basemaps by A. Ourednik and contributors, GPL-3.0';
const CLIO_ATTRIBUTION = 'Historical borders also from Cliopatria (Seshat Global History Databank), CC BY 4.0';
const MAX_FILE = 3e6; // bytes per lines file and per areas file (warning)
const MAX_TOTAL = 400e6; // bytes for all snapshot files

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
  if (file.startsWith('cliopatria')) return `${CLIO_RAW}/${file}`;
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
const hbFiles = new Map(
  Object.keys(pinned)
    .filter((f) => f.startsWith('world_'))
    .map((f) => [yearFromFile(f), f]),
);
const hbYears = [...hbFiles.keys()].sort((a, b) => a - b);
const records = await loadCliopatria(await cached('cliopatria.geojson.zip'));
const years = args.years ? args.years.split(',').map(Number) : snapshotYears(hbYears, records);
if (years.some((y) => !Number.isInteger(y) || y < hbYears[0])) throw new Error('--years must be whole years from the first snapshot');

// Natural lakes only: a border may follow a lake shore, never a modern reservoir.
const lakes = await readJson('ne_10m_lakes.geojson');
lakes.features = lakes.features.filter((f) => f.properties.featurecla !== 'Reservoir');
const mask = landMask(await readJson('ne_50m_land.geojson'), lakes);

// Build into a new folder; the old set stays in place until the new one is complete.
const outDir = join(args.out, 'borders');
const tmpDir = join(args.out, 'borders.new');
rmSync(tmpDir, { recursive: true, force: true });
mkdirSync(tmpDir, { recursive: true });

// Historical-basemaps snapshots { year, features, next }, loaded when needed; the detail test of
// `mergeAt` also looks at the next snapshot.
const hbSnaps = new Map();
async function hbSnapshot(y) {
  if (y === undefined) return null;
  const nextYear = hbYears.find((h) => h > y) ?? Infinity;
  if (!hbSnaps.has(y)) hbSnaps.set(y, { year: y, features: (await readJson(hbFiles.get(y))).features, next: null, nextYear });
  return hbSnaps.get(y);
}
const dropped = new Set(); // same-name Cliopatria records left out, each once
const index = [];
let total = 0;
const tooBig = [];
for (const year of [...years].sort((a, b) => a - b)) {
  const hbYear = hbYears.filter((y) => y <= year).at(-1);
  for (const y of [...hbSnaps.keys()]) if (y < hbYear) hbSnaps.delete(y);
  const hb = await hbSnapshot(hbYear);
  hb.next = await hbSnapshot(hbYears.find((y) => y > hbYear));
  const snap = buildSnapshot({ type: 'FeatureCollection', features: mergeAt(year, hb, records, { dropped }) }, mask);
  if (box) snap.features = snap.features.filter(inBox);
  const parts = splitSnapshot(snap);
  const entry = indexEntry(year);
  const sizes = {};
  for (const part of ['lines', 'areas']) {
    const text = JSON.stringify(parts[part]);
    writeFileSync(join(tmpDir, entry[part]), text);
    sizes[part] = Buffer.byteLength(text);
    total += sizes[part];
    if (sizes[part] > MAX_FILE) tooBig.push(entry[part]);
  }
  index.push(entry);
  const count = (k) => snap.features.filter((x) => x.properties.k === k).length;
  console.log(
    `${year}: ${count('area')} areas, ${count('line')} lines, ${count('label')} labels, ` +
      `lines ${(sizes.lines / 1e6).toFixed(2)} MB, areas ${(sizes.areas / 1e6).toFixed(2)} MB`,
  );
}
writeFileSync(join(tmpDir, 'index.json'), `${JSON.stringify(index)}\n`);
writeFileSync(join(tmpDir, 'LICENSE-borders.txt'), readFileSync(await cached('LICENSE')));
writeFileSync(
  join(tmpDir, 'SOURCE.txt'),
  [
    ATTRIBUTION,
    `Source: ${REPO} (commit ${COMMIT})`,
    CLIO_ATTRIBUTION,
    `Source: ${CLIO_REPO} (release v0.2.1, commit ${CLIO_COMMIT}), licence https://creativecommons.org/licenses/by/4.0/`,
    'Changed: Cliopatria polities replace historical-basemaps polygons where they are newer or more detailed;',
    'coordinates rounded to 4 decimals and snapped, rings re-oriented, border lines and label points derived,',
    'country colour indexes added. The derived files are GPL-3.0 (see LICENSE-borders.txt).',
    `Coast mask: Natural Earth 1:50m land and 1:10m lakes (public domain), nvkelso/natural-earth-vector commit ${NE_COMMIT}.`,
    '',
  ].join('\n'),
);
console.log(`${index.length} snapshots (${index.length * 2} files), ${(total / 1e6).toFixed(1)} MB`);
if (dropped.size) {
  const names = [...new Set([...dropped].map((r) => r.name))];
  console.log(`same-name Cliopatria records valid at once (later one kept): ${dropped.size} records left out (${names.slice(0, 8).join(', ')})`);
}
// world_1492 alone has about 1,900 units: its snapshot is larger than 3 MB with any simplification
// that keeps its polities, so a large file is a warning; the total is a hard limit.
if (tooBig.length) console.warn(`warning: files larger than 3 MB: ${tooBig.join(', ')}`);
if (total > MAX_TOTAL) {
  console.error(`size budget exceeded (total ${(total / 1e6).toFixed(1)} MB); ${tmpDir} kept, ${outDir} unchanged`);
  process.exit(1);
}
// why: the app reads only the tiles, so the new set gets them before it goes live (a set without tiles shows no borders)
try {
  tileBorders(tmpDir);
} catch (e) {
  console.error(`tiling failed (${e.message}); ${tmpDir} kept, ${outDir} unchanged`);
  process.exit(1);
}
// Swap: the old set goes only after the new one is in place. On Windows a running dev server can hold
// a file open (EPERM / EBUSY): each step then stops with a clear message, never an uncaught error.
const oldDir = join(args.out, 'borders.old');
const swapFailed = (what, e) => {
  console.error(`could not ${what} (${e.code ?? e.message}); a program may hold a file open.`);
  console.error(`The new set stays in ${tmpDir}: stop that program and run the build again, or move it by hand.`);
  process.exit(1);
};
try {
  rmSync(oldDir, { recursive: true, force: true });
} catch (e) {
  swapFailed(`remove the old set ${oldDir} left by an earlier build`, e);
}
try {
  if (existsSync(outDir)) renameSync(outDir, oldDir);
  renameSync(tmpDir, outDir);
} catch (e) {
  if (existsSync(oldDir) && !existsSync(outDir)) {
    try {
      renameSync(oldDir, outDir);
    } catch (e2) {
      console.error(`could not put the old set back from ${oldDir} to ${outDir} (${e2.code ?? e2.message}): move it by hand.`);
    }
  }
  swapFailed(`swap ${tmpDir} into ${outDir}`, e);
}
try {
  rmSync(oldDir, { recursive: true, force: true });
} catch (e) {
  console.warn(`new set in place; could not remove ${oldDir} (${e.code ?? e.message}): remove it by hand`);
}
