import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  GENERIC_WORDS,
  firstPart,
  groupUnits,
  localName,
  provinceLines,
  provinceTimeline,
  simplifyLine,
  stripGeneric,
  unitGroup,
} from '../../scripts/provinces/lib.mjs';
import { CURATED_PROVINCES } from '../../scripts/provinces/curated.mjs';

const rules = JSON.parse(readFileSync(new URL('../../scripts/provinces/merge.json', import.meta.url), 'utf8'));

// The 22 metropolitan régions of before 2016, as Natural Earth admin-1 writes them in `region`.
const OLD_FRENCH_REGIONS = [
  'Alsace', 'Aquitaine', 'Auvergne', 'Basse-Normandie', 'Bourgogne', 'Bretagne', 'Centre', 'Champagne-Ardenne',
  'Corse', 'Franche-Comté', 'Haute-Normandie', 'Île-de-France', 'Languedoc-Roussillon', 'Limousin', 'Lorraine',
  'Midi-Pyrénées', 'Nord-Pas-de-Calais', 'Pays de la Loire', 'Picardie', 'Poitou-Charentes',
  "Provence-Alpes-Côte-d'Azur", 'Rhône-Alpes',
];

const unit = (props, i = 0) => ({ adm1_code: `X-${i}`, ne_id: i, name: `Unit ${i}`, wikidataid: `Q${9000 + i}`, ...props });

describe('merge rule', () => {
  it('merges the French départements into the 13 metropolitan régions', () => {
    const groups = new Set(OLD_FRENCH_REGIONS.map((region, i) => unitGroup(unit({ adm0_a3: 'FRA', region }, i), rules).key));
    expect(groups.size).toBe(13);
    const grandEst = ['Alsace', 'Lorraine', 'Champagne-Ardenne'].map((region) => unitGroup(unit({ adm0_a3: 'FRA', region }), rules));
    expect(new Set(grandEst.map((g) => g.key)).size).toBe(1);
    expect(grandEst[0].qid).toBe('Q18677983');
  });

  it('merges the British units into the 4 nations', () => {
    const units = ['England', 'England', 'Scotland', 'Wales', 'Northern Ireland', 'Wales'].map((geonunit, i) => unit({ adm0_a3: 'GBR', geonunit }, i));
    const groups = groupUnits(units.map((properties) => ({ properties })), rules);
    expect(groups.size).toBe(4);
    expect([...groups.values()].map((g) => g.qid).sort()).toEqual(['Q21', 'Q22', 'Q25', 'Q26']);
  });

  it('keeps a unit of a country without a rule as its own province, keyed by country and QID', () => {
    const a = unitGroup(unit({ adm0_a3: 'TUR', wikidataid: 'Q483173' }, 1), rules);
    expect(a).toMatchObject({ key: 'TUR:Q483173', qid: 'Q483173', adm0: 'TUR' });
    // The same (wrong) QID in two countries gives two provinces.
    expect(unitGroup(unit({ adm0_a3: 'MNE', wikidataid: 'Q483173' }, 2), rules).key).not.toBe(a.key);
    // No QID: its own group without a QID (lines only).
    expect(unitGroup(unit({ adm0_a3: 'KOS', wikidataid: null }, 3), rules)).toMatchObject({ key: 'KOS:ne3', qid: null });
  });

  it('fixes a wrong unit QID and names a unit that the field puts in a wrong group', () => {
    expect(unitGroup(unit({ adm0_a3: 'UKR', adm1_code: 'UKR-321', wikidataid: 'Q1899' }), rules).qid).toBe('Q170036');
    expect(unitGroup(unit({ adm0_a3: 'HUN', name: 'Budapest', region_sub: 'Pest' }), rules).qid).toBe('Q1781');
    expect(unitGroup(unit({ adm0_a3: 'HUN', name: 'Érd', region_sub: 'Pest' }), rules).qid).toBe('Q188612');
  });

  it('has a QID for every group value of every rule', () => {
    for (const [adm0, rule] of Object.entries(rules.merge)) {
      const groups = new Set([...Object.values(rule.map ?? {}), ...Object.values(rule.byName ?? {})]);
      for (const g of groups) expect(rule.qids[g], `${adm0} ${g}`).toMatch(/^Q\d+$/);
    }
  });
});

