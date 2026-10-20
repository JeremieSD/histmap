import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { assignRanks, createClassTest, curatedTwins, dedupe, loadCitySet } from '../../scripts/cities/cityset.mjs';
import { loadPleiades, parseCsv } from '../../scripts/cities/pleiades.mjs';
import { CACHE_VERSION, createWikidata, defaultUserAgent, simplifyEntity } from '../../scripts/cities/wikidata.mjs';

const dirs = [];
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'histmap-cities-'));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

const item = (id) => ({ datavalue: { value: { id }, type: 'wikibase-entityid' } });
/** A raw wbgetentities entity with an English label and P31 / P279 claims. */
function raw(id, { p31 = [], p279 = [], extra = {} } = {}) {
  const claims = { ...extra };
  if (p31.length) claims.P31 = p31.map((c) => ({ mainsnak: item(c), rank: 'normal' }));
  if (p279.length) claims.P279 = p279.map((c) => ({ mainsnak: item(c), rank: 'normal' }));
  return { type: 'item', id, labels: { en: { language: 'en', value: `label ${id}` } }, claims };
}

/** A fake fetch that answers wbgetentities from `db` (id → raw entity) and logs each request's ids. */
function fakeFetch(db, log = []) {
  const fn = async (url) => {
    const ids = new URL(url).searchParams.get('ids').split('|');
    log.push(ids);
    const entities = {};
    for (const id of ids) entities[id] = db[id] ?? { id, missing: '' };
    return new Response(JSON.stringify({ entities, success: 1 }), { status: 200 });
  };
  fn.log = log;
  return fn;
}

const qids = (n, start = 1) => Array.from({ length: n }, (_, k) => `Q${start + k}`);
const dbOf = (ids) => Object.fromEntries(ids.map((id) => [id, raw(id)]));

