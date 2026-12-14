import { describe, it, expect, beforeAll, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { loadSqlDir } from '../../scripts/db/local.mjs';
import { fakeD1 } from './helpers/fake-d1.js';
import { onRequestGet as search } from '../../functions/api/search.js';
import { onRequestGet as item } from '../../functions/api/item/[qid].js';

const DIR = new URL('../fixtures/db/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
let env;
let top;
beforeAll(() => {
  const raw = new DatabaseSync(':memory:');
  loadSqlDir(raw, DIR);
  env = { DB: fakeD1(raw) };
  top = raw.prepare("SELECT qid, label FROM items WHERE globe = 'earth' ORDER BY i DESC LIMIT 1").get();
});

const S = (qs) => search({ request: new Request('https://x.test/api/search?' + qs), env });
const I = (p) => item({ request: new Request('https://x.test/api/item/' + p), env, params: { qid: p } });

describe('/api/search', () => {
  it('returns the top item first for its own prefix, with the exact keys', async () => {
    const r = await S(`q=${encodeURIComponent(top.label.slice(0, 4))}&globe=earth`);
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('public, max-age=86400');
    const body = await r.json();
    expect(body.length).toBeGreaterThan(0);
    expect(Object.keys(body[0]).sort()).toEqual(['e', 'g', 'i', 'lat', 'lon', 'name', 'qid', 's', 'title']);
    expect(body.some((x) => x.qid === top.qid)).toBe(true);
  });
  it('gives [] for a short query', async () => {
    const r = await S('q=a&globe=earth');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual([]);
  });
  it.each(['"', '*', 'NEAR(a b)', '^', 'a:b', '(x', 'AND', '--', '""'])('does not fail on %s', async (q) => {
    const r = await S(`q=${encodeURIComponent(q)}&globe=earth`);
    expect(r.status).toBe(200);
    expect(Array.isArray(await r.json())).toBe(true);
  });
  it('honours limit', async () => {
    const r = await S('q=an&globe=earth&limit=1');
    expect((await r.json()).length).toBeLessThanOrEqual(1);
  });
  it.each([
    ['q=ab', 'no globe'],
    ['q=ab&globe=../x', 'bad globe'],
    ['q=ab&globe=earth&limit=0', 'limit 0'],
    ['q=ab&globe=earth&limit=26', 'limit 26'],
    ['q=ab&globe=earth&limit=abc', 'limit abc'],
    ['q=ab&globe=earth&limit=1.5', 'limit 1.5'],
    [`q=${'a'.repeat(101)}&globe=earth`, 'long q'],
  ])('400 for %s (%s)', async (qs) => {
    const r = await S(qs);
    expect(r.status).toBe(400);
    expect(await r.json()).toHaveProperty('error');
  });
  it('500 without leaking on a DB error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = { prepare() { throw new Error('secret stack boom'); } };
    const r = await search({ request: new Request('https://x.test/api/search?q=abc&globe=earth'), env: { DB: bad } });
    expect(r.status).toBe(500);
    const text = await r.text();
    expect(JSON.parse(text)).toEqual({ error: 'internal' });
    expect(text).not.toMatch(/boom|stack/);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('/api/item/<qid>', () => {
  it.each([`Q${top?.qid}`, `${top?.qid}`])('finds %s', async () => {
    const r = await I(`Q${top.qid}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('public, max-age=86400');
    const b = await r.json();
    expect(Object.keys(b).sort()).toEqual(['e', 'g', 'globe', 'lat', 'lon', 'name', 'qid', 's', 'title']);
    expect(b.qid).toBe(top.qid);
  });
  it('finds a bare number', async () => {
    expect((await I(String(top.qid))).status).toBe(200);
  });
  it('404 for unknown', async () => {
    const r = await I('Q999999999');
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: 'not found' });
  });
  it.each(['Qabc', '', 'Q', '1e3', '-5'])('400 for %j', async (p) => {
    expect((await I(p)).status).toBe(400);
  });
  it('500 on a DB error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = { prepare() { throw new Error('boom'); } };
    const r = await item({ request: new Request('https://x.test/'), env: { DB: bad }, params: { qid: 'Q5' } });
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ error: 'internal' });
    spy.mockRestore();
  });
});
