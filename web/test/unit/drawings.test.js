// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOTIFS, RIBBONS, SEAS, placementsFor, preloadEraImages } from '../../src/drawings/index.js';
import { PLACEMENTS, SUBJECT_YEARS } from '../../src/drawings/placements.js';
import { ERAS } from '../../src/eras.js';

const VIEWBOX = /^<svg\b[^>]*\sviewBox="0 0 (64 64|128 128)"/;
const ERA_IDS = ERAS.map((e) => e.id);
const hasMotif = (subject) => ERA_IDS.some((era) => MOTIFS[era][subject]);

/** The parse error of `svg` as XML, or null if it is a well-formed SVG document. */
function parseError(svg) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) return err.textContent;
  return doc.documentElement.localName === 'svg' ? null : `root is <${doc.documentElement.localName}>`;
}

describe('placements', () => {
  it('has placements and a motif set per era', () => {
    expect(PLACEMENTS.length).toBeGreaterThan(0);
    expect(Object.keys(MOTIFS).sort()).toEqual([...ERA_IDS].sort());
  });

  it.each(PLACEMENTS.map((p, i) => [i, p.subject, p]))('#%i %s is valid', (i, subject, p) => {
    expect(p.lon).toBeGreaterThanOrEqual(-180);
    expect(p.lon).toBeLessThanOrEqual(180);
    expect(p.lat).toBeGreaterThanOrEqual(-85);
    expect(p.lat).toBeLessThanOrEqual(85);
    expect(p.from).toBeLessThanOrEqual(p.to);
    expect([1, 2, 3]).toContain(p.rank);
    if (p.scale !== undefined) expect(p.scale).toBeGreaterThan(0);
    expect(hasMotif(subject), `no era draws "${subject}"`).toBe(true);
    const rule = SUBJECT_YEARS[subject];
    if (rule?.from !== undefined) expect(p.from).toBeGreaterThanOrEqual(rule.from);
    if (rule?.to !== undefined) expect(p.to).toBeLessThanOrEqual(rule.to);
  });

  it('has the first and last years of the dated subjects', () => {
    expect(SUBJECT_YEARS).toMatchObject({
      plane: { from: 1903 },
      steamship: { from: 1807 },
      railway: { from: 1825 },
      factory: { from: 1760 },
      oil_derrick: { from: 1859 },
      galleon: { from: 1530, to: 1750 },
      cog: { from: 1000, to: 1500 },
      trireme: { from: -700, to: 400 },
      olmec_head: { from: -1500, to: -300 },
      phoenician_ship: { from: -1550, to: -145 },
      outrigger: { from: -1500 },
      apadana: { from: -559, to: -329 },
      great_wall: { from: -700 },
      milestone: { from: -311 },
      amphitheatre: { from: -70 },
      stupa: { from: -500 },
      ziggurat: { to: -100 },
      terracotta_warrior: { from: -246 },
      nubian_pyramids: { from: -750 },
      stele: { from: 200 },
      geoglyph: { from: -500 },
      rock_tomb: { from: -99 },
      longship: { from: 793, to: 1100 },
      mongol_rider: { from: 1206, to: 1368 },
      junk_treasure: { from: 1405, to: 1433 },
      car: { from: 1886 },
      skyscraper: { from: 1885 },
      eiffel_tower: { from: 1889 },
      suez_canal: { from: 1869 },
      panama_canal: { from: 1914 },
      telegraph_cable: { from: 1850 },
      crystal_palace: { from: 1851, to: 1936 },
      brooklyn_bridge: { from: 1883 },
      statue_of_liberty: { from: 1886 },
      launch_site: { from: 1957 },
      container_port: { from: 1956 },
      offshore_wind: { from: 1991 },
      burj_khalifa: { from: 2010 },
      hydro_dam: { from: 1882 },
    });
  });

  it.each([['pictorial', [1910, 1950]], ['mappa', [600, 1000, 1400]], ['ptolemaic', [-2999, -1500, -500, 0, 300]], ['imperial', [1800, 1830, 1860, 1899]]])(
    'gives the %s era drawings on each inhabited continent at zoom 2 (rank 1 and 2) in %j',
    (era, years) => {
      // Rough boxes [west, south, east, north] of the continents.
      const CONTINENTS = {
        europe: [-12, 35, 40, 72],
        africa: [-18, -36, 52, 35],
        asia: [40, -10, 180, 78],
        'north america': [-170, 7, -50, 80],
        'south america': [-82, -56, -34, 13],
        oceania: [110, -48, 180, -10],
      };
      for (const year of years) {
        const shown = placementsFor(era, year).features.filter((f) => f.properties.rank <= 2);
        for (const [name, [w, s, e, n]] of Object.entries(CONTINENTS)) {
          const inside = shown.filter(({ geometry: { coordinates: [x, y] } }) => x >= w && x <= e && y >= s && y <= n);
          expect(inside.length, `${name} ${year}`).toBeGreaterThanOrEqual(4);
        }
      }
    },
  );
});