describe('createWikidata', () => {
  it('asks in batches of 50 and reuses the disk cache on a second run', async () => {
    const cacheDir = tempDir();
    const ids = qids(120);
    const fetch1 = fakeFetch(dbOf(ids));
    const wd1 = createWikidata({ cacheDir, fetch: fetch1, minDelayMs: 0 });
    const got = await wd1.entities(ids);
    expect(fetch1.log.map((b) => b.length)).toEqual([50, 50, 20]);
    expect(got.size).toBe(120);
    expect(got.get('Q7').labels.en).toBe('label Q7');

    const fetch2 = fakeFetch(dbOf(ids));
    const wd2 = createWikidata({ cacheDir, fetch: fetch2, minDelayMs: 0 });
    const again = await wd2.entities(ids);
    expect(fetch2.log).toEqual([]);
    expect(again.get('Q120')).toEqual(got.get('Q120'));
  });

  it('sends a User-Agent without personal data and maxlag=5', async () => {
    let seen;
    const ok = fakeFetch(dbOf(['Q1']));
    const fetch = async (url, init) => {
      seen = { url, ua: init.headers['User-Agent'] };
      return ok(url);
    };
    await createWikidata({ cacheDir: tempDir(), fetch, minDelayMs: 0, userAgent: defaultUserAgent(undefined) }).entities(['Q1']);
    expect(seen.ua).toBe('histmap-build/1.0 (static map data build)');
    expect(seen.ua).not.toMatch(/@/);
    expect(new URL(seen.url).searchParams.get('maxlag')).toBe('5');
    expect(new URL(seen.url).searchParams.get('props')).toBe('labels|claims');
    expect(defaultUserAgent('ops@example.org')).toBe('histmap-build/1.0 (static map data build; ops@example.org)');
  });

  it('keeps its cache in a versioned file; a cache of another version is cold', async () => {
    const cacheDir = tempDir();
    // A cache file of another version (or the old unversioned name) is not read.
    const old = `${JSON.stringify(['Q1', { id: 'Q1', labels: { en: 'old' }, claims: {} }])}
`;
    writeFileSync(join(cacheDir, 'wikidata-entities.jsonl'), old);
    writeFileSync(join(cacheDir, 'wikidata-entities-00000000.jsonl'), old);
    const fetch = fakeFetch(dbOf(['Q1']));
    const got = await createWikidata({ cacheDir, fetch, minDelayMs: 0 }).entities(['Q1']);
    expect(fetch.log).toEqual([['Q1']]);
    expect(got.get('Q1').labels.en).toBe('label Q1');
    expect(CACHE_VERSION).toMatch(/^[0-9a-f]{8}$/);
    expect(existsSync(join(cacheDir, `wikidata-entities-${CACHE_VERSION}.jsonl`))).toBe(true);
  });

  it('asks each id only once, also for duplicates in one call', async () => {
    const fetch = fakeFetch(dbOf(['Q1', 'Q2']));
    const wd = createWikidata({ cacheDir: tempDir(), fetch, minDelayMs: 0 });
    await wd.entities(['Q1', 'Q2', 'Q1']);
    await wd.entities(['Q2']);
    expect(fetch.log).toEqual([['Q1', 'Q2']]);
  });

  it('caches missing entities and leaves them out of the result', async () => {
    const cacheDir = tempDir();
    const fetch1 = fakeFetch(dbOf(['Q1']));
    const got = await createWikidata({ cacheDir, fetch: fetch1, minDelayMs: 0 }).entities(['Q1', 'Q9']);
    expect([...got.keys()]).toEqual(['Q1']);
    const fetch2 = fakeFetch({});
    await createWikidata({ cacheDir, fetch: fetch2, minDelayMs: 0 }).entities(['Q1', 'Q9']);
    expect(fetch2.log).toEqual([]);
  });

  it('gives a redirected entity under the asked id', async () => {
    const fetch = async () =>
      new Response(JSON.stringify({ entities: { Q2: { ...raw('Q2'), redirects: { from: 'Q1', to: 'Q2' } } } }));
    const got = await createWikidata({ cacheDir: tempDir(), fetch, minDelayMs: 0 }).entities(['Q1']);
    expect(got.get('Q1').id).toBe('Q2');
  });

  it('retries after a rate limit and then succeeds', async () => {
    let calls = 0;
    const ok = fakeFetch(dbOf(['Q1']));
    const fetch = async (url) => (++calls === 1 ? new Response('slow down', { status: 429 }) : ok(url));
    const wd = createWikidata({ cacheDir: tempDir(), fetch, minDelayMs: 0, backoffMs: 1 });
    expect((await wd.entities(['Q1'])).size).toBe(1);
    expect(calls).toBe(2);
  });

  it('throws after N failed attempts and never returns partial data (Review Focus 4)', async () => {
    const cacheDir = tempDir();
    const ids = qids(60);
    const good = fakeFetch(dbOf(ids));
    let calls = 0;
    // First batch answers, the second batch always fails.
    const flaky = async (url) => {
      calls++;
      return new URL(url).searchParams.get('ids').startsWith('Q1|') ? good(url) : new Response('down', { status: 503 });
    };
    const wd = createWikidata({ cacheDir, fetch: flaky, minDelayMs: 0, backoffMs: 1, retries: 3 });
    await expect(wd.entities(ids)).rejects.toThrow(/wikidata/i);
    expect(calls).toBe(1 + 3);

    // A network error also counts as a failure.
    const broken = createWikidata({
      cacheDir: tempDir(),
      fetch: async () => {
        throw new TypeError('fetch failed');
      },
      minDelayMs: 0,
      backoffMs: 1,
      retries: 2,
    });
    await expect(broken.entities(['Q1'])).rejects.toThrow(/fetch failed/);

    // A new run resumes from the cache: only the failed batch is asked again.
    const log = [];
    const resumed = createWikidata({ cacheDir, fetch: fakeFetch(dbOf(ids), log), minDelayMs: 0 });
    expect((await resumed.entities(ids)).size).toBe(60);
    expect(log.map((b) => b.length)).toEqual([10]);
  });

  it('asks again for the ids left out of a truncated answer', async () => {
    const log = [];
    const fetch = async (url) => {
      const ids = new URL(url).searchParams.get('ids').split('|');
      log.push(ids);
      // The server answers at most 2 entities per request and warns that the result was truncated.
      const entities = Object.fromEntries(ids.slice(0, 2).map((id) => [id, raw(id)]));
      const warnings = ids.length > 2 ? { result: { warnings: 'This result was truncated' } } : undefined;
      return new Response(JSON.stringify({ warnings, entities }));
    };
    const got = await createWikidata({ cacheDir: tempDir(), fetch, minDelayMs: 0 }).entities(qids(5));
    expect(got.size).toBe(5);
    expect(log.map((b) => b.length)).toEqual([5, 3, 1]);
  });

  it('throws on an API error answer and on an id without an answer', async () => {
    const error = async () => new Response(JSON.stringify({ error: { code: 'no-such-entity', info: 'x' } }));
    await expect(createWikidata({ cacheDir: tempDir(), fetch: error, minDelayMs: 0 }).entities(['Q1'])).rejects.toThrow(
      /no-such-entity/,
    );
    const empty = async () => new Response(JSON.stringify({ entities: {} }));
    await expect(createWikidata({ cacheDir: tempDir(), fetch: empty, minDelayMs: 0 }).entities(['Q1'])).rejects.toThrow(
      /Q1/,
    );
  });
});

