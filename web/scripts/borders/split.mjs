// Converts a borders folder in place from `<year>.geojson` files to `<year>.lines.json` + `<year>.areas.json`.
// Usage: node scripts/borders/split.mjs <folder>   (the folder has index.json; it can run twice)
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pendingSplit, splitEntry, splitSnapshot } from './lib.mjs';

const dir = process.argv[2] && resolve(process.argv[2]);
if (!dir || process.argv.length > 3 || !existsSync(join(dir, 'index.json'))) {
  console.error('usage: node scripts/borders/split.mjs <folder with index.json>');
  process.exit(1);
}

const write = (name, data) => {
  writeFileSync(join(dir, `${name}.part`), JSON.stringify(data));
  renameSync(join(dir, `${name}.part`), join(dir, name));
};

const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
let done = 0;
const next = index.map((entry) => {
  const converted = pendingSplit(entry, (name) => existsSync(join(dir, name)));
  // An earlier run can have stopped after it wrote the new files and deleted the old one.
  if (!converted) return splitEntry(entry) ?? entry;
  const { lines, areas } = splitSnapshot(JSON.parse(readFileSync(join(dir, entry.file), 'utf8')));
  write(converted.lines, lines);
  write(converted.areas, areas);
  rmSync(join(dir, entry.file));
  done++;
  return converted;
});
// The index goes last: until then it still lists files that exist (or the new ones, on a second run).
writeFileSync(join(dir, 'index.json'), `${JSON.stringify(next)}\n`);
console.log(`${dir}: ${done} of ${index.length} snapshots split`);
