import { describe, expect, it } from 'vitest';
import {
  acceptedName,
  controlLookup,
  controllersIn,
  languagesOf,
  nameFor,
  plainLetters,
  pleiadesForms,
  resolveName,
  shadowed,
  timeline,
} from '../../scripts/cities/names.mjs';

// Fixture Wikidata: polities with official languages (P37) or languages used (P2936), language items
// with their Wikimedia code (P424) or ISO 639-1 code (P218), and cities with labels and a country (P17).
const entities = new Map(
  [
    { id: 'Q12560', claims: { P37: ['Q36730'] } }, // Ottoman Empire: Ottoman Turkish (Arabic script)
    { id: 'Q43', claims: { P37: ['Q256'] } }, // Turkey: Turkish
    { id: 'Q12544', claims: { P37: ['Q35497', 'Q397'] } }, // Byzantine Empire: Greek, Latin
    { id: 'Q2277', claims: { P2936: ['Q397'] } }, // Roman Empire: Latin (language used)
    { id: 'Q34266', claims: { P37: ['Q7737'] } }, // Russian Empire: Russian
    { id: 'Q148', claims: { P37: ['Q7850'] } }, // China: Chinese
    { id: 'Q17', claims: { P37: ['Q5287'] } }, // Japan: Japanese
    { id: 'Q36', claims: { P37: ['Q809'] } }, // Poland: Polish
    { id: 'Q171150', claims: { P37: ['Q397', 'Q9067'] } }, // Kingdom of Hungary: Latin, Hungarian
    { id: 'Q36730', claims: { P424: ['ota'] } },
    { id: 'Q256', claims: { P424: ['tr'] } },
    { id: 'Q35497', claims: { P424: ['el'] } },
    { id: 'Q397', claims: { P424: ['la'] } },
    { id: 'Q7737', claims: { P218: ['ru'] } }, // only the ISO code
    { id: 'Q7850', claims: { P424: ['zh'] } },
    { id: 'Q5287', claims: { P424: ['ja'] } },
    { id: 'Q809', claims: { P424: ['pl'] } },
    { id: 'Q9067', claims: { P424: ['hu'] } },
    {
      id: 'Q406', // Istanbul
      labels: { en: 'Istanbul', tr: 'İstanbul', ota: 'استانبول', el: 'Κωνσταντινούπολη', la: 'Constantinopolis' },
      claims: { P17: ['Q43'] },
    },
    { id: 'Q649', labels: { en: 'Moscow', ru: 'Москва' }, claims: { P17: ['Q159'] } },
    { id: 'Q956', labels: { en: 'Beijing', zh: '北京市', ja: '北京', mn: 'Бээжин' }, claims: { P17: ['Q148'] } },
    { id: 'Q1490', labels: { en: 'Tokyo', ja: '東京都' }, claims: { P17: ['Q17'] } },
    { id: 'Q31487', labels: { en: 'Kraków', pl: 'Kraków', la: 'Cracovia' }, claims: { P17: ['Q36'] } },
    { id: 'Q1780', labels: { en: 'Bratislava', hu: 'Pozsony', la: 'Posonium' }, claims: { P17: ['Q214'] } },
    { id: 'Q159', claims: { P37: ['Q7737'] } }, // Russia
    { id: 'Q214', claims: { P37: ['Q9058'] } }, // Slovakia: Slovak (no label in the fixture)
    { id: 'Q9058', claims: { P424: ['sk'] } },
    { id: 'Q-medieval', claims: { P37: ['Q1163234', 'Q36387'] } }, // Medieval Latin and Medieval Greek
    { id: 'Q1163234', claims: { P424: ['la-x-medieval'], P279: ['Q397'] } },
    { id: 'Q36387', claims: { P279: ['Q9129'] } }, // no code of its own: the code of its parent language
    { id: 'Q9129', claims: { P424: ['el'] } },
    { id: 'Q-song', claims: { P37: ['Q37041'] } }, // Classical Chinese
    { id: 'Q37041', claims: { P424: ['zh-classical'] } },
    { id: 'Q-rome', claims: { P37: ['Q397', 'Q35497-grc'] } }, // Latin and Koine Greek
    { id: 'Q35497-grc', claims: { P424: ['grc'] } },
    { id: 'Q8733', claims: { P37: ['Q9246', 'Q7850'] } }, // Qing: Mongolian, Chinese
    { id: 'Q9246', claims: { P424: ['mn'] } },
    { id: 'Q-dynasty', claims: {} }, // a dynasty item without languages
    { id: 'Q41', claims: { P37: ['Q35497'] } }, // Greece
  ].map((e) => [e.id, { labels: {}, ...e }]),
);

