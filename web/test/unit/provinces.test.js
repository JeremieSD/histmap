import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  GENERIC_WORDS,
  englishName,
  labelPoint,
  firstPart,
  groupUnits,
  localName,
  provinceLines,
  provinceTimeline,
  simplifyLine,
  stripGeneric,
  unitGroup,
} from '../../scripts/provinces/lib.mjs';
import { CURATED } from '../../scripts/cities/curated.mjs';
import { CAPITAL_CITIES, CURATED_EN, CURATED_PROVINCES } from '../../scripts/provinces/curated.mjs';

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

describe('fix round 1: name rules', () => {
  const lang = (id, code) => ({ id, claims: { P424: [code] } });
  const fx = new Map(
    [
      lang('L-ru', 'ru'), lang('L-ba', 'ba'), lang('L-uk', 'uk'), lang('L-be', 'be'), lang('L-bg', 'bg'),
      lang('L-sv', 'sv'), lang('L-fi', 'fi'), lang('L-lt', 'lt'), lang('L-lv', 'lv'), lang('L-el', 'el'),
      lang('L-sq', 'sq'), lang('L-ps', 'ps'), lang('L-uz', 'uz'), lang('L-ar', 'ar'), lang('L-ku', 'ku'),
      lang('L-sr', 'sr'), lang('L-zh', 'zh'), lang('L-ko', 'ko'), lang('L-ro', 'ro'), lang('L-mo', 'mo'),
      { id: 'S-ru', claims: { P37: ['L-ru', 'L-ba'] } },
      { id: 'S-uk', claims: { P37: ['L-uk'] } },
      { id: 'S-be', claims: { P37: ['L-be', 'L-ru'] } },
      { id: 'S-bg', claims: { P37: ['L-bg'] } },
      { id: 'S-sv', claims: { P37: ['L-sv'] } },
      { id: 'S-fi', claims: { P37: ['L-fi', 'L-sv'] } },
      { id: 'S-lt', claims: { P37: ['L-lt'] } },
      { id: 'S-lv', claims: { P37: ['L-lv'] } },
      { id: 'S-el', claims: { P37: ['L-el'] } },
      { id: 'S-sq', claims: { P37: ['L-sq'] } },
      { id: 'S-af', labels: { ps: 'افغانستان' }, claims: { P37: ['L-ps', 'L-uz'] } },
      { id: 'S-iq', labels: { ar: 'العراق' }, claims: { P37: ['L-ar', 'L-ku'] } },
      { id: 'S-sr', claims: { P37: ['L-sr'] } },
      { id: 'S-zh', claims: { P37: ['L-zh'] } },
      { id: 'S-ko', claims: { P37: ['L-ko'] } },
      { id: 'S-md', claims: { P37: ['L-ro', 'L-mo'] } },
      { id: 'C-stockholm', labels: { sv: 'Stockholm' } },
      { id: 'C-goteborg', labels: { sv: 'Göteborg' } },
      { id: 'C-vilnius', labels: { lt: 'Vilnius' } },
      { id: 'C-riga', labels: { lv: 'Rīga' } },
      { id: 'C-athina', labels: { el: 'Αθήνα' } },
      { id: 'C-lefkosia', labels: { el: 'Λευκωσία' } },
      { id: 'C-elbasan', labels: { sq: 'Elbasan' } },
    ].map((e) => [e.id, { labels: {}, ...e }]),
  );
  const fctx = { entities: fx };
  let n = 0;
  const name = (labels, state, claims = {}) => {
    const entity = { id: `P-${++n}`, labels, claims };
    fx.set(entity.id, entity);
    return localName(entity, state, fctx);
  };

  it('uses only official languages (P37) of the province, not languages used (P2936)', () => {
    // Chelyabinsk-like: Bashkir is a language used there, not an official one; Russian wins.
    expect(name({ ru: 'Челябинская область', ba: 'Силәбе өлкәһе' }, 'S-ru', { P2936: ['L-ba'] })).toBe('Chelyabinskaya oblast');
    // With Bashkir as an official language of the province it goes first.
    expect(name({ ru: 'Республика Башкортостан', ba: 'Башҡортостан Республикаһы' }, 'S-ru', { P37: ['L-ba', 'L-ru'] })).toBe('Bashqortostan');
  });

  it('gives null when the state first language does not romanize well (no minority-language fallback)', () => {
    expect(name({ ps: 'تخار ولايت', uz: 'Taxor viloyati' }, 'S-af')).toBeNull();
    expect(name({ ar: 'محافظة أربيل', ku: 'Parêzgeha Hewlêr' }, 'S-iq')).toBeNull();
    // Without a province label in the first language, the state's own label shows the script.
    expect(name({ uz: 'Hirot viloyati' }, 'S-af')).toBeNull();
  });

  it('prefers the Serbian Latin label', () => {
    expect(name({ sr: 'Нишавски управни округ', 'sr-el': 'Nišavski upravni okrug' }, 'S-sr')).toBe('Nisavski upravni okrug');
    expect(name({ sr: 'Београд', 'sr-el': 'Beograd' }, 'S-sr')).toBe('Beograd');
    expect(name({ sr: 'Београд', sh: 'Beograd' }, 'S-sr')).toBe('Beograd');
  });

  it('cuts Chinese county and Korean metropolitan suffixes', () => {
    expect(name({ zh: '新北县' }, 'S-zh')).toBe('Xinbei');
    expect(name({ zh: '臺北縣' }, 'S-zh')).toBe('Taibei');
    expect(name({ ko: '부산직할시' }, 'S-ko')).toBe('Busan');
    expect(name({ ko: '서울특별시' }, 'S-ko')).toBe('Seoul');
  });

  it('reads Moldovan (Cyrillic "mo" labels) as Romanian', () => {
    expect(name({ ro: 'Chișinău', mo: 'Кишинэу' }, 'S-md', { P37: ['L-mo'] })).toBe('Chisinau');
  });

  it('keeps the full label for adjectival names (ru, uk, be, bg)', () => {
    expect(name({ ru: 'Московская область' }, 'S-ru')).toBe('Moskovskaya oblast');
    expect(name({ ru: 'Краснодарский край' }, 'S-ru')).toBe('Krasnodarskiy kray');
    expect(name({ ru: 'Республика Татарстан' }, 'S-ru')).toBe('Tatarstan');
    expect(name({ uk: 'Львівська область' }, 'S-uk')).toBe('Lvivska oblast');
    expect(name({ be: 'Мінская вобласць' }, 'S-be')).toBe('Minskaya voblasts');
    expect(name({ bg: 'Софийска област' }, 'S-bg')).toBe('Sofiyska oblast');
    expect(name({ bg: 'Област Пловдив' }, 'S-bg')).toBe('Plovdiv');
  });

  it('gives a genitive name in its nominative: native label, capital city, else the full label', () => {
    // (a) a nominative native label
    expect(name({ fi: 'Uudenmaan maakunta' }, 'S-fi', { P1705: [{ text: 'Uusimaa', language: 'fi' }] })).toBe('Uusimaa');
    // (b) the capital city when the stems match
    expect(name({ sv: 'Stockholms län' }, 'S-sv', { P36: ['C-stockholm'] })).toBe('Stockholm');
    expect(name({ lt: 'Vilniaus apskritis' }, 'S-lt', { P36: ['C-vilnius'] })).toBe('Vilnius');
    expect(name({ lv: 'Rīgas reģions' }, 'S-lv', { P36: ['C-riga'] })).toBe('Riga');
    expect(name({ el: 'Επαρχία Λευκωσίας' }, 'S-el', { P36: ['C-lefkosia'] })).toBe('Lefkosia');
    expect(name({ sq: 'Qarku i Elbasanit' }, 'S-sq', { P36: ['C-elbasan'] })).toBe('Elbasan');
    // (b2) Swedish: the name without its genitive -s (fix round 1 of Task 8)
    expect(name({ sv: 'Västra Götalands län' }, 'S-sv', { P36: ['C-goteborg'] })).toBe('Vastra Gotaland');
    expect(name({ sv: 'Norrbottens län' }, 'S-sv', { P36: ['C-goteborg'] })).toBe('Norrbotten');
    // (c) else the full label
    expect(name({ el: 'Περιφέρεια Αττικής' }, 'S-el', { P36: ['C-athina'] })).toBe('Perifereia Attikis');
    // A name that only ends like a genitive but had no generic word stays.
    expect(name({ sv: 'Västernorrlands' }, 'S-sv')).toBe('Vasternorrlands');
  });
});

