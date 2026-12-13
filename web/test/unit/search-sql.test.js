import { describe, it, expect, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadSqlDir } from '../../scripts/db/local.mjs';
import { fakeD1 } from './helpers/fake-d1.js';
import {
  normalizeQuery,
  ftsMatch,
  searchMatch,
  searchItems,
  SEARCH_SQL,
  EXACT_SQL,
  ITEM_SQL,
} from '../../functions/_lib/search-sql.js';
import { normalizeQuery as clientNormalize } from '../../src/search.js';

const DIR = new URL('../fixtures/db/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
let raw;
let d1;
beforeAll(() => {
  raw = new DatabaseSync(':memory:');
  loadSqlDir(raw, DIR);
  d1 = fakeD1(raw);
});

const names = async (q, globe = 'earth', limit = 20) => (await searchItems(d1, { q, globe, limit })).map((r) => r.name);

describe('ftsMatch', () => {
  it('quotes words and makes the last a prefix', () => {
    expect(ftsMatch("Château d'If")).toBe('"chateau" "d" "if"*');
  });
  it('returns null without words', () => {
    expect(ftsMatch('  ')).toBeNull();
    expect(ftsMatch('"*:^')).toBeNull();
  });
  it('lets no FTS syntax through', () => {
    const m = ftsMatch('a" OR 1 NEAR(x) -y *:^');
    expect(m).toMatch(/^("[\p{L}\p{N}]+" ?)*"[\p{L}\p{N}]+"\*$/u);
    expect(() => raw.prepare('SELECT rowid FROM items_fts WHERE items_fts MATCH ?').all(m)).not.toThrow();
  });
});

describe('searchItems', () => {
  it('finds by prefix across scripts and diacritics', async () => {
    expect(await names('моск')).toContain('Москва');
    expect(await names('chateau d')).toContain("Château d'If");
    expect(await names('osa')).toContain('Ōsaka');
  });
  it('puts the exact name before a more important prefix match', async () => {
    const r = await names('gold');
    expect(r.slice(0, 2)).toEqual(['Gold', 'Goldberg']);
  });
  it('keeps globes apart and uses the quoted globe filter in MATCH', async () => {
    expect(await names('bunsen', 'earth')).toEqual([]);
    expect(await names('bunsen', 'moon')).toEqual(['Bunsen']);
    expect(searchMatch('bunsen', 'moon')).toBe('globe : "moon" AND {label title} : ("bunsen"*)');
  });
  it('rejects a bad globe', async () => {
    await expect(searchItems(d1, { q: 'x', globe: 'moon" OR', limit: 5 })).rejects.toThrow();
    expect(() => searchMatch('x', '')).toThrow();
  });
  it('respects limit and has no duplicate qid', async () => {
    const rows = await searchItems(d1, { q: 'gold', globe: 'earth', limit: 1 });
    expect(rows).toHaveLength(1);
    const all = await searchItems(d1, { q: 'b', globe: 'earth', limit: 50 });
    expect(all.length).toBeGreaterThan(3);
    expect(new Set(all.map((r) => r.qid)).size).toBe(all.length);
    const gold = await searchItems(d1, { q: 'gold', globe: 'earth', limit: 10 });
    expect(new Set(gold.map((r) => r.qid)).size).toBe(gold.length);
  });
  it('returns the columns the client expects, and matches on title', async () => {
    const [r] = await searchItems(d1, { q: 'moscow', globe: 'earth', limit: 5 });
    expect(Object.keys(r)).toEqual(['qid', 'name', 'title', 'lat', 'lon', 's', 'e', 'g', 'i']);
    expect(r.name).toBe('Москва');
    expect(r.title).toBe('Moscow (city)');
  });
  it('has fixed SQL text', () => {
    expect(SEARCH_SQL).toContain('items_fts MATCH ?1 AND i.globe = ?2 ORDER BY f.rowid LIMIT ?3');
    expect(EXACT_SQL).toContain('i.norm = ?2 ORDER BY i.rid LIMIT 5');
    expect(ITEM_SQL).toContain('WHERE i.qid = ?1');
  });
});

describe('normalizeQuery', () => {
  const samples = ["Château d'If", 'Москва', 'Ōsaka', '  Zürich ', 'ÀÉÎÕÜ', 'İstanbul', 'Ñandú', 'école', '', 'ΑΘΗΝΑ', 'Straße', 'Łódź', 'Hà Nội', '東京', 'SÃO PAULO', 'x\ty', 'ǅ', 'ﬁne', 'Åland', ' pad '];
  it('matches the client module', () => {
    expect(samples).toHaveLength(20);
    for (const s of samples) expect(normalizeQuery(s)).toBe(clientNormalize(s));
  });
});

describe('local.mjs', () => {
  it('builds a file whose item count matches report.json', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'histmap-db-'));
    try {
      const out = join(tmp, 'x.sqlite');
      const text = execFileSync(process.execPath, ['scripts/db/local.mjs', '--sql', DIR, '--out', out], { encoding: 'utf8' });
      const summary = JSON.parse(text);
      expect(summary.items).toBe(JSON.parse(readFileSync(join(DIR, 'report.json'), 'utf8')).items);
      expect(summary.bytes).toBeGreaterThan(0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