describe('today placements', () => {
  // Rough boxes [west, south, east, north] of the continents, as in the test above.
  const CONTINENTS = {
    europe: [-12, 35, 40, 72],
    africa: [-18, -36, 52, 35],
    asia: [40, -10, 180, 78],
    'north america': [-170, 7, -50, 80],
    'south america': [-82, -56, -34, 13],
    oceania: [110, -48, 180, -10],
  };

  it.each([2000, 2010, 2026])('has few drawings in %i, on each inhabited continent at zoom 2', (year) => {
    const shown = placementsFor('today', year).features;
    expect(shown.length).toBeGreaterThanOrEqual(30);
    expect(shown.length).toBeLessThanOrEqual(50);
    const low = shown.filter((f) => f.properties.rank <= 2);
    for (const [name, [w, s, e, n]] of Object.entries(CONTINENTS)) {
      const inside = low.filter(({ geometry: { coordinates: [x, y] } }) => x >= w && x <= e && y >= s && y <= n);
      expect(inside.length, `${name} ${year}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('shows no historic air route or old skyscraper in Today', () => {
    const subjects = placementsFor('today', 2026).features.map((f) => PLACEMENTS[f.id].subject);
    expect(subjects).not.toContain('plane');
    expect(subjects).not.toContain('skyscraper');
    for (const p of PLACEMENTS.filter((x) => x.subject === 'plane')) expect(p.to).toBeLessThanOrEqual(1999);
  });

  it('shows the Burj Khalifa only from 2010', () => {
    const burj = (year) => placementsFor('today', year).features.filter((f) => f.properties.icon === 'today:burj_khalifa');
    expect(burj(2009)).toHaveLength(0);
    expect(burj(2010)).toHaveLength(1);
  });
});

describe('motifs', () => {
  const all = ERA_IDS.flatMap((era) => [
    ...Object.entries(MOTIFS[era]).map(([subject, svg]) => [era, subject, svg]),
    ...(SEAS[era] ? [[era, 'sea', SEAS[era]]] : []),
  ]);

  it('each era draws at least two subjects', () => {
    for (const era of ERA_IDS) expect(Object.keys(MOTIFS[era]).length, era).toBeGreaterThanOrEqual(2);
  });

  it.each(all)('%s:%s parses and has an allowed viewBox', (era, subject, svg) => {
    expect(parseError(svg)).toBeNull();
    expect(svg.trim()).toMatch(VIEWBOX);
  });
});

describe('name ribbons', () => {
  it.each(Object.entries(RIBBONS))('%s ribbon parses, and its stretch and content boxes are inside the image', (era, ribbon) => {
    expect(parseError(ribbon.svg)).toBeNull();
    const [, w, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(ribbon.svg).map(Number);
    const [x1, y1, x2, y2] = ribbon.content;
    expect(0 <= x1 && x1 < x2 && x2 <= w && 0 <= y1 && y1 < y2 && y2 <= h).toBe(true);
    for (const [[a, b], size] of [...ribbon.stretchX.map((r) => [r, w]), ...ribbon.stretchY.map((r) => [r, h])]) {
      expect(0 <= a && a < b && b <= size).toBe(true);
    }
  });
});

describe('placementsFor', () => {
  it('gives only placements of the year with a motif of the era', () => {
    const fc = placementsFor('pictorial', 1940);
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features.length).toBeGreaterThan(0);
    for (const f of fc.features) {
      const [era, subject] = f.properties.icon.split(':');
      expect(era).toBe('pictorial');
      expect(MOTIFS.pictorial[subject], subject).toBeTruthy();
      const p = PLACEMENTS[f.id];
      expect(p.subject).toBe(subject);
      expect(p.from <= 1940 && 1940 <= p.to).toBe(true);
      expect(f.geometry).toEqual({ type: 'Point', coordinates: [p.lon, p.lat] });
      expect(f.properties.rank).toBe(p.rank);
      expect(f.properties.scale).toBe(p.scale ?? 1);
      expect(f.properties.sort).toBe(p.rank);
    }
  });

  it('places compass roses before all other drawings', () => {
    const roses = placementsFor('blaeu', 1700).features.filter((f) => f.properties.icon === 'blaeu:compass_rose');
    expect(roses.length).toBeGreaterThan(0);
    for (const f of roses) expect(f.properties.sort).toBe(0);
  });

  it('places Jerusalem, the centre of the mappae mundi, before all other drawings', () => {
    const jerusalem = placementsFor('mappa', 1200).features.filter((f) => f.properties.icon === 'mappa:jerusalem');
    expect(jerusalem).toHaveLength(1);
    expect(jerusalem[0].properties.sort).toBe(0);
  });

  it('shows the Kaifeng Iron Pagoda in Mappa and Pictorial but not in Blaeu', () => {
    const kaifeng = (era, year) => placementsFor(era, year).features.filter(({ geometry: { coordinates: [x, y] } }) => Math.abs(x - 114.36) < 0.1 && Math.abs(y - 34.8) < 0.1);
    expect(kaifeng('mappa', 1300).map((f) => f.properties.icon)).toEqual(['mappa:pagoda']);
    expect(kaifeng('blaeu', 1700)).toEqual([]);
    expect(kaifeng('pictorial', 1950).map((f) => f.properties.icon)).toEqual(['pictorial:pagoda']);
  });

  it('shows no plane in 1300', () => {
    const icons = placementsFor('mappa', 1300).features.map((f) => f.properties.icon);
    expect(icons.length).toBeGreaterThan(0);
    expect(icons).not.toContain('mappa:plane');
  });

  it('includes the first and the last year of a placement', () => {
    const i = PLACEMENTS.findIndex((p) => MOTIFS.pictorial[p.subject]);
    const p = PLACEMENTS[i];
    for (const year of [p.from, p.to]) {
      expect(placementsFor('pictorial', year).features.map((f) => f.id)).toContain(i);
    }
    expect(placementsFor('pictorial', p.from - 1).features.map((f) => f.id)).not.toContain(i);
  });

  it('is empty for an era without a motif set', () => {
    expect(placementsFor('nope', 1940).features).toEqual([]);
  });
});

describe('preloadEraImages', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shares a run that is still going: two calls at once rasterise each SVG once', async () => {
    let decoded = 0;
    vi.stubGlobal('Image', class { decode() { decoded++; return Promise.resolve(); } });
    const pixels = { data: new Uint8ClampedArray(4) };
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => pixels }) }),
    });
    const first = preloadEraImages('imperial', 1);
    const second = preloadEraImages('imperial', 1);
    expect(second).toBe(first);
    await Promise.all([first, second]);
    const count = Object.keys(MOTIFS.imperial).length + (SEAS.imperial ? 1 : 0) + (RIBBONS.imperial ? 1 : 0);
    expect(decoded).toBe(count);
    await preloadEraImages('imperial', 1); // done: the image cache skips every SVG
    expect(decoded).toBe(count);
  });
});
