// Read check: runs each query of queries.json through the real /api/search Function code against the
// local D1 database (wrangler getPlatformProxy, .wrangler/state) and sums meta.rows_read of its statements.
// Prints a table; exit 1 if a search reads more than LIMIT rows.
// usage: node scripts/db/reads.mjs [--queries <file>] [--limit 10]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getPlatformProxy } from 'wrangler';
import { onRequestGet } from '../../functions/api/search.js';

export const LIMIT = 300;
const WEB = resolve(import.meta.dirname, '../..');

/** D1 wrapper that records meta.rows_read for each statement run through prepare().bind().all()/first(). */
export function countingDb(db, log) {
  return {
    prepare(sql) {
      const wrap = (stmt) => ({
        bind: (...v) => wrap(stmt.bind(...v)),
        async all() {
          const r = await stmt.all();
          log.push({ sql, rows_read: r.meta.rows_read, results: r.results.length });
          return r;
        },
        async first() {
          const r = await stmt.all();
          log.push({ sql, rows_read: r.meta.rows_read, results: r.results.length });
          return r.results[0] ?? null;
        },
      });
      return wrap(db.prepare(sql));
    },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const arg = (name, d) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : d;
  };
  const queries = JSON.parse(readFileSync(resolve(arg('--queries', resolve(WEB, 'scripts/db/queries.json'))), 'utf8'));
  const limit = Number(arg('--limit', '10'));
  const proxy = await getPlatformProxy({ configPath: resolve(WEB, 'wrangler.toml'), envFiles: [], remoteBindings: false });
  const rows = [];
  try {
    for (const { q, globe } of queries) {
      const log = [];
      const url = `http://local/api/search?q=${encodeURIComponent(q)}&globe=${globe}&limit=${limit}`;
      const t = performance.now();
      const res = await onRequestGet({ request: new Request(url), env: { DB: countingDb(proxy.env.DB, log) } });
      const ms = performance.now() - t;
      const body = await res.json();
      rows.push({
        q: JSON.stringify(q),
        globe,
        status: res.status,
        results: Array.isArray(body) ? body.length : 0,
        rows_read: log.reduce((s, x) => s + x.rows_read, 0),
        per_stmt: log.map((x) => x.rows_read).join('+'),
        ms: Math.round(ms),
        first: Array.isArray(body) && body[0] ? body[0].name : '',
      });
    }
  } finally {
    await proxy.dispose();
  }
  console.table(rows);
  const over = rows.filter((r) => r.status !== 200 || r.rows_read > LIMIT);
  if (over.length) {
    console.error(`${over.length} search(es) failed or read more than ${LIMIT} rows: ${over.map((r) => r.q).join(', ')}`);
    process.exit(1);
  }
  console.log(`all ${rows.length} searches read at most ${LIMIT} rows`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
