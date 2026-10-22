import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { selectLanguages } from '../../scripts/cities/languages.mjs';
import { instancesQuery, parseSparqlQids, selectStates, sparql, subclassesQuery } from '../../scripts/cities/states.mjs';

/** A fake Wikidata client over `db` (qid → { P31, P279 }). */
const fakeWikidata = (db) => ({
  async entities(ids) {
    const m = new Map();
    for (const id of ids) if (db[id]) m.set(id, { id, labels: {}, claims: db[id] });
    return m;
  },
});

const DB = {
  Q159: { P31: ['Q3624078'] }, // Russia: sovereign state
  Q12544: { P31: ['Q1250464'] }, // Byzantine Empire: realm → historical country
  Q1250464: { P279: ['Q3024240'] },
  Q90: { P31: ['Q515'] }, // Paris: a city (the query was wrong about it)
  Q1: { P31: ['Q6256'] }, // a country that is not in the marker data
  Q490: { P31: ['Q515', 'Q4115680'] }, // Milan: a city and a former state
  Q4115680: { P279: ['Q3024240'] },
  Q656: { P31: ['Q3024240'] }, // a former state that is also in the city set
};
const row = (qid, extra = {}) => ({ qid, globe: 2, lat: 45, lon: 10, ...extra });

describe('selectStates', () => {
  it('keeps the candidates that are in the marker data and pass the class test, as sorted numbers', async () => {
    const items = [row(12544), row(159), row(90), row(5)];
    const got = await selectStates({ items, candidates: ['Q159', 'Q12544', 'Q90', 'Q1'], wikidata: fakeWikidata(DB) });
    expect(got).toEqual([159, 12544]);
  });

  it('leaves out items on other globes and outside the bbox', async () => {
    const items = [row(159, { lon: 60 }), row(12544, { globe: 405 })];
    expect(await selectStates({ items, candidates: ['Q159', 'Q12544'], wikidata: fakeWikidata(DB) })).toEqual([159]);
    expect(await selectStates({ items, candidates: ['Q159'], wikidata: fakeWikidata(DB), bbox: [-12, 34, 42, 62] })).toEqual([]);
  });

  it('leaves out settlements and the items of the city set', async () => {
    const items = [row(490), row(656), row(159)];
    const got = await selectStates({ items, candidates: ['Q490', 'Q656', 'Q159'], wikidata: fakeWikidata(DB), cities: ['Q656'] });
    expect(got).toEqual([159]);
  });
});

describe('selectLanguages', () => {
  const LANG = {
    Q7913: { P31: ['Q1288568'] }, // Romanian: modern language → language
    Q1288568: { P279: ['Q34770'] },
    Q9299: { P31: ['Q34770'] }, // Serbian: language
    Q90: { P31: ['Q515'] }, // Paris: not a language (the query was wrong about it)
    Q2: { P31: ['Q34770'] }, // a language that is not in the marker data
  };

  it('keeps the candidates in the marker data that pass the class test for language, as sorted numbers', async () => {
    const items = [row(9299), row(7913), row(90), row(5), row(7913, { globe: 405 })];
    const got = await selectLanguages({ items, candidates: ['Q7913', 'Q9299', 'Q90', 'Q2'], wikidata: fakeWikidata(LANG) });
    expect(got).toEqual([7913, 9299]);
    expect(await selectLanguages({ items, candidates: ['Q9299'], wikidata: fakeWikidata(LANG), bbox: [20, 0, 30, 10] })).toEqual([]);
  });

  it('has a small list in the sample', () => {
    const json = JSON.parse(readFileSync(new URL('../../public/sample/languages.json', import.meta.url), 'utf8'));
    expect(json.length).toBeGreaterThan(50);
    expect(json.every(Number.isInteger)).toBe(true);
    expect(json).toContain(7913); // Romanian
  });
});

describe('sparql', () => {
  it('tries again once after a 429, after the Retry-After seconds', async () => {
    const calls = [];
    const fetch = async (url, init) => {
      calls.push(init.signal);
      return calls.length === 1
        ? new Response('busy', { status: 429, headers: { 'Retry-After': '0' } })
        : new Response(JSON.stringify({ results: { bindings: [] } }), { status: 200 });
    };
    expect(await sparql('SELECT', { fetch })).toEqual({ results: { bindings: [] } });
    expect(calls.length).toBe(2);
    expect(calls[0]).toBeInstanceOf(AbortSignal);
  });

  it('fails after the second error', async () => {
    const fetch = async () => new Response('down', { status: 503 });
    await expect(sparql('SELECT', { fetch, retryMs: 0 })).rejects.toThrow(/503/);
  });
});

describe('queries', () => {
  it('ask for the subclasses and for the instances with coordinates', () => {
    expect(subclassesQuery(['Q6256', 'Q3024240'])).toContain('VALUES ?c { wd:Q6256 wd:Q3024240 }');
    expect(subclassesQuery(['Q6256'])).toContain('wdt:P279*');
    const q = instancesQuery(['Q1', 'Q2']);
    expect(q).toContain('VALUES ?cls { wd:Q1 wd:Q2 }');
    expect(q).toContain('wdt:P625');
  });

  it('reads the QIDs of a SPARQL answer', () => {
    const answer = { results: { bindings: [{ x: { value: 'http://www.wikidata.org/entity/Q159' } }, { x: { value: 'http://www.wikidata.org/entity/Q90' } }] } };
    expect(parseSparqlQids(answer, 'x')).toEqual(['Q159', 'Q90']);
  });
});