describe('simplifyEntity', () => {
  it('keeps labels and the kept claims; preferred first, deprecated dropped, times as astronomical years', () => {
    const e = simplifyEntity({
      id: 'Q406',
      labels: { en: { value: 'Istanbul' }, tr: { value: 'İstanbul' } },
      claims: {
        P31: [
          { mainsnak: item('Q515'), rank: 'normal' },
          { mainsnak: item('Q5119'), rank: 'preferred' },
          { mainsnak: item('Q1'), rank: 'deprecated' },
        ],
        P1584: [{ mainsnak: { datavalue: { value: '520985', type: 'string' } }, rank: 'normal' }],
        P571: [{ mainsnak: { datavalue: { value: { time: '-0660-00-00T00:00:00Z' }, type: 'time' } }, rank: 'normal' }],
        P1705: [{ mainsnak: { datavalue: { value: { text: 'İstanbul', language: 'tr' }, type: 'monolingualtext' } } }],
        P1082: [{ mainsnak: { datavalue: { value: { amount: '+1' }, type: 'quantity' } }, rank: 'normal' }],
        P17: [{ mainsnak: { snaktype: 'novalue' }, rank: 'normal' }],
      },
    });
    expect(e).toEqual({
      id: 'Q406',
      labels: { en: 'Istanbul', tr: 'İstanbul' },
      claims: {
        P31: ['Q5119', 'Q515'],
        P1584: ['520985'],
        P571: [-659],
        P1705: [{ text: 'İstanbul', language: 'tr' }],
      },
    });
  });
});

describe('createClassTest', () => {
  it('follows P279 up to a city class, and not past the depth limit', async () => {
    const db = {
      Qa: raw('Qa', { p279: ['Qb'] }),
      Qb: raw('Qb', { p279: ['Q515'] }),
      Qc: raw('Qc', { p279: ['Qd'] }),
      Qd: raw('Qd', { p279: ['Qc'] }), // a cycle
      Qdeep: raw('Qdeep', { p279: ['Qa'] }),
    };
    const fetch = fakeFetch(db);
    const wd = createWikidata({ cacheDir: tempDir(), fetch, minDelayMs: 0 });
    const isCity = createClassTest(wd, { maxDepth: 3 });
    expect(await isCity(['Qa'])).toBe(true);
    expect(await isCity(['Qc'])).toBe(false);
    expect(await isCity(['Qc', 'Q3957'])).toBe(true);
    expect(await isCity([])).toBe(false);
    expect(await createClassTest(wd, { maxDepth: 2 })(['Qdeep'])).toBe(false);
  });
});

/** A candidate city for dedupe / ranks. */
const cand = (qid, label, lon, lat, importance, more = {}) => ({
  qid,
  label,
  lon,
  lat,
  importance,
  from: null,
  start: null,
  to: null,
  pleiades: null,
  ancient: false,
  ...more,
});

describe('dedupe', () => {
  it('keeps one city per QID and per name within 10 km, the most important one', () => {
    const out = dedupe([
      cand('Q1', 'Springfield', 0, 0, 90),
      cand('Q1', 'Springfield', 0, 0, 90),
      cand('Q2', 'Springfíeld', 0.05, 0, 50, { pleiades: '7', from: -500 }), // 5.6 km, same name without accents
      cand('Q3', 'Springfield', 1, 0, 40), // 111 km: another town
      cand('Q4', 'Shelbyville', 0.01, 0, 30), // other name nearby: kept
    ]);
    expect(out.map((c) => c.qid)).toEqual(['Q1', 'Q3', 'Q4']);
    expect(out[0]).toMatchObject({ pleiades: '7', from: -500 });
  });

  it('accepts a city without a label', () => {
    expect(dedupe([cand('Q1', undefined, 0, 0, 2), cand('Q2', null, 5, 0, 1)]).map((c) => c.qid)).toEqual(['Q1', 'Q2']);
  });

  it('merges an abandoned or archaeological city into a living city within 5 km', () => {
    const out = dedupe([
      cand('Q406', 'Istanbul', 28.96, 41.01, 235, { from: 1453, start: 1453 }),
      cand('Q23725', 'Byzantium', 28.984, 41.013, 77, { from: -666, start: -666, to: 330, ancient: true, pleiades: '520985' }),
      cand('Q9', 'Troy', 26.24, 39.96, 70, { ancient: true }),
    ]);
    expect(out.map((c) => c.qid)).toEqual(['Q406', 'Q9']);
    expect(out[0]).toMatchObject({ from: -666, start: -666, to: null, pleiades: '520985' });
  });
});

