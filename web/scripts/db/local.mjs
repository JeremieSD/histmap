// Builds a local SQLite file from the SQL files that `builder db` writes (schema, items, FTS).
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, statSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The SQL files of a `builder db` directory in load order: schema.sql, items-*.sql, fts-*.sql (name order). */
export function sqlFiles(dir) {
  const names = readdirSync(dir);
  const sorted = (re) => names.filter((n) => re.test(n)).sort();
  const files = [...sorted(/^schema\.sql$/), ...sorted(/^items-\d+\.sql$/), ...sorted(/^fts-\d+\.sql$/)];
  if (!files.includes('schema.sql')) throw new Error(`no schema.sql in ${dir}`);
  return files;
}

/** Runs the files of sqlFiles(dir) in order, each file in one transaction. */
export function loadSqlDir(db, dir) {
  const files = sqlFiles(dir);
  for (const f of files) {
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(join(dir, f), 'utf8'));
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`${f}: ${err.message}`);
    }
  }
  return files;
}

function ftsBytes(db) {
  try {
    const row = db.prepare("SELECT SUM(pgsize) AS n FROM dbstat WHERE name LIKE 'items_fts%'").get();
    return row?.n ?? undefined;
  } catch {
    return undefined;
  }
}

function main() {
  const args = process.argv.slice(2);
  const arg = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const sql = arg('--sql');
  const out = arg('--out');
  if (!sql || !out) {
    console.error('usage: node scripts/db/local.mjs --sql <dir> --out <file.sqlite>');
    process.exit(2);
  }
  const outPath = resolve(out);
  mkdirSync(dirname(outPath), { recursive: true });
  rmSync(outPath, { force: true });
  const db = new DatabaseSync(outPath);
  loadSqlDir(db, resolve(sql));
  const items = db.prepare('SELECT count(*) AS n FROM items').get().n;
  const expected = JSON.parse(readFileSync(join(resolve(sql), 'report.json'), 'utf8')).items;
  const fts = ftsBytes(db);
  db.close();
  const summary = { items, bytes: statSync(outPath).size };
  if (fts !== undefined) summary.ftsBytes = fts;
  console.log(JSON.stringify(summary));
  if (items !== expected) {
    console.error(`item count ${items} differs from report.json (${expected})`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
