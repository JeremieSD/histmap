// Loads the SQL files of `builder db` into the local D1 database (wrangler, .wrangler/state), in load order,
// and prints the sum of meta.rows_written: what one full load costs on D1 (billed by rows written).
// usage: node scripts/db/d1-local.mjs --sql <dir> [--persist-to <dir>]
// Each file runs as one D1 batch of its statements, as `wrangler d1 execute --local --file` does (wrangler 4.173.1
// prints only meta.duration there, so this script uses getPlatformProxy to read meta.rows_written).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sqlFiles } from './local.mjs';

const require = createRequire(import.meta.url);
export const WRANGLER = join(require.resolve('wrangler/package.json'), '..', 'bin', 'wrangler.js');

/** Runs `wrangler <args>` in web/; returns stdout. Throws with the tail of the output on a non-zero exit. */
export function wrangler(args, { cwd = resolve(import.meta.dirname, '../..') } = {}) {
  const r = spawnSync(process.execPath, [WRANGLER, ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 1 << 30,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
  if (r.status !== 0) {
    const tail = `${r.stdout ?? ''}${r.stderr ?? ''}`.split('\n').slice(-20).join('\n');
    throw new Error(`wrangler ${args.join(' ')} failed (${r.status}):\n${tail}`);
  }
  return r.stdout;
}

/**
 * Splits SQL text into statements on `;` outside quoted strings, quoted identifiers, line comments and block comments.
 * Empty statements are dropped; each statement is trimmed. (The builder writes no triggers, so no BEGIN ... END.)
 */
export function splitSql(text) {
  const out = [];
  let start = 0;
  let i = 0;
  const n = text.length;
  const push = (end) => {
    const stmt = text.slice(start, end).trim();
    if (stmt && !/^(?:--[^\n]*\n?|\/\*[\s\S]*?\*\/|\s)*$/.test(stmt)) out.push(stmt);
  };
  while (i < n) {
    const c = text[i];
    if (c === "'" || c === '"') {
      i++;
      while (i < n) {
        if (text[i] === c) {
          if (text[i + 1] === c) i += 2; // '' or "" inside
          else break;
        } else i++;
      }
      i++;
    } else if (c === '-' && text[i + 1] === '-') {
      const e = text.indexOf('\n', i);
      i = e < 0 ? n : e + 1;
    } else if (c === '/' && text[i + 1] === '*') {
      const e = text.indexOf('*/', i + 2);
      i = e < 0 ? n : e + 2;
    } else if (c === ';') {
      push(i);
      i++;
      start = i;
    } else i++;
  }
  push(n);
  return out;
}

/** Runs one SQL file as one batch on a D1 binding; returns { statements, rows_written }. */
export async function loadFile(db, text) {
  const stmts = splitSql(text);
  if (!stmts.length) return { statements: 0, rows_written: 0 };
  const results = await db.batch(stmts.map((q) => db.prepare(q)));
  const rows = results.reduce((s, r) => s + (r.meta?.rows_written ?? 0), 0);
  return { statements: stmts.length, rows_written: rows };
}

const kindOf = (f) => (f === 'schema.sql' ? 'schema' : f.startsWith('items-') ? 'items' : 'fts');

async function main() {
  const args = process.argv.slice(2);
  const arg = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const dir = arg('--sql');
  if (!dir) {
    console.error('usage: node scripts/db/d1-local.mjs --sql <dir> [--persist-to <dir>]');
    process.exit(2);
  }
  const persistTo = arg('--persist-to');
  const sql = resolve(dir);
  const files = sqlFiles(sql);
  const web = resolve(import.meta.dirname, '../..');
  const { getPlatformProxy } = await import('wrangler');
  const proxy = await getPlatformProxy({
    configPath: join(web, 'wrangler.toml'),
    envFiles: [],
    remoteBindings: false,
    ...(persistTo ? { persist: { path: resolve(persistTo) } } : {}),
  });
  const t0 = Date.now();
  const byKind = { schema: 0, items: 0, fts: 0 };
  let items;
  try {
    const db = proxy.env.DB;
    for (const [k, f] of files.entries()) {
      const t = Date.now();
      const r = await loadFile(db, readFileSync(join(sql, f), 'utf8'));
      byKind[kindOf(f)] += r.rows_written;
      console.log(`${k + 1}/${files.length} ${f} ${((Date.now() - t) / 1000).toFixed(1)} s, ${r.rows_written} rows written`);
    }
    items = (await db.prepare('SELECT count(*) AS n FROM items').first()).n;
  } finally {
    await proxy.dispose();
  }
  const rowsWritten = byKind.schema + byKind.items + byKind.fts;
  const expected = JSON.parse(readFileSync(join(sql, 'report.json'), 'utf8')).items;
  console.log(`rows written (sum of meta.rows_written): ${rowsWritten} (schema ${byKind.schema}, items ${byKind.items}, fts ${byKind.fts})`);
  console.log(JSON.stringify({
    items, files: files.length, rows_written: rowsWritten, by_kind: byKind, seconds: Math.round((Date.now() - t0) / 1000),
  }));
  if (items !== expected) {
    console.error(`item count ${items} differs from report.json (${expected})`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