describe('stripGeneric', () => {
  it('drops generic words at the start or end', () => {
    expect(stripGeneric('Oblast Sofiya')).toBe('Sofiya');
    expect(stripGeneric('Bolu Province')).toBe('Bolu');
    expect(stripGeneric('Bolu ili')).toBe('Bolu');
    expect(stripGeneric('Lagos State')).toBe('Lagos');
    expect(stripGeneric('wojewodztwo mazowieckie')).toBe('Mazowieckie');
    expect(stripGeneric('Moskovskaya oblast')).toBe('Moskovskaya');
    expect(stripGeneric('Region de Murcia')).toBe('Murcia');
    expect(stripGeneric('Comunidad de Madrid')).toBe('Madrid');
    expect(stripGeneric('Provincia di Roma')).toBe('Roma');
    expect(stripGeneric('Land Salzburg')).toBe('Salzburg');
    expect(stripGeneric('Judetul Cluj')).toBe('Cluj');
    expect(stripGeneric('Muhafazat Halab')).toBe('Halab');
    expect(stripGeneric('Adana vilayeti')).toBe('Adana');
  });

  it('keeps proper names and never empties a name', () => {
    expect(stripGeneric('Bayern')).toBe('Bayern');
    expect(stripGeneric('Free State')).toBe('Free State');
    expect(stripGeneric('Republika Srpska')).toBe('Republika Srpska');
    expect(stripGeneric('Distrito Federal')).toBe('Distrito Federal');
    expect(stripGeneric('Comunidad Valenciana')).toBe('Comunidad Valenciana');
    expect(stripGeneric('Region')).toBe('Region');
    expect(stripGeneric('Saarland')).toBe('Saarland');
    expect(stripGeneric('Ciudad de Mexico')).toBe('Ciudad de Mexico');
  });

  it('takes the first form of a label with several', () => {
    expect(firstPart('Trentino-Alto Adige/Südtirol')).toBe('Trentino-Alto Adige');
    expect(firstPart('Ханты-Мансийский автономный округ — Югра')).toBe('Ханты-Мансийский автономный округ');
    expect(firstPart('Nord-Pas-de-Calais')).toBe('Nord-Pas-de-Calais');
  });

  it('lists the generic words of the spec', () => {
    for (const w of ['province', 'oblast', 'region', 'county', 'governorate', 'state', 'prefecture', 'voivodeship', 'department', 'autonomous community', 'land', 'il', 'vilayeti', 'muhafazat']) {
      expect(GENERIC_WORDS).toContain(w);
    }
  });
});

// Fixture Wikidata: states with official languages and provinces with labels.
const entities = new Map(
  [
    { id: 'Q219', claims: { P37: ['Q7918'] } }, // Bulgaria: Bulgarian
    { id: 'Q43', claims: { P37: ['Q256'] } }, // Turkey: Turkish
    { id: 'Q183', claims: { P37: ['Q188'] } }, // Germany: German
    { id: 'Q212', claims: { P37: ['Q8798'] } }, // Ukraine: Ukrainian
    { id: 'Q159', claims: { P37: ['Q7737'] } }, // Russia: Russian
    { id: 'Q39', claims: { P37: ['Q188', 'Q150', 'Q652'] } }, // Switzerland: German, French, Italian
    { id: 'Q79', claims: { P37: ['Q13955'] } }, // Egypt: Arabic
    { id: 'Q148', claims: { P37: ['Q7850'] } }, // China: Chinese
    { id: 'Q7918', claims: { P424: ['bg'] } },
    { id: 'Q256', claims: { P424: ['tr'] } },
    { id: 'Q188', claims: { P424: ['de'] } },
    { id: 'Q8798', claims: { P424: ['uk'] } },
    { id: 'Q7737', claims: { P424: ['ru'] } },
    { id: 'Q150', claims: { P424: ['fr'] } },
    { id: 'Q652', claims: { P424: ['it'] } },
    { id: 'Q13955', claims: { P424: ['ar'] } },
    { id: 'Q7850', claims: { P424: ['zh'] } },
    { id: 'Q1', labels: { en: 'Sofia Province', bg: 'Област София' }, claims: { P17: ['Q219'] } },
    { id: 'Q2', labels: { en: 'Bolu Province', tr: 'Bolu ili' }, claims: { P17: ['Q43'] } },
    { id: 'Q980', labels: { en: 'Bavaria', de: 'Bayern' }, claims: { P17: ['Q183'] } },
    // A Crimea-like province: Ukrainian until 2014, then Russian.
    { id: 'Q3', labels: { en: 'North Oblast', uk: 'Північна область', ru: 'Северная область' }, claims: { P17: ['Q212'] } },
    // Ticino: German is Switzerland's first language, but the native label is Italian.
    { id: 'Q12724', labels: { en: 'Ticino', de: 'Tessin', it: 'Ticino' }, claims: { P17: ['Q39'], P1705: [{ text: 'Ticino', language: 'it' }] } },
    { id: 'Q31', claims: { P37: ['Q7411', 'Q150', 'Q188'] } }, // Belgium: Dutch, French, German
    { id: 'Q7411', claims: { P424: ['nl'] } },
    { id: 'Q30', claims: { P37: ['Q33569', 'Q1321'] } }, // United States: Hawaiian, Spanish (no English)
    { id: 'Q33569', claims: { P424: ['haw'] } },
    { id: 'Q1321', claims: { P424: ['es'] } },
    { id: 'Q231', labels: { en: 'Wallonia', nl: 'Waals Gewest', fr: 'Wallonie' }, claims: { P17: ['Q31'], P37: ['Q150', 'Q188'] } },
    { id: 'Q1439', labels: { en: 'Texas', haw: 'Kekeka', es: 'Texas' }, claims: { P17: ['Q30'] } },
    { id: 'Q4', labels: { en: 'Cairo Governorate', ar: 'محافظة القاهرة' }, claims: { P17: ['Q79'] } },
    { id: 'Q15175', labels: { en: 'Guangdong', zh: '广东省' }, claims: { P17: ['Q148'] } },
    { id: 'Q57251', labels: { en: 'Guangxi', zh: '广西壮族自治区' }, claims: { P17: ['Q148'] } },
  ].map((e) => [e.id, { labels: {}, ...e }]),
);
const ctx = { entities };