describe('curatedTwins', () => {
  it('gives each city the checked cities within 10 km (not itself)', () => {
    const cities = [
      { qid: 'Q1490', lon: 139.6917, lat: 35.6894, former: false }, // Tokyo
      { qid: 'Q215646', lon: 139.7744, lat: 35.6839, former: true }, // Edo, 7.5 km (dissolved 1868)
      { qid: 'Q80484', lon: 85.1414, lat: 25.61, former: true }, // Patna (former here, to test both ways)
      { qid: 'Q389755', lon: 85.144, lat: 25.611, former: true }, // Pataliputra (ancient city; also checked)
      { qid: 'Q7', lon: 141, lat: 35.69, former: true }, // 118 km from Tokyo
    ];
    const curated = new Map([['Q1490', []], ['Q80484', []], ['Q389755', []]]);
    expect(curatedTwins(cities, curated)).toEqual(
      new Map([
        ['Q215646', ['Q1490']],
        ['Q80484', ['Q389755']],
        ['Q389755', ['Q80484']],
      ]),
    );
  });

  it('never mutes a living city, also one without a start year (Neuss next to Duesseldorf)', () => {
    const cities = [
      { qid: 'Q1718', lon: 6.7763, lat: 51.2277, former: false }, // Duesseldorf (checked)
      { qid: 'Q2948', lon: 6.6939, lat: 51.2, former: false }, // Neuss, 6.4 km, no start year in Wikidata
      { qid: 'Q-camp', lon: 6.7, lat: 51.21, former: true }, // a Roman camp nearby
    ];
    expect(curatedTwins(cities, new Map([['Q1718', []]]))).toEqual(new Map([['Q-camp', ['Q1718']]]));
  });
});

describe('assignRanks', () => {
  it('gives ranks 1-4 from importance quantiles', () => {
    const cities = Array.from({ length: 20 }, (_, k) => cand(`Q${k}`, `c${k}`, k, 0, 100 - k));
    const ranks = assignRanks(cities.reverse(), [0.05, 0.2, 0.5]).map((c) => c.rank);
    const count = (r) => ranks.filter((x) => x === r).length;
    expect([count(1), count(2), count(3), count(4)]).toEqual([1, 3, 6, 10]);
    expect(assignRanks(cities, [0.05, 0.2, 0.5]).find((c) => c.qid === 'Q0').rank).toBe(1);
  });
});

const NAMES_CSV = [
  '﻿created,title,id,place_id,name_type,language_tag,romanized_form_1,association_certainty,transcription_completeness,year_after_which,year_before_which',
  'x,Byzantion,byzantion,520985,geographic,grc,Byzantion,certain,complete,-1200,640',
  'x,Byzantium,byzantium,520985,geographic,la,Byzantium,certain,complete,-750,640',
  'x,"Kon, stan",k,520985,geographic,grc,"Konstantinoupolis",less-certain,complete,330,',
  'x,Byzantioi,b,520985,ethnic,grc,Byzantioi,certain,complete,-750,640',
  'x,Lygos,l,520985,geographic,grc,Lygos,uncertain,complete,-1200,-700',
  'x,Tell,t,520985,geographic,,Tell A/Tell B,certain,complete,,',
  'x,Byz,z,520985,geographic,grc,Byzas,certain,complete,unknown,640',
  'x,"multi',
  'line",m,99,geographic,la,Roma,certain,complete,-752,',
].join('\r\n');
const PLACES_CSV = [
  'created,description,title,id,representative_latitude,representative_longitude',
  'x,"A city, on the Bosporus",Byzantium,520985,41.0125,28.9767',
  'x,,Roma,99,41.89,12.49',
  'x,,Nowhere,5,,',
].join('\n');