// Pleiades fixture: an ancient Greek and Latin name with periods, and a modern name that Pleiades dates
// (wrongly) far back, which step 2 must not use.
const pleiades = new Map([
  [
    '520985',
    {
      title: 'Byzantion',
      names: [
        { name: 'Byzantion', lang: 'grc', from: -659, to: 329 },
        { name: 'Byzantium', lang: 'la', from: -29, to: 329 },
        { name: 'Konstantinoupolis', lang: 'grc', from: 330, to: 640 },
        { name: 'İstanbul', lang: 'tr', from: -1199, to: 2000 },
        { name: 'dmšq', lang: 'arc', from: -539, to: 640 },
        { name: 'yrwslm', lang: 'hbo', from: -1100, to: -700 }, // consonants only ("y" is no vowel here)
      ],
    },
  ],
  [
    '727070',
    {
      title: 'Alexandria',
      names: [
        { name: 'Rhakotis', lang: 'grc', from: -330, to: 640 },
        { name: 'Alexandreia', lang: 'grc', from: -540, to: 650 },
        { name: 'Alexandria', lang: 'la', from: -30, to: 640 },
      ],
    },
  ],
  // Modern and wrongly dated names (final review): Pleiades dates "Tel Aviv" from 3300 BC.
  [
    '799106375',
    {
      title: 'Tẹl Ȧviv',
      names: [
        { name: 'Tẹl Aviv', lang: '', from: -3299, to: 2000 },
        { name: 'Rȧmat Ȧviv', lang: 'hbo', from: -29, to: 640 },
      ],
    },
  ],
  [
    '246343',
    {
      title: 'Col. Barcino',
      names: [
        { name: 'Col. Barcino', lang: 'akk', from: -29, to: 640 },
        { name: 'Col. Iulia Augusta', lang: '', from: -29, to: 640 },
      ],
    },
  ],
  [
    '246349',
    {
      title: 'Col. Tarraco',
      names: [
        { name: 'Col. Tarraco', lang: '', from: -549, to: 640 },
        { name: 'Tarraco', lang: 'la', from: -200, to: 640 },
      ],
    },
  ],
  [
    '534964140',
    {
      title: 'Gaziantep',
      names: [
        { name: 'Gaziantep', lang: '', from: -1199, to: -699 },
        { name: 'Doliche', lang: 'grc', from: -1199, to: -699 },
      ],
    },
  ],
  [
    '786017',
    {
      title: 'Diospolis Magna/Thebai',
      names: [
        { name: 'Thebai', lang: '', from: -749, to: 640 },
        { name: 'al-Uqsur', lang: '', from: -2167, to: -2009 },
      ],
    },
  ],
]);

/** A context with a fixed controller per city and year range: `control` = [[cityQid, from, to, polity]]. */
function context({ control = [], curated = new Map(), languageStates = new Map(), twins = new Map() } = {}) {
  return {
    curated,
    languageStates,
    twins,
    pleiades,
    entities,
    controlAt: (city, year) => control.find(([q, f, t]) => q === city.qid && f <= year && year <= t)?.[3] ?? null,
  };
}

const city = (qid, extra = {}) => ({ id: qid, qid, lon: 0, lat: 0, from: null, to: null, rank: 1, pleiades: null, ...extra });