describe('fix round 1: generic words', () => {
  it('drops the African, Kurdish, Cypriot, Belarusian, Central Asian and other generic words', () => {
    expect(stripGeneric('Mkoa wa Dodoma')).toBe('Dodoma');
    expect(stripGeneric('Wilaya ya Dodoma')).toBe('Dodoma');
    expect(stripGeneric('Raionul Cahul')).toBe('Cahul');
    expect(stripGeneric('Provense ya Gauteng')).toBe('Gauteng');
    expect(stripGeneric('IProvense ya Gauteng')).toBe('Gauteng');
    expect(stripGeneric('Yankin Kano')).toBe('Kano');
    expect(stripGeneric("Intara y'Amajyepfo")).toBe('Amajyepfo');
    expect(stripGeneric('Eparchia Lefkosias')).toBe('Lefkosias');
    expect(stripGeneric('Minskaya voblasts')).toBe('Minskaya');
    expect(stripGeneric('Chuy oblusu')).toBe('Chuy');
    expect(stripGeneric('Ahal welayaty')).toBe('Ahal');
    expect(stripGeneric('Faritra Analamanga')).toBe('Analamanga');
    expect(stripGeneric('Parezgeha Hewler')).toBe('Hewler');
    expect(stripGeneric('Couva-Tabaquite-Talparo Regional Corporation')).toBe('Couva-Tabaquite-Talparo');
    expect(stripGeneric('Nisavski upravni okrug')).toBe('Nisavski');
    expect(stripGeneric('Pomurska statisticna regija')).toBe('Pomurska');
    expect(stripGeneric('Polog Statistical Region')).toBe('Polog');
  });
});