function pleiadesDir() {
  const dir = tempDir();
  writeFileSync(join(dir, 'pleiades-names.csv'), NAMES_CSV);
  writeFileSync(join(dir, 'pleiades-places.csv'), PLACES_CSV);
  return dir;
}

describe('parseCsv', () => {
  it('reads quoted fields with commas, quotes and line breaks', () => {
    expect(parseCsv('a,b\n"x, ""y""","1\n2"\n')).toEqual([{ a: 'x, "y"', b: '1\n2' }]);
  });
});

describe('loadPleiades', () => {
  it('gives romanized place names with their period as astronomical years', () => {
    const p = loadPleiades(pleiadesDir());
    expect(p.get('520985')).toEqual({
      title: 'Byzantium',
      lon: 28.9767,
      lat: 41.0125,
      names: [
        { name: 'Byzantion', lang: 'grc', from: -1199, to: 640 },
        { name: 'Byzantium', lang: 'la', from: -749, to: 640 },
        { name: 'Konstantinoupolis', lang: 'grc', from: 330, to: null },
        { name: 'Byzas', lang: 'grc', from: null, to: 640 }, // a year that is not a number → null
      ],
    });
    expect(p.get('99').names).toEqual([{ name: 'Roma', lang: 'la', from: -751, to: null }]);
    expect(p.has('5')).toBe(false); // no coordinates and no names
  });
});