describe('plainLetters', () => {
  it('converts to plain Latin letters without accents', () => {
    expect(plainLetters('İstanbul')).toBe('Istanbul');
    expect(plainLetters('Kraków')).toBe('Krakow');
    expect(plainLetters('Москва')).toBe('Moskva');
    expect(plainLetters('Κωνσταντινούπολις')).toBe('Konstantinoupolis');
  });

  it('writes Chinese and Korean as one capitalised word per name', () => {
    expect(plainLetters('北京')).toBe('Beijing');
    expect(plainLetters('서울')).toBe('Seoul');
  });

  it('writes Korean in the Revised Romanization, with its sound changes', () => {
    const korean = { 강릉: 'Gangneung', 목포: 'Mokpo', 라선: 'Raseon', 신의주: 'Sinuiju', 울산: 'Ulsan', 함흥: 'Hamheung', 평양: 'Pyeongyang', 백령: 'Baengnyeong', 신라: 'Silla' };
    for (const [hangul, latin] of Object.entries(korean)) expect(plainLetters(hangul)).toBe(latin);
  });

  it('reads the usual place-name sound of Chinese characters with two readings', () => {
    const chinese = { 成都: 'Chengdu', 重庆: 'Chongqing', 长沙: 'Changsha', 長安: 'Changan', 厦门: 'Xiamen', 乐山: 'Leshan' };
    for (const [han, latin] of Object.entries(chinese)) expect(plainLetters(han)).toBe(latin);
  });

  it('follows the usual Greek and Cyrillic forms', () => {
    expect(plainLetters('Εύβοια')).toBe('Evvoia');
    expect(plainLetters('Ναύπλιο')).toBe('Nafplio');
    expect(plainLetters('Μπολού')).toBe('Bolou');
    expect(plainLetters('Тверь')).toBe('Tver');
    expect(plainLetters('Търново')).toBe('Tarnovo');
    expect(acceptedName('Київ', 'uk')).toBe('Kyiv');
    expect(acceptedName('Львів', 'uk')).toBe('Lviv');
    expect(acceptedName('Запоріжжя', 'uk')).toBe('Zaporizhzhia');
    expect(acceptedName('Харків', 'uk')).toBe('Kharkiv');
    expect(acceptedName('Ужгород', 'uk')).toBe('Uzhhorod');
  });

  it('keeps only ASCII letters, spaces, hyphens and apostrophes', () => {
    expect(plainLetters('Halle (Saale)')).toBe('Halle');
    expect(plainLetters('Saint-Étienne')).toBe('Saint-Etienne');
    expect(plainLetters("L’Aquila")).toBe("L'Aquila");
    expect(plainLetters('Washington, D.C.')).toBe('Washington DC');
    expect(plainLetters('  Straße 12 ')).toBe('Strasse');
    expect(plainLetters('')).toBe('');
    expect(plainLetters(null)).toBe('');
  });
});

describe('acceptedName (script acceptance)', () => {
  it('accepts Latin, Greek, Cyrillic and Hangul labels', () => {
    expect(acceptedName('Kraków', 'pl')).toBe('Krakow');
    expect(acceptedName('Αθήνα', 'el')).toBe('Athina');
    expect(acceptedName('Москва', 'ru')).toBe('Moskva');
    expect(acceptedName('부산', 'ko')).toBe('Busan');
  });

  it('drops the city suffix of Chinese and Korean labels', () => {
    expect(acceptedName('부산광역시', 'ko')).toBe('Busan');
    expect(acceptedName('서울특별시', 'ko')).toBe('Seoul');
    expect(acceptedName('수원시', 'ko')).toBe('Suwon');
    expect(acceptedName('세종특별자치시', 'ko')).toBe('Sejong');
    expect(acceptedName('시흥', 'ko')).toBe('Siheung');
    expect(acceptedName('成都市', 'zh')).toBe('Chengdu');
  });

  it('accepts Han only for Chinese', () => {
    expect(acceptedName('北京', 'zh')).toBe('Beijing');
    expect(acceptedName('北京市', 'zh')).toBe('Beijing');
    expect(acceptedName('北京', 'ja')).toBeNull();
  });

  it('rejects other scripts and mixed scripts', () => {
    expect(acceptedName('استانبول', 'ota')).toBeNull();
    expect(acceptedName('ירושלים', 'he')).toBeNull();
    expect(acceptedName('東京都', 'ja')).toBeNull();
    expect(acceptedName('とうきょう', 'ja')).toBeNull();
    expect(acceptedName('दिल्ली', 'hi')).toBeNull();
    expect(acceptedName('Москва 北京', 'ru')).toBeNull();
    expect(acceptedName('', 'en')).toBeNull();
  });
});