describe('fix round 1: data rules', () => {
  it('links the modern areas with wrong Cliopatria QIDs to the right states', () => {
    const hb = JSON.parse(readFileSync(new URL('../../scripts/borders/hb-qids.json', import.meta.url), 'utf8'));
    expect(hb).toMatchObject({ Guinea: 'Q1006', 'Republic of China': 'Q865', 'Republic of Korea': 'Q884', 'Republic of the Congo': 'Q971' });
  });

  it('names New Zealand and South Africa provinces in English', () => {
    expect(rules.stateLanguages).toMatchObject({ Q664: ['en'], Q258: ['en'], Q30: ['en'] });
  });

  it('merges Slovenia into 12 statistical regions, Malta into 6, North Macedonia into 8', () => {
    const svn = ['Pomurska', 'Podravska', 'Savinjska', 'Spodnjeposavska', 'Jugovzhodna Slovenija', 'Notranjsko-kraška', 'Obalno-kraška', 'Gorenjska', 'Goriška', 'Koroška', 'Osrednjeslovenska', 'Zasavska'];
    expect(new Set(svn.map((region, i) => unitGroup(unit({ adm0_a3: 'SVN', region }, i), rules).key)).size).toBe(12);
    const mlt = ['Southern Harbour', 'Northern Harbour', 'Northern', 'Western', 'South Eastern', 'Gozo and Comino'];
    expect(new Set(mlt.map((region_sub, i) => unitGroup(unit({ adm0_a3: 'MLT', region_sub }, i), rules).key)).size).toBe(6);
    const mkd = [
      ...['Southwestern', 'Polog', 'Southeastern', 'Vardar', 'Pelagonia', 'Skopje', 'Greater Skopje', 'Northeastern', 'Eastern'].map((region) => ({ region })),
      ...['Skopje', 'Tetovo', 'Strumitsa', 'Mogila', 'Rosoman', 'Zrnovci', 'Staro Nagoričane', 'Oslomej'].map((name) => ({ name, region: null })),
    ];
    const groups = mkd.map((p, i) => unitGroup(unit({ adm0_a3: 'MKD', ...p }, i), rules));
    expect(groups.every((g) => g.merged)).toBe(true);
    expect(new Set(groups.map((g) => g.key)).size).toBe(8);
    expect(unitGroup(unit({ adm0_a3: 'MKD', region: 'Greater Skopje' }), rules).key).toBe('MKD:Skopje');
  });
});

