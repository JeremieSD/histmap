import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { splitSql } from '../../scripts/db/d1-local.mjs';

const DIR = new URL('../fixtures/db/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

describe('splitSql', () => {
  it('splits on ; outside strings, identifiers and comments', () => {
    const text = `-- a; comment
CREATE TABLE t (a TEXT); /* b; c */
INSERT INTO t VALUES ('x;y'),('it''s; ok'), ("q;");
  ;
SELECT 1`;
    expect(splitSql(text)).toEqual([
      '-- a; comment\nCREATE TABLE t (a TEXT)',
      "/* b; c */\nINSERT INTO t VALUES ('x;y'),('it''s; ok'), (\"q;\")",
      'SELECT 1',
    ]);
  });
  it('gives the same statements as the fixture files hold', () => {
    const items = readFileSync(join(DIR, 'items-9999.sql'), 'utf8');
    expect(splitSql(items)).toHaveLength(1);
    expect(splitSql(readFileSync(join(DIR, 'schema.sql'), 'utf8')).length).toBeGreaterThanOrEqual(4);
  });
});

describe('d1-local.mjs', () => {
  it('loads the fixture into a local D1 (separate state folder) and prints rows_written', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'histmap-d1-'));
    try {
      const text = execFileSync(process.execPath, ['scripts/db/d1-local.mjs', '--sql', DIR, '--persist-to', tmp], {
        encoding: 'utf8',
        env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
      });
      const summary = JSON.parse(text.trim().split('\n').at(-1));
      expect(summary.items).toBe(68);
      expect(summary.files).toBe(5);
      // Items, the two indexes and the FTS5 shadow rows: well above one row written for each item.
      expect(summary.rows_written).toBeGreaterThan(68 * 2);
      expect(summary.rows_written).toBe(summary.by_kind.schema + summary.by_kind.items + summary.by_kind.fts);
      expect(text).toMatch(/rows written/);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 120_000);
});
