// _routes.json for Cloudflare Pages: which paths run the Functions. All other paths are static assets.
// Every .pmtiles file goes to the R2 range Function (Pages answers a Range request on a static asset with 200).
// usage: node scripts/deploy/routes.mjs [dataDir=public/data] [out=public/_routes.json]
// The committed public/_routes.json is the output for the full data set; the deploy (Task 7) writes it again
// into dist/ from the real data before each deploy.
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { R2_FILES, listFiles } from './r2-files.mjs';

// Pages limits: at most 100 include + exclude rules, each at most 100 characters.
export const MAX_RULES = 100;
export const MAX_RULE_LENGTH = 100;
// Folders that hold only .pmtiles files; one wildcard rule each (`*` matches any number of segments).
export const PMTILES_DIRS = ['basemaps', 'terrain', 'borders/tiles'];

export function routesFor(dataDir) {
  for (const d of PMTILES_DIRS) {
    const full = join(dataDir, ...d.split('/'));
    if (!existsSync(full)) continue;
    const stray = listFiles(full).filter((f) => !f.endsWith('.pmtiles'));
    if (stray.length) {
      throw new Error(`data/${d}/ must hold only .pmtiles files (its rule sends all to R2): ${stray.map((f) => `${d}/${f}`).join(', ')}`);
    }
  }
  const root = readdirSync(dataDir, { withFileTypes: true })
    .filter((e) => !e.isDirectory() && e.name.endsWith('.pmtiles'))
    .map((e) => e.name)
    .sort();
  const include = ['/api/*', ...PMTILES_DIRS.map((d) => `/data/${d}/*`), ...root.map((f) => `/data/${f}`)];
  // Every R2 key must reach the Function; a .pmtiles file elsewhere would be served static (200, no ranges).
  const uncovered = R2_FILES(dataDir)
    .filter((k) => !root.includes(k) && !PMTILES_DIRS.some((d) => k.startsWith(`${d}/`)));
  if (uncovered.length) {
    throw new Error(`.pmtiles files outside ${PMTILES_DIRS.join(', ')} and the data root (no _routes.json rule): ${uncovered.join(', ')}`);
  }
  if (include.length > MAX_RULES) {
    throw new Error(`_routes.json would have ${include.length} rules; Pages allows at most ${MAX_RULES}. Move root .pmtiles files into a folder.`);
  }
  const long = include.filter((r) => r.length > MAX_RULE_LENGTH);
  if (long.length) throw new Error(`_routes.json rules above ${MAX_RULE_LENGTH} characters: ${long.join(', ')}`);
  return { version: 1, include, exclude: [] };
}

export function writeRoutes(dataDir, out) {
  writeFileSync(out, JSON.stringify(routesFor(dataDir), null, 2) + '\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const web = resolve(import.meta.dirname, '../..');
  const dataDir = resolve(process.argv[2] ?? join(web, 'public', 'data'));
  const out = resolve(process.argv[3] ?? join(web, 'public', '_routes.json'));
  try {
    writeRoutes(dataDir, out);
    console.log(`wrote ${out}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