describe('languagesOf', () => {
  it('gives the label codes of the official languages, else of the languages used', () => {
    const ctx = context();
    expect(languagesOf('Q12560', ctx)).toEqual(['ota']);
    expect(languagesOf('Q2277', ctx)).toEqual(['la']);
    expect(languagesOf('Q34266', ctx)).toEqual(['ru']);
    expect(languagesOf('Q-unknown', ctx)).toEqual([]);
  });

  it('uses the parent language of a language without a code, and the base of a private-use code', () => {
    expect(languagesOf('Q-medieval', context())).toEqual(['el', 'la']);
    expect(nameFor(city('Q956'), 1100, context({ control: [['Q956', 0, 2000, 'Q-song']] }))).toBe('Beijing');
  });

  it('tries Latin and Ancient Greek last when a state has a living language', () => {
    expect(languagesOf('Q171150', context())).toEqual(['hu', 'la']);
    expect(languagesOf('Q12544', context())).toEqual(['el', 'la']);
    expect(languagesOf('Q-rome', context())).toEqual(['la', 'grc']);
  });
});

describe('nameFor: the five steps of spec 4.2', () => {
  const istanbul = city('Q406', { pleiades: '520985', from: -1199 });

  it('step 1: a checked table entry wins in every year it covers', () => {
    const curated = new Map([['Q406', [{ from: 1453, to: 1929, name: 'Kostantiniyye' }]]]);
    const ctx = context({ curated, control: [['Q406', 1453, 2000, 'Q43']] });
    expect(resolveName(istanbul, 1500, ctx)).toEqual({ name: 'Kostantiniyye', step: 1 });
    expect(resolveName(istanbul, 1929, ctx).step).toBe(1);
    expect(resolveName(istanbul, 1930, ctx).step).not.toBe(1);
  });

  it('step 2: the Pleiades name of the period that holds the year, up to 640 only', () => {
    const ctx = context();
    expect(resolveName(istanbul, -400, ctx)).toEqual({ name: 'Byzantion', step: 2 });
    expect(nameFor(istanbul, 500, ctx)).toBe('Konstantinoupolis');
    expect(nameFor(istanbul, 640, ctx)).toBe('Konstantinoupolis');
    expect(nameFor(istanbul, 641, ctx)).toBeNull();
    // A modern name with a wrong ancient date and names without vowels (dmšq, yrwslm) are never used.
    expect(nameFor(istanbul, -1000, ctx)).toBeNull();
  });

  it('step 2: else the name of the Pleiades title, then Latin, Greek, untagged', () => {
    const alexandria = city('Q87', { pleiades: '727070', from: -330 });
    expect(nameFor(alexandria, 100, context())).toBe('Alexandria');
    expect(nameFor(alexandria, -100, context())).toBe('Alexandreia');
    expect(nameFor(alexandria, -100, context({ control: [['Q87', -330, 640, 'Q2277']] }))).toBe('Alexandreia');
    // Several forms in the state's language: the one of the title, else the longest attested one.
    expect(nameFor(alexandria, 100, context({ control: [['Q87', -330, 640, 'Q-rome']] }))).toBe('Alexandria');
    expect(nameFor(alexandria, -100, context({ control: [['Q87', -330, 640, 'Q12544']] }))).toBe('Alexandreia');
  });

  it('step 2: no name whose period ends after 1500, and none before the city was founded', () => {
    // "Tel Aviv" (untagged, -3299..2000) is a modern name; the city starts in 1909.
    const telAviv = city('Q33935', { pleiades: '799106375', start: 1909 });
    expect(nameFor(telAviv, -2000, context())).toBeNull();
    expect(nameFor(telAviv, 100, context())).toBeNull();
    // Without a start year the ancient-language form of its period is used, the modern one never.
    expect(nameFor(city('Q33935', { pleiades: '799106375' }), -2000, context())).toBeNull();
    expect(nameFor(city('Q33935', { pleiades: '799106375' }), 100, context())).toBe('Ramat Aviv');
    // A Pleiades name applies from the later of its period start and the city's start (Basra 636).
    const istanbul = city('Q406', { pleiades: '520985', start: -600 });
    expect(nameFor(istanbul, -601, context())).toBeNull();
    expect(nameFor(istanbul, -600, context())).toBe('Byzantion');
  });

  it('step 2: an untagged name only when it is the place title (or one part of an A/B title)', () => {
    const luxor = city('Q130514', { pleiades: '786017' });
    expect(nameFor(luxor, -2100, context())).toBeNull(); // al-Uqsur: untagged, not the title
    expect(nameFor(luxor, 0, context())).toBe('Thebai');
    const barcelona = city('Q1492', { pleiades: '246343' });
    expect(nameFor(barcelona, 0, context())).toBe('Colonia Barcino'); // not "Col Iulia Augusta"
  });

  it('step 2: "Col." is written out, or gives way to another Latin form', () => {
    const tarragona = city('Q15088', { pleiades: '246349' });
    expect(nameFor(tarragona, -400, context())).toBe('Colonia Tarraco');
    expect(nameFor(tarragona, -100, context())).toBe('Tarraco');
  });

  it('step 2: a checked city uses only tagged ancient names before its first checked year', () => {
    const gaziantep = city('Q93338', { pleiades: '534964140' });
    const curated = new Map([['Q93338', [{ from: 1100, to: null, name: 'Ayintab' }]]]);
    expect(nameFor(gaziantep, -1000, context())).toBe('Gaziantep');
    expect(nameFor(gaziantep, -1000, context({ curated }))).toBe('Doliche');
  });

  it('pleiadesForms: the usable names with their periods cut to the start years', () => {
    expect(pleiadesForms(pleiades.get('246349'), { start: -300 })).toEqual([
      { name: 'Colonia Tarraco', lang: '', from: -300, to: 640, span: 1189, colonia: true, titled: true },
      { name: 'Tarraco', lang: 'la', from: -200, to: 640, span: 840, colonia: false, titled: false },
    ]);
    expect(pleiadesForms(pleiades.get('246349'), { checkedFrom: 0 }).map((n) => [n.name, n.from])).toEqual([
      ['Colonia Tarraco', 0],
      ['Tarraco', -200],
    ]);
    expect(pleiadesForms(pleiades.get('799106375'), { start: 1909 })).toEqual([]);
  });

  it('step 2: the form in the language of the controlling state comes first', () => {
    const roman = context({ control: [['Q406', -100, 329, 'Q2277']] });
    expect(nameFor(istanbul, 100, roman)).toBe('Byzantium');
    expect(nameFor(istanbul, 100, context())).toBe('Byzantion');
  });

  it('step 3: the label in the language of the controlling state, when its script is accepted', () => {
    const moscow = city('Q649');
    const ctx = context({ control: [['Q649', 1500, 1917, 'Q34266']] });
    expect(resolveName(moscow, 1700, ctx)).toEqual({ name: 'Moskva', step: 3 });
    const beijing = city('Q956');
    expect(resolveName(beijing, 1200, context({ control: [['Q956', 0, 2000, 'Q148']] }))).toEqual({ name: 'Beijing', step: 3 });
    const krakow = city('Q31487');
    expect(nameFor(krakow, 1600, context({ control: [['Q31487', 0, 2000, 'Q36']] }))).toBe('Krakow');
  });

  it('step 3: never up to 640 and never before the Wikidata start year of the city', () => {
    const ctx = context({ control: [['Q649', 0, 2000, 'Q34266']] });
    expect(resolveName(city('Q649'), 640, ctx)).toEqual({ name: null, step: 5 });
    expect(resolveName(city('Q649'), 641, ctx)).toEqual({ name: 'Moskva', step: 3 });
    const moscow = city('Q649', { from: -500, start: 1147 });
    expect(resolveName(moscow, 1146, ctx)).toEqual({ name: null, step: 5 });
    expect(resolveName(moscow, 1147, ctx)).toEqual({ name: 'Moskva', step: 3 });
  });

  it('step 3: modern Greek labels from 1830 and Mongolian Cyrillic labels from 1941 only', () => {
    const istanbul1 = city('Q406');
    expect(nameFor(istanbul1, 1000, context({ control: [['Q406', 0, 2000, 'Q12544']] }))).toBe('Constantinopolis');
    expect(nameFor(istanbul1, 1830, context({ control: [['Q406', 0, 2000, 'Q12544']] }))).toBe('Konstantinoupoli');
    expect(nameFor(istanbul1, 1000, context({ control: [['Q406', 0, 2000, 'Q41']] }))).toBeNull();
    expect(nameFor(city('Q956'), 1700, context({ control: [['Q956', 0, 2000, 'Q8733']] }))).toBe('Beijing');
  });

  it('step 3: a state item without languages takes those of its mapped language-bearing item', () => {
    const ctx = context({ control: [['Q956', 0, 2000, 'Q-dynasty']], languageStates: new Map([['Q-dynasty', 'Q148']]) });
    expect(nameFor(city('Q956'), 1100, ctx)).toBe('Beijing');
    expect(nameFor(city('Q956'), 1100, context({ control: [['Q956', 0, 2000, 'Q-dynasty']] }))).toBeNull();
  });

  it('step 3: a state with Latin and a living language uses the living one', () => {
    const bratislava = city('Q1780');
    expect(nameFor(bratislava, 1600, context({ control: [['Q1780', 1000, 1918, 'Q171150']] }))).toBe('Pozsony');
  });

  it('step 3: a rejected script falls back to step 4 from 1800 and to no name before', () => {
    const ctx = context({ control: [['Q406', 1453, 1922, 'Q12560']] });
    const plain = city('Q406', { from: 1453 });
    expect(resolveName(plain, 1700, ctx)).toEqual({ name: null, step: 5 });
    expect(resolveName(plain, 1850, ctx)).toEqual({ name: 'Istanbul', step: 4 });
    const tokyo = city('Q1490');
    expect(resolveName(tokyo, 1700, context({ control: [['Q1490', 0, 2000, 'Q17']] }))).toEqual({ name: null, step: 5 });
    expect(resolveName(tokyo, 1900, context({ control: [['Q1490', 0, 2000, 'Q17']] }))).toEqual({ name: 'Tokyo', step: 4 });
  });

  it('step 4: modern name only from 1800, in the language of the modern country, else English', () => {
    const moscow = city('Q649');
    expect(resolveName(moscow, 1799, context())).toEqual({ name: null, step: 5 });
    expect(resolveName(moscow, 1800, context())).toEqual({ name: 'Moskva', step: 4 });
    // Slovakia's language has no label for the city: the English label.
    expect(resolveName(city('Q1780'), 1950, context())).toEqual({ name: 'Bratislava', step: 4 });
  });

  it('step 5: no name before 1800 without steps 1-3', () => {
    expect(nameFor(city('Q649'), 1200, context())).toBeNull();
    expect(nameFor(city('Q-none'), 1950, context())).toBeNull();
  });

  it('Review Focus 5: a city in no polygon falls to steps 4/5 and never fails', () => {
    const coast = city('Q31487', { lon: 30, lat: 0 });
    const square = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] };
    const features = [{ type: 'Feature', properties: { k: 'area', name: 'Poland', qid: 'Q36' }, geometry: square }];
    const controlAt = controlLookup([1500], new Map([[coast.id, controllersIn(features, [coast])]]));
    const ctx = { ...context(), controlAt };
    expect(controlAt(coast, 1600)).toBeNull();
    expect(resolveName(coast, 1600, ctx)).toEqual({ name: null, step: 5 });
    expect(resolveName(coast, 1900, ctx)).toEqual({ name: 'Krakow', step: 4 });
    // Before the first snapshot and for an unknown city: no controller either.
    expect(controlAt(coast, 1400)).toBeNull();
    expect(controlAt(city('Q1'), 1600)).toBeNull();
  });
});