describe('loadCitySet', () => {
  it('picks city-class items, links Pleiades, sets years and ranks, and stops at the target', async () => {
    const db = {
      Q406: raw('Q406', { p31: ['Q1549591'] }),
      Q1549591: raw('Q1549591', { p279: ['Q515'] }),
      Q43: raw('Q43', { p31: ['Q6256'] }), // a country
      Q6256: raw('Q6256'),
      Q220: raw('Q220', {
        p31: ['Q515'],
        extra: { P1584: [{ mainsnak: { datavalue: { value: '99', type: 'string' } }, rank: 'normal' }] },
      }),
      Q5: raw('Q5', { p31: ['Q3957'] }),
      Q6: raw('Q6', { p31: ['Q3957'] }),
    };
    const items = [
      { qid: 43, label: 'Turkey', lon: 35, lat: 39, start_year: 1923, end_year: null, importance: 340, group: 0 },
      { qid: 406, label: 'Byzantium', lon: 28.98, lat: 41.01, start_year: null, end_year: null, importance: 235, group: 0 },
      { qid: 220, label: 'Rome', lon: 12.48, lat: 41.89, start_year: -752, end_year: null, importance: 300, group: 0 },
      { qid: 5, label: 'Smalltown', lon: 5, lat: 50, start_year: 1200, end_year: null, importance: 20, group: 0 },
      { qid: 6, label: 'Tinytown', lon: 6, lat: 50, start_year: 1300, end_year: null, importance: 10, group: 0 },
    ];
    const wikidata = createWikidata({ cacheDir: tempDir(), fetch: fakeFetch(db), minDelayMs: 0 });
    const cities = await loadCitySet({
      items,
      wikidata,
      pleiades: loadPleiades(pleiadesDir()),
      target: 3,
      chunk: 2,
      quantiles: [0.34, 0.67, 1],
    });
    expect(cities).toEqual([
      { id: 'Q220', qid: 'Q220', label: 'Rome', lon: 12.48, lat: 41.89, from: -752, start: -752, to: null, rank: 1, pleiades: '99', former: false },
      { id: 'Q406', qid: 'Q406', label: 'Byzantium', lon: 28.98, lat: 41.01, from: -1199, start: null, to: null, rank: 2, pleiades: '520985', former: false },
      { id: 'Q5', qid: 'Q5', label: 'Smalltown', lon: 5, lat: 50, from: 1200, start: 1200, to: null, rank: 3, pleiades: null, former: false },
    ]);
  });

  it('makes `from` earlier only by the Pleiades names that step 2 may use', async () => {
    const db = { Q406: raw('Q406', { p31: ['Q15661340'] }), Q33935: raw('Q33935', { p31: ['Q515'] }) };
    const pleiades = new Map([
      [
        '520985',
        {
          title: 'Byzantion',
          lon: 28.98,
          lat: 41.01,
          names: [
            { name: 'İstanbul', lang: 'tr', from: -1199, to: 2000 }, // modern language
            { name: 'Lygos', lang: '', from: -1299, to: -700 }, // untagged, not the title
            { name: 'Byzantion', lang: 'grc', from: -659, to: 329 },
          ],
        },
      ],
      ['799106375', { title: 'Tel Aviv', lon: 34.78, lat: 32.08, names: [{ name: 'Tel Aviv', lang: '', from: -3299, to: 2000 }] }],
    ]);
    const items = [
      { qid: 406, label: 'Byzantion', lon: 28.98, lat: 41.01, start_year: null, end_year: null, importance: 235, group: 0 },
      { qid: 33935, label: 'Tel Aviv', lon: 34.78, lat: 32.08, start_year: 1909, end_year: null, importance: 200, group: 0 },
    ];
    const wikidata = createWikidata({ cacheDir: tempDir(), fetch: fakeFetch(db), minDelayMs: 0 });
    const cities = await loadCitySet({ items, wikidata, pleiades, target: 2 });
    expect(cities.map((c) => [c.qid, c.from, c.pleiades, c.former])).toEqual([
      ['Q406', -659, '520985', true], // P31 ancient city: a former place
      ['Q33935', 1909, '799106375', false],
    ]);
    const checked = await loadCitySet({ items, wikidata, pleiades, target: 2, checkedFrom: new Map([['Q406', -400]]) });
    expect(checked[0].from).toBe(-659); // a tagged name still counts before the checked years
  });

  it('keeps municipalities and capitals with only a local class, rejects counties, and logs the rejected', async () => {
    const capital = (id) => ({ P36: [{ mainsnak: item(id), rank: 'normal' }] });
    const db = {
      // Classes: a local municipality class, a US-style county class that also reaches municipality,
      // a class that reaches nothing, and the country class.
      Q15284: raw('Q15284'),
      Q28575: raw('Q28575'),
      Q6256: raw('Q6256'),
      Qmun: raw('Qmun', { p279: ['Q15284'] }),
      Qcounty: raw('Qcounty', { p279: ['Q28575', 'Q15284'] }),
      Qodd: raw('Qodd'),
      Q29: raw('Q29', { p31: ['Q6256'], extra: capital('Q2807') }), // Spain → Madrid
      Q20: raw('Q20', { p31: ['Q6256'], extra: capital('Q585') }), // Norway → Oslo
      Q2807: raw('Q2807', { p31: ['Qmun'] }), // Madrid: only "municipality of Spain"
      Q585: raw('Q585', { p31: ['Qodd'] }), // Oslo: an odd class, more important than its country
      Q100: raw('Q100', { p31: ['Qcounty'] }),
      Q101: raw('Q101', { p31: ['Qodd'] }),
      Q102: raw('Q102', { p31: ['Qmun'] }),
    };
    const row = (qid, label, importance) => ({ qid, label, lon: qid, lat: 0, start_year: null, end_year: null, importance, group: 0 });
    const items = [
      row(585, 'Oslo', 400),
      row(29, 'Spain', 314),
      row(20, 'Norway', 312),
      row(2807, 'Madrid', 250),
      row(100, 'Harris County', 200),
      row(101, 'Oddville', 150),
      row(102, 'Smallmun', 10),
    ];
    const lines = [];
    const wikidata = createWikidata({ cacheDir: tempDir(), fetch: fakeFetch(db), minDelayMs: 0 });
    const cities = await loadCitySet({ items, wikidata, target: 10, chunk: 2, log: (l) => lines.push(l) });
    // Oslo comes before Norway (a later chunk) and is still taken; Madrid and Smallmun pass as
    // municipalities; the county and the odd class do not.
    expect(cities.map((c) => c.qid)).toEqual(['Q585', 'Q2807', 'Q102']);
    // Capitals stay also beyond the target.
    const few = await loadCitySet({ items, wikidata, target: 1, chunk: 2 });
    expect(few.map((c) => c.qid)).toEqual(['Q585', 'Q2807']);
    // `always` QIDs (the checked name table) are kept like capitals, without the class test.
    const kept = await loadCitySet({ items, wikidata, target: 1, chunk: 2, always: ['Q101'] });
    expect(kept.map((c) => c.qid)).toEqual(['Q585', 'Q2807', 'Q101']);
    const report = lines.slice(lines.findIndex((l) => l.startsWith('rejected:')));
    expect(report[0]).toMatch(/^rejected: \d+ candidates/);
    expect(report.join('\n')).toContain('150 Q101 Oddville [label Qodd]');
    expect(report.join('\n')).not.toContain('Spain'); // countries and large areas are not listed
    expect(report.join('\n')).not.toContain('Harris County');
  });
});
