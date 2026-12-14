// The R2 keys: every .pmtiles file under the data folder (relative, forward slashes, sorted).
// dev-api.mjs --seed-r2 puts them into the local R2; the deploy uploads them and removes them from dist/.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isR2Key } from '../../functions/_lib/r2-keys.js';

/** Every file under `dir` as relative paths with forward slashes (follows junctions and links). */
export function listFiles(dir, prefix = '') {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + e.name;
    const full = join(dir, e.name);
    let isDir = e.isDirectory();
    if (e.isSymbolicLink()) isDir = readdirSafe(full);
    if (isDir) out.push(...listFiles(full, rel + '/'));
    else out.push(rel);
  }
  return out;
}

function readdirSafe(path) {
  try {
    readdirSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Sorted R2 keys for `dataDir`. Throws if a .pmtiles file has a key that the Function would refuse. */
export function R2_FILES(dataDir) {
  const keys = listFiles(dataDir).filter((f) => f.endsWith('.pmtiles')).sort();
  const bad = keys.filter((k) => !isR2Key(k.split('/')));
  if (bad.length) throw new Error(`.pmtiles files that functions/data/[[path]].js refuses (names or depth): ${bad.join(', ')}`);
  return keys;
}