describe('controllersIn', () => {
  const square = (x, y, s) => [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]];
  const area = (props, coordinates) => ({ type: 'Feature', properties: { k: 'area', ...props }, geometry: { type: 'Polygon', coordinates } });

  it('gives the QID of the area that holds each city: the name table, else the Cliopatria qid', () => {
    const features = [
      area({ name: 'Ottoman Empire' }, square(0, 0, 10)),
      area({ name: 'Rus', qid: 'Q1' }, [...square(20, 0, 10), [[24, 4], [24, 6], [26, 6], [26, 4], [24, 4]]]),
      area({ name: 'Unmapped' }, square(40, 0, 10)),
      // Cliopatria links this polity to a wrong item; the name table gives the state.
      area({ name: 'Byzantine Empire', qid: 'Q112039853' }, square(60, 0, 10)),
      { type: 'Feature', properties: { k: 'label', name: 'Rus', qid: 'Q1' }, geometry: { type: 'Point', coordinates: [5, 5] } },
    ];
    const cities = [
      city('A', { lon: 5, lat: 5 }),
      city('B', { lon: 21, lat: 1 }),
      city('C', { lon: 25, lat: 5 }), // in the hole
      city('D', { lon: 45, lat: 5 }),
      city('E', { lon: -50, lat: -50 }),
      city('F', { lon: 65, lat: 5 }),
    ];
    const table = { 'Ottoman Empire': 'Q12560', 'Byzantine Empire': 'Q12544' };
    expect(controllersIn(features, cities, table)).toEqual(['Q12560', 'Q1', null, null, null, 'Q12544']);
  });

  it('a coast city just outside the land polygons takes the nearest area within 15 km', () => {
    const features = [
      area({ name: 'Ottoman Empire' }, square(0, 0, 10)),
      area({ name: 'Rus', qid: 'Q1' }, square(10.3, 0, 10)),
      area({ name: 'Unmapped' }, square(-10.2, 0, 10.1)),
    ];
    const cities = [
      city('port', { lon: 10.1, lat: 5 }), // 11 km from the first area, 22 km from the second
      city('far', { lon: 5, lat: 10.2 }), // 22 km north: too far
      city('inside', { lon: -0.12, lat: 5 }), // inside an area without QID, 13 km from a mapped one
    ];
    expect(controllersIn(features, cities, { 'Ottoman Empire': 'Q12560' })).toEqual(['Q12560', null, null]);
  });

  it('controlLookup uses the latest snapshot at or before the year', () => {
    const a = city('A');
    const at = controlLookup([1500, 1600], new Map([['A', ['Q1', 'Q2']]]));
    expect([at(a, 1499), at(a, 1500), at(a, 1599), at(a, 1600), at(a, 2000)]).toEqual([null, 'Q1', 'Q1', 'Q2', 'Q2']);
  });
});