describe('fix round 1: geometry', () => {
  const square = (x) => [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]];
  it('drops the seams between the units of one merged province', () => {
    const groups = new Map([
      ['AAA:Q1', { key: 'AAA:Q1', adm0: 'AAA', polygons: [square(0), square(1)] }], // two units, seam at x = 1
      ['AAA:Q2', { key: 'AAA:Q2', adm0: 'AAA', polygons: [square(2)] }],
    ]);
    const fc = provinceLines(groups, 0);
    const xs = fc.features.flatMap((f) => f.geometry.coordinates.flat().map((c) => c[0]));
    expect(xs.length).toBeGreaterThan(0);
    expect(xs.every((x) => x === 2)).toBe(true);
  });

  it('puts the label point inside a polygon with a hole, not in the hole', () => {
    const outer = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
    const hole = [[2, 2], [2, 8], [8, 8], [8, 2], [2, 2]];
    const p = labelPoint([[outer, hole]]);
    expect(p.lon > 2 && p.lon < 8 && p.lat > 2 && p.lat < 8).toBe(false);
    expect(p.lon > 0 && p.lon < 10 && p.lat > 0 && p.lat < 10).toBe(true);
    expect(p.area).toBeGreaterThan(0);
  });
});

describe('sample output', () => {
  const sample = JSON.parse(readFileSync(new URL('../../public/sample/provinces.json', import.meta.url), 'utf8'));
  it('has only plain-letter names', () => {
    expect(sample.length).toBeGreaterThan(500);
    for (const p of sample) {
      expect(p.id).toMatch(/^Q\d+$/);
      if (p.en !== null) expect(p.en, p.id).toMatch(/^[A-Za-z' -]+$/);
      for (const n of p.names) if (n.name !== null) expect(n.name, p.id).toMatch(/^[A-Z][A-Za-z' -]*$/);
    }
  });
});

describe('Task 5: curated province names', () => {
  const needed = JSON.parse(readFileSync(new URL('../../scripts/provinces/curated/needed.json', import.meta.url), 'utf8'));
  const YEARS = Array.from({ length: 27 }, (_, i) => 2000 + i); // the today era: 2000-2026
  const covers = (n, year) => (n.from ?? -Infinity) <= year && year <= (n.to ?? Infinity);
  const nameIn = (names, year) => names.filter((n) => covers(n, year));

  it('names every province that the build listed, in every year from 2000 to 2026', () => {
    const qids = Object.values(needed).flat();
    expect(qids.length).toBe(684);
    for (const qid of qids) {
      const names = CURATED_PROVINCES[qid];
      expect(names, qid).toBeDefined();
      for (const year of YEARS) expect(nameIn(names, year), `${qid} ${year}`).toHaveLength(1);
    }
  });

  it('has plain-letter names in ranges that do not overlap, within 2000-2026', () => {
    for (const [qid, names] of Object.entries(CURATED_PROVINCES)) {
      for (const n of names) {
        expect(n.name, qid).toMatch(/^[A-Z][A-Za-z' -]*$/);
        if (n.from !== null) expect(n.from, qid).toBeGreaterThanOrEqual(2000);
        if (n.to !== null) expect(n.to, qid).toBeLessThanOrEqual(2026);
        if (n.from !== null && n.to !== null) expect(n.from, qid).toBeLessThanOrEqual(n.to);
      }
      for (const year of YEARS) expect(nameIn(names, year).length, `${qid} ${year}`).toBeLessThanOrEqual(1);
    }
  });

  it('agrees with the city table for a province named after its capital, and for a city province', () => {
    const cities = new Map(CURATED.map((c) => [c.qid, c.names]));
    const pairs = [
      ...Object.entries(CAPITAL_CITIES),
      // Mexico City is the federal entity with its own name (see the fix-round test below)
      ...Object.keys(CURATED_PROVINCES).filter((qid) => cities.has(qid) && qid !== 'Q1489').map((qid) => [qid, qid]),
    ];
    expect(pairs.length).toBeGreaterThan(80);
    let compared = 0;
    for (const [qid, city] of pairs) {
      expect(cities.has(city), `${qid}: city ${city} is not in the city table`).toBe(true);
      for (const year of YEARS) {
        const c = nameIn(cities.get(city), year)[0];
        const p = nameIn(CURATED_PROVINCES[qid], year)[0];
        if (!c?.name || !p) continue;
        expect(p.name, `${qid} ${year}`).toBe(c.name);
        compared += 1;
      }
    }
    expect(compared).toBeGreaterThan(2000);
  });

  it('follows the rulings for the leftover Latin-script names', () => {
    const name = (qid) => CURATED_PROVINCES[qid].map((n) => n.name).join('/');
    expect(name('Q9337')).toBe('Vlaanderen');
    expect(name('Q231')).toBe('Wallonie');
    expect(name('Q202904')).toBe('Sofiyska oblast');
    expect(name('Q16355759')).toBe('Vidzeme');
    expect(name('Q59147')).toBe('Lefkosia');
    expect(name('Q17269')).toBe('Xizang');
    expect(name('Q181557')).toBe('Kaohsiung');
    expect(name('Q223643')).toBe('Al-Janub');
    expect(name('Q388960')).toBe('Shushi/Susa');
  });

  it('names India and Pakistan in English, and fixes the Lachin unit that has the QID of Lankaran', () => {
    expect(rules.stateLanguages.Q668).toEqual(['en']);
    expect(rules.stateLanguages.Q843).toEqual(['en']);
    expect(rules.unitQids['AZE-1735']).toBe('Q301832');
  });
});

describe('Task 5 fix round 1', () => {
  const YEARS = Array.from({ length: 27 }, (_, i) => 2000 + i);
  const covers = (n, year) => (n.from ?? -Infinity) <= year && year <= (n.to ?? Infinity);
  const at = (names, year) => names.find((n) => covers(n, year))?.name ?? null;

  it('keeps a capitalised article that starts the name after a generic word', () => {
    expect(stripGeneric('Departamento de La Paz')).toBe('La Paz');
    expect(stripGeneric('Provincia de La Rioja')).toBe('La Rioja');
    expect(stripGeneric('Provincia de La Pampa')).toBe('La Pampa');
    expect(stripGeneric('Departamento de La Libertad')).toBe('La Libertad');
    expect(stripGeneric('Estado La Guaira')).toBe('La Guaira');
    // a lower-case article is a connector; a name without an article stays as it is
    expect(stripGeneric('Region de la Araucania')).toBe('Araucania');
    expect(stripGeneric('Departamento del Guaira')).toBe('Guaira');
  });

  // capitals.json: every province of the full build whose capital (P36), or the province itself, is in the
  // city table, with its names (written by the full build). A province named after its capital (the same
  // QID, or the same English name) has the city's checked name in every year where both have one.
  const capitals = JSON.parse(readFileSync(new URL('../../scripts/provinces/capitals.json', import.meta.url), 'utf8'));
  // Kept on purpose: an adjectival or genitive full label with its generic word ("Lvivska oblast", "Opolskie",
  // "Vastmanlands lan"; an oblast and its capital are different places), and these own names.
  const ADJECTIVAL = /( oblast| voblasts| kray| okrug| region| lan|-grad|skie|kie|cky|ky|ska|cka|ski)$/;
  const OWN_NAMES = {
    Q61: 'District of Columbia: "Washington DC"; Washington is also the state',
    Q192811: 'Tel Aviv District: its own name is Tel Aviv; the city is Tel Aviv-Yafo',
    Q128186: 'Saitama Prefecture: named before Saitama city existed (Urawa to 2000)',
    Q1489: 'Mexico City: the federal entity (Distrito Federal, Ciudad de Mexico); Mexico is also the state',
  };
  const norm = (s) => (s ?? '').toLowerCase().replace(/[^a-z]/g, '');

  it('agrees with the city table for every province named after its capital in the full build', () => {
    const cities = new Map(CURATED.map((c) => [c.qid, c.names]));
    expect(Object.keys(capitals).length).toBeGreaterThan(700);
    let compared = 0;
    for (const [qid, v] of Object.entries(capitals)) {
      if (qid !== v.city && norm(v.en) !== norm(v.cityEn)) continue;
      if (OWN_NAMES[qid]) continue;
      expect(cities.has(v.city), qid).toBe(true);
      for (const year of YEARS) {
        const city = at(cities.get(v.city), year);
        const name = at(v.names, year);
        if (!city || !name || ADJECTIVAL.test(name)) continue;
        expect(`${qid} ${year} ${name}`).toBe(`${qid} ${year} ${city}`);
        compared += 1;
      }
    }
    expect(compared).toBeGreaterThan(5000);
  });

  it('names the provinces of the review', () => {
    const name = (qid) => CURATED_PROVINCES[qid].map((n) => (n.from ? `${n.from}:` : '') + n.name).join('/');
    expect(name('Q109348')).toBe('Pyongan-bukto');
    expect(name('Q41416')).toBe('Kangwon');
    expect(name('Q41157')).toBe('Jeollabuk/2024:Jeonbuk');
    expect(name('Q47974')).toBe('Shaanxi');
    expect(name('Q14773')).toBe('Macau');
    expect(name('Q213272')).toBe('Dornogovi');
    expect(name('Q201647')).toBe('Akna/2020:Agdam');
    expect(name('Q665514')).toBe('Sahel/2025:Liptako');
    expect(name('Q487089')).toBe("Farg'ona");
    expect(name('Q484245')).toBe("Qoraqalpog'iston");
    expect(name('Q1106416')).toBe('Ash-Sharqiya/2011:Janub ash-Sharqiya');
    expect(name('Q244898')).toBe('Taipei/2010:Xinbei');
    expect(name('Q48233')).toBe('Wadi al-Haya');
    expect(name('Q478278')).toBe('Zlatiborski okrug');
    expect(name('Q743691')).toBe('Vardarski region');
    expect(name('Q191061')).toBe('Hrodzenskaya voblasts');
    expect(rules.unitQids['VNM-451']).toBe('Q36404');
    expect(rules.unitQids['SRB-832']).toBe('Q867816');
  });

  it('gives Burkina Faso the old region names before 2025 and the new ones from 2025', () => {
    const regions = ['Q515655', 'Q527093', 'Q850043', 'Q543006', 'Q850064', 'Q850075', 'Q853405', 'Q850088', 'Q845303', 'Q502320', 'Q862606', 'Q665514', 'Q429149'];
    for (const q of regions) {
      const names = CURATED_PROVINCES[q];
      expect(names, q).toHaveLength(2);
      expect(names[1].from, q).toBe(2025);
      expect(at(names, 2024), q).not.toBe(at(names, 2025));
    }
  });
});


describe('Task 8: name polish', () => {
  const name = (qid) => CURATED_PROVINCES[qid].map((n) => n.name).join('/');

  it('names the Greek regions in the nominative, without "Perifereia"', () => {
    const greek = {
      Q17152: 'Kentriki Makedonia', Q165408: 'Dytiki Makedonia', Q171314: 'Anatoliki Makedonia kai Thraki',
      Q166919: 'Thessalia', Q180484: 'Ipeiros', Q1147674: 'Ionia Nisia', Q170291: 'Dytiki Ellada',
      Q199580: 'Sterea Ellada', Q758056: 'Attiki', Q202484: 'Peloponnisos', Q173620: 'Voreio Aigaio',
      Q173616: 'Notio Aigaio', Q34374: 'Kriti',
    };
    for (const [qid, n] of Object.entries(greek)) expect(name(qid), qid).toBe(n);
  });

  it('has no name in the full build that starts with "Perifereia"', () => {
    const full = new URL('../../public/data/provinces.json', import.meta.url);
    let provinces;
    try {
      provinces = JSON.parse(readFileSync(full, 'utf8'));
    } catch {
      return; // the full build is not in git
    }
    const bad = provinces.flatMap((p) => p.names.map((n) => n.name)).filter((n) => /^Perifereia/.test(n));
    expect(bad).toEqual([]);
  });

  it('gives Tirana its own province: Natural Earth names both units "Durres"', () => {
    expect(rules.unitQids['ALB-1529']).toBe('Q229892');
    expect(rules.unitQids['ALB-1494']).toBe('Q192853');
    expect(name('Q229892')).toBe('Tirana');
  });

  it('drops the quarters, community development councils and economic prefectures', () => {
    expect(stripGeneric('Gros Islet Quarter')).toBe('Gros Islet');
    expect(stripGeneric('South West Community Development Council')).toBe('South West');
    expect(stripGeneric('Nana-Grebizi Economic Prefecture')).toBe('Nana-Grebizi');
  });

  it('gives proper English names: the curated ones, and an adjective keeps its generic word', () => {
    expect(CURATED_EN).toMatchObject({ Q9337: 'Flanders', Q231: 'Wallonia', Q240: 'Brussels', Q1415305: 'Southwest' });
    for (const en of Object.values(CURATED_EN)) expect(en).toMatch(/^[A-Z][A-Za-z' -]*$/);
    expect(englishName('Silesian Voivodeship')).toBe('Silesian Voivodeship');
    expect(englishName('South Bohemian Region')).toBe('South Bohemian Region');
    expect(englishName('Jewish Autonomous Oblast')).toBe('Jewish Autonomous Oblast');
    expect(englishName('Fujian Province')).toBe('Fujian');
    expect(englishName('Bolu Province')).toBe('Bolu');
    expect(englishName('Bavaria')).toBe('Bavaria');
    expect(englishName('')).toBe(null);
    // Direction words only, ending in an adjective: the generic word stays (fix round 1 of Task 8)
    expect(englishName('Southern Province')).toBe('Southern Province');
    expect(englishName('North-Western Province')).toBe('North-Western Province');
    expect(englishName('Central Province')).toBe('Central Province');
    expect(englishName('Southern District')).toBe('Southern District');
    expect(englishName('North East Community Development Council')).toBe('North East');
    expect(englishName('Eastern Cape')).toBe('Eastern Cape');
    expect(englishName('Upper East Region')).toBe('Upper East');
  });

  it('has no bare adjective as an English name in the sample', () => {
    const sample = JSON.parse(readFileSync(new URL('../../public/sample/provinces.json', import.meta.url), 'utf8'));
    const byId = new Map(sample.map((p) => [p.id, p.en]));
    expect(byId.get('Q9337')).toBe('Flanders');
    expect(byId.get('Q240')).toBe('Brussels');
    const bare = sample.map((p) => p.en).filter((en) => en && /^[A-Za-z-]+(ish|ian)$/.test(en) && en.length >= 7);
    expect(bare).toEqual([]);
  });
});