describe('localName', () => {
  it('takes the label in the language of the state, in plain letters and without generic words', () => {
    expect(localName(entities.get('Q1'), 'Q219', ctx)).toBe('Sofiya');
    expect(localName(entities.get('Q2'), 'Q43', ctx)).toBe('Bolu');
    expect(localName(entities.get('Q980'), 'Q183', ctx)).toBe('Bayern');
  });

  it('prefers the language of a native label among the state languages', () => {
    expect(localName(entities.get('Q12724'), 'Q39', ctx)).toBe('Ticino');
  });

  it("puts the province's own official languages first", () => {
    expect(localName(entities.get('Q231'), 'Q31', ctx)).toBe('Wallonie');
  });

  it('uses the checked state language override', () => {
    expect(localName(entities.get('Q1439'), 'Q30', ctx)).toBe('Kekeka');
    expect(localName(entities.get('Q1439'), 'Q30', { ...ctx, stateLanguages: { Q30: ['en'] } })).toBe('Texas');
  });

  it('drops the Chinese suffixes for province and autonomous region', () => {
    expect(localName(entities.get('Q15175'), 'Q148', ctx)).toBe('Guangdong');
    expect(localName(entities.get('Q57251'), 'Q148', ctx)).toBe('Guangxi');
  });

  it('uses the "mul" label for a language without its own label', () => {
    const entity = { labels: { mul: 'Davao del Norte', fr: 'Davao du Nord' }, claims: {} };
    expect(localName(entity, 'Q43', ctx)).toBe('Davao del Norte');
  });

  it('gives null for a script that does not romanize well (a curated name is needed)', () => {
    expect(localName(entities.get('Q4'), 'Q79', ctx)).toBeNull();
  });
});

describe('provinceTimeline', () => {
  const years = [2000, 2006, 2010, 2014, 2024];
  it('switches the name with the controlling state', () => {
    const controlAt = (p, year) => (year >= 2014 ? 'Q159' : 'Q212');
    expect(provinceTimeline({ qid: 'Q3' }, years, { entities, controlAt })).toEqual([
      { from: 2000, to: 2013, name: 'Pivnichna' },
      { from: 2014, to: null, name: 'Severnaya' },
    ]);
  });

  it('uses the country (P17) where no state holds the label point, and the curated table first', () => {
    const controlAt = () => null;
    expect(provinceTimeline({ qid: 'Q2' }, years, { entities, controlAt })).toEqual([{ from: 2000, to: null, name: 'Bolu' }]);
    const curated = new Map([['Q4', [{ from: null, to: null, name: 'Al-Qahira' }]]]);
    expect(provinceTimeline({ qid: 'Q4' }, years, { entities, controlAt, curated })).toEqual([{ from: 2000, to: null, name: 'Al-Qahira' }]);
    expect(provinceTimeline({ qid: 'Q4' }, years, { entities, controlAt })).toEqual([{ from: 2000, to: null, name: null }]);
  });
});

describe('province lines', () => {
  // Two squares of one country and one of another, side by side: x 0-1 (A), 1-2 (B), 2-3 (C, other country).
  const square = (x) => [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]];
  const groups = new Map([
    ['AAA:Q1', { key: 'AAA:Q1', adm0: 'AAA', polygons: [square(0)] }],
    ['AAA:Q2', { key: 'AAA:Q2', adm0: 'AAA', polygons: [square(1)] }],
    ['BBB:Q3', { key: 'BBB:Q3', adm0: 'BBB', polygons: [square(2)] }],
  ]);
  it('draws only the lines between provinces of the same country', () => {
    const fc = provinceLines(groups, 0);
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].properties).toEqual({ c: 'AAA' });
    expect(fc.features[0].geometry.coordinates).toHaveLength(1);
    const xs = fc.features[0].geometry.coordinates[0].map((c) => c[0]);
    expect(xs.every((x) => x === 1)).toBe(true);
  });

  it('simplifies a line but keeps its end points', () => {
    const line = [[0, 0], [1, 0.0001], [2, 0], [3, 1]];
    expect(simplifyLine(line, 0.01)).toEqual([[0, 0], [2, 0], [3, 1]]);
  });
});

describe('curated table', () => {
  it('is keyed by QID with plain-letter names', () => {
    for (const [qid, names] of Object.entries(CURATED_PROVINCES)) {
      expect(qid).toMatch(/^Q\d+$/);
      for (const n of names) expect(n.name).toMatch(/^[A-Za-z' -]+$/);
    }
  });
});