describe('timeline', () => {
  const years = [-1000, -500, 0, 500, 1000, 1500, 1800, 1900, 2000];

  it('merges equal neighbouring years into ranges that cover only the years the city exists', () => {
    const ctx = context({ control: [['Q649', 1500, 2100, 'Q34266']] });
    expect(timeline(city('Q649', { from: 1147 }), years, ctx)).toEqual([
      { from: 1147, to: 1499, name: null },
      { from: 1500, to: null, name: 'Moskva' },
    ]);
    expect(timeline(city('Q649', { from: 1147, to: 1950 }), years, ctx)).toEqual([
      { from: 1147, to: 1499, name: null },
      { from: 1500, to: 1950, name: 'Moskva' },
    ]);
  });

  it('changes names in the exact years of the table and of Pleiades, also between snapshots', () => {
    const curated = new Map([
      [
        'Q406',
        [
          { from: -659, to: 329, name: 'Byzantion' },
          { from: 330, to: 1452, name: 'Constantinople' },
          { from: 1453, to: 1929, name: 'Kostantiniyye' },
          { from: 1930, to: null, name: 'Istanbul' },
        ],
      ],
    ]);
    const ctx = context({ curated });
    expect(timeline(city('Q406', { from: -1199, pleiades: '520985' }), years, ctx)).toEqual([
      { from: -1199, to: -660, name: null },
      { from: -659, to: 329, name: 'Byzantion' },
      { from: 330, to: 1452, name: 'Constantinople' },
      { from: 1453, to: 1929, name: 'Kostantiniyye' },
      { from: 1930, to: null, name: 'Istanbul' },
    ]);
    const plain = timeline(city('Q406', { from: -1199, pleiades: '520985' }), years, context());
    expect(plain.slice(0, 4)).toEqual([
      { from: -1199, to: -660, name: null },
      { from: -659, to: 329, name: 'Byzantion' },
      { from: 330, to: 640, name: 'Konstantinoupolis' },
      { from: 641, to: 1799, name: null },
    ]);
  });

  it('a checked timeline that starts before the city extends its existence', () => {
    const curated = new Map([['Q1490', [{ from: 1457, to: 1867, name: 'Edo' }, { from: 1868, to: null, name: 'Tokyo' }]]]);
    expect(timeline(city('Q1490', { from: 1868 }), years, context({ curated }))).toEqual([
      { from: 1457, to: 1867, name: 'Edo' },
      { from: 1868, to: null, name: 'Tokyo' },
    ]);
  });

  it('a checked timeline that ends after the city extends its end, and its null gaps stay null', () => {
    const curated = new Map([
      [
        'Q6343',
        [
          { from: -813, to: -146, name: 'Qart-hadasht' },
          { from: -145, to: -44, name: null },
          { from: -43, to: 697, name: 'Carthago' },
        ],
      ],
    ]);
    expect(timeline(city('Q6343', { from: -813, to: -145 }), years, context({ curated }))).toEqual([
      { from: -813, to: -146, name: 'Qart-hadasht' },
      { from: -145, to: -44, name: null },
      { from: -43, to: 697, name: 'Carthago' },
    ]);
    const open = new Map([['Q5690', [{ from: -900, to: null, name: 'Sparta' }]]]);
    expect(timeline(city('Q5690', { from: -900, to: -191 }), years, context({ curated: open }))).toEqual([
      { from: -900, to: null, name: 'Sparta' },
    ]);
  });

  it('a city has no label in the years a checked city within 10 km names its place (Edo, Pataliputra)', () => {
    const curated = new Map([
      ['Q1490', [{ from: 1457, to: 1867, name: 'Edo' }, { from: 1868, to: null, name: 'Tokyo' }]],
      ['Q80484', [{ from: 1541, to: null, name: 'Patna' }]],
      ['Q389755', [{ from: -489, to: 640, name: 'Pataliputra' }]],
    ]);
    const twins = new Map([
      ['Q215646', ['Q1490']],
      ['Q389755', ['Q80484']],
    ]);
    const ctx = context({ curated, twins, control: [['Q389755', 641, 2100, 'Q-none']] });
    // Edo (no years in Wikidata) is named "Edo" from 1800 by step 4; Tokyo's timeline covers that: no label.
    entities.set('Q215646', { labels: { en: 'Edo' }, claims: {} });
    entities.set('Q389755', { labels: { en: 'Pataliputra' }, claims: {} });
    expect(timeline(city('Q215646'), years, ctx).every((n) => n.name === null)).toBe(true);
    expect(shadowed(city('Q215646'), 1900, ctx)).toBe(true);
    expect(shadowed(city('Q215646'), 1400, ctx)).toBe(false);
    // Pataliputra keeps its own checked years; from 1541 Patna names the place.
    expect(timeline(city('Q389755', { from: -489 }), years, ctx)).toEqual([
      { from: -489, to: 640, name: 'Pataliputra' },
      { from: 641, to: null, name: null },
    ]);
    // Without the twin, the English label would show from 1800 next to Patna.
    expect(timeline(city('Q389755', { from: -489 }), years, { ...ctx, twins: new Map() }).at(-1)).toEqual({ from: 1800, to: null, name: 'Pataliputra' });
    expect(shadowed(city('Q389755', { from: -489 }), 500, ctx)).toBe(false);
    entities.delete('Q215646');
    entities.delete('Q389755');
  });

  it('a city with no start year has an open start (from null)', () => {
    expect(timeline(city('Q649'), years, context())).toEqual([
      { from: null, to: 1799, name: null },
      { from: 1800, to: null, name: 'Moskva' },
    ]);
  });
});
