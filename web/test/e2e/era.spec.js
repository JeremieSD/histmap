// Era styles and historical borders on the atlas Earth (era-styles spec 2.1, 4.5); sample data.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

const BORDERS_MESSAGE = 'Historical borders are not available now.';
/** The today relief tiles (AWS Terrain Tiles) are answered with one local tile, so the suite stays offline. */
const TERRARIUM_TILE = readFileSync(new URL('../fixtures/terrarium.png', import.meta.url));

/** `fail`: a glob of border files that answer 404; `slow`: a glob of border files that answer after 1.5 s;
 *  `reliefDown`: the relief tile host cannot be reached. */
async function open(page, hash = '', { fail = null, slow = null, reliefDown = false } = {}) {
  await page.route('https://en.wikipedia.org/api/rest_v1/**', (r) => r.fulfill({ json: { extract: 'Summary.', thumbnail: null, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/X' } } } }));
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.route('https://s3.amazonaws.com/elevation-tiles-prod/**', (r) => (reliefDown
    ? r.abort('internetdisconnected')
    : r.fulfill({ contentType: 'image/png', body: TERRARIUM_TILE })));
  if (fail) await page.route(fail, (r) => r.fulfill({ status: 404 }));
  if (slow) {
    await page.route(slow, async (r) => {
      await new Promise((done) => setTimeout(done, 1500));
      await r.continue().catch(() => {}); // the page can be closed by then
    });
  }
  await page.goto(`/${hash}`);
  await page.waitForFunction(() => window.histmap?.ready === true);
}

/** The data saver on: no border archives of the next eras load in idle time (main.js prefetch). */
const noPrefetch = (page) => page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));

const era = (page) => page.evaluate(() => window.histmap.era);
const borders = (page) => page.evaluate(() => window.histmap.borders);
const bodyEra = (page) => page.evaluate(() => document.body.dataset.era);

const EMPTY_TILES = 'histmap-empty://{z}/{x}/{y}';
/** The source layer of each border role. */
const ROLES = { start: 'lines', end: 'lines', areas: 'areas' };
/** The country names of the sample snapshot `year` (its GeoJSON lines file, the input of the archives). */
const fileNames = (year) => new Set(JSON.parse(readFileSync(new URL(`../../public/sample/borders/${year}.lines.json`, import.meta.url), 'utf8'))
  .features.filter((f) => f.properties.k === 'label').map((f) => f.properties.name));
/** The names of the label features in the loaded tiles of the end source: a set, as querySourceFeatures
 *  gives a feature once per tile it lies in. */
const sourceNames = (page) => page.evaluate(() => [...new Set(window.histmap.map
  .querySourceFeatures(window.histmap.borderSource('end'), { sourceLayer: 'lines' }).filter((f) => f.properties.k === 'label').map((f) => f.properties.name))]);
/** The feature count of each border source (0 for a source the style does not have). */
const sourceCounts = (page) => page.evaluate((roles) => Object.entries(roles).map(([role, layer]) => {
  const id = window.histmap.borderSource(role);
  return id && window.histmap.map.getSource(id) ? window.histmap.map.querySourceFeatures(id, { sourceLayer: layer }).length : 0;
}), ROLES);
/** The tile URL of each border source: an archive, or EMPTY_TILES. */
const sourceTiles = (page) => page.evaluate((roles) => Object.fromEntries(roles.map((role) => {
  const id = window.histmap.borderSource(role);
  return [role, (id && window.histmap.map.getSource(id)?.tiles?.[0]) ?? null];
})), Object.keys(ROLES));
/** The tile URL of the sample archive of `year` and `part`, on the host of the page. */
const archiveTiles = (page, year, part) => `pmtiles://${new URL(page.url()).origin}/sample/borders/tiles/${year}.${part}.pmtiles/{z}/{x}/{y}`;
/** Resolves when the map has drawn all loaded tiles (no tile loads). */
const idle = (page) => page.evaluate(() => new Promise((r) => (window.histmap.map.loaded() ? r() : window.histmap.map.once('idle', r))));

/** Moves both slider handles to positions (0..1000) in one input event, as a fast drag does. */
async function setPositions(page, a, b) {
  await page.evaluate(([x, y]) => {
    document.getElementById('from').value = String(x);
    document.getElementById('to').value = String(y);
    document.getElementById('to').dispatchEvent(new Event('input', { bubbles: true }));
  }, [a, b]);
}

async function clickMarker(page) {
  await page.waitForFunction(() => window.histmap.map.queryRenderedFeatures({ layers: ['items-circles'] }).length > 0);
  const target = await page.evaluate(() => {
    const { map } = window.histmap;
    const f = map.queryRenderedFeatures({ layers: ['items-circles'] })[0];
    const p = map.project(f.geometry.coordinates);
    return { x: p.x, y: p.y };
  });
  const box = await page.locator('#map canvas').boundingBox();
  await page.mouse.click(box.x + target.x, box.y + target.y);
  await expect(page.locator('#info')).toBeVisible();
}

const PRESET_ERAS = [
  ['Antiquity', 'ptolemaic'],
  ['Middle Ages', 'mappa'],
  ['Early modern', 'blaeu'],
  ['19th c.', 'imperial'],
  ['20th c.', 'pictorial'],
  ['Today', 'today'],
  ['All', 'today'],
];

test('each era shortcut sets its era style', async ({ page }) => {
  await open(page);
  for (const [label, id] of PRESET_ERAS) {
    await page.locator('#eras button', { hasText: label }).click();
    await expect.poll(() => era(page), { timeout: 5000 }).toBe(id);
    expect(await page.evaluate(() => document.body.dataset.era)).toBe(id);
    // A new border layer has the suffix ~n while the old ones stay (main.js).
    const layers = await page.evaluate(() => window.histmap.map.getStyle().layers.map((l) => l.id.replace(/~\d+$/, '')));
    expect(layers).toContain('country-names');
    expect(layers).toContain('items-circles');
  }
});

test('the tiles are parsed on several workers (half the logical processors, at most 4)', async ({ page }) => {
  await page.addInitScript(() => {
    window.workersMade = 0; // the workers MapLibre makes (only MapLibre makes workers in this app)
    const Made = window.Worker;
    window.Worker = class extends Made {
      constructor(...args) {
        super(...args);
        window.workersMade++;
      }
    };
  });
  await open(page);
  const { made, cores } = await page.evaluate(() => ({ made: window.workersMade, cores: navigator.hardwareConcurrency }));
  expect(made).toBe(Math.max(1, Math.min(4, Math.floor(cores / 2))));
});

test('the hash range picks the border snapshots', async ({ page }) => {
  await open(page, '#y=1600,1790');
  await expect.poll(() => borders(page)).toEqual({ start: 1500, end: 1783 });
  // The border tiles come from the archives of the snapshots.
  await expect.poll(async () => (await sourceCounts(page))[1]).toBeGreaterThan(0);
  expect(await sourceTiles(page)).toEqual({ start: archiveTiles(page, 1500, 'lines'), end: archiveTiles(page, 1783, 'lines'), areas: archiveTiles(page, 1783, 'areas') });
  await expect(page.locator('#cartouche')).toHaveCount(0); // no map title above the time slider
});

test('a fast drag ends with the style and borders of the last range', async ({ page }) => {
  await open(page);
  await setPositions(page, 850, 910); // 1900-1950
  await page.waitForTimeout(30);
  await setPositions(page, 650, 700); // 1600-1700
  // Polled, not a fixed wait: under load the border load can take more than 1 s.
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('blaeu');
  await expect.poll(async () => (await borders(page))?.end, { timeout: 5000 }).toBe(1500);
});

test('during a drag the style and borders wait until the range stops for 250 ms', async ({ page }) => {
  await open(page); // All: the today style
  await expect.poll(() => borders(page)).not.toBeNull();
  const before = await page.evaluate(() => JSON.stringify([window.histmap.era, window.histmap.borders]));
  // An input every 50 ms for 1 s; the end of the range goes from 1700 (Blaeu) past 1800 (Imperial).
  const during = await page.evaluate(async () => {
    const seen = [];
    for (let i = 0; i <= 20; i++) {
      document.getElementById('from').value = '650';
      document.getElementById('to').value = String(700 + i * 3);
      document.getElementById('to').dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((done) => setTimeout(done, 50));
      seen.push(JSON.stringify([window.histmap.era, window.histmap.borders]));
    }
    return seen;
  });
  expect(new Set(during)).toEqual(new Set([before]));
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('imperial');
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.histmap.borders)), { timeout: 5000 })
    .not.toBe(JSON.stringify(JSON.parse(before)[1]));
});

test('a slow border archive that arrives late does not replace newer borders', async ({ page }) => {
  await open(page, '#y=1500,1600', { slow: '**/borders/tiles/1900.lines.pmtiles' });
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1500 });
  await setPositions(page, 850, 910); // 1900-1950: each request of its archive takes 1.5 s
  await page.waitForTimeout(400); // past the 250 ms settle: the 1900 load has started
  await setPositions(page, 650, 700); // 1600-1700
  // The borders count as shown once their tiles are in (no blank); polled, as under load that can take seconds.
  await expect.poll(() => borders(page), { timeout: 10000 }).toEqual({ start: null, end: 1500 });
  await page.waitForTimeout(2000); // the 1900 archive header has arrived
  expect(await era(page)).toBe('blaeu');
  expect(await borders(page)).toEqual({ start: null, end: 1500 });
  expect((await sourceTiles(page)).end).toBe(archiveTiles(page, 1500, 'lines'));
  await idle(page);
  const shown = await sourceNames(page);
  expect(shown.length).toBeGreaterThan(0);
  const [of1500, of1900] = [fileNames(1500), fileNames(1900)];
  for (const n of shown) expect(of1500.has(n), n).toBe(true);
  expect(shown.some((n) => !of1900.has(n))).toBe(true);
});

test('two quick year changes end with the borders and the archives of the second', async ({ page }) => {
  await open(page, '#y=1000,1200');
  await page.locator('#eras button', { hasText: '20th c.' }).click(); // the 1900 snapshot
  await page.locator('#eras button', { hasText: 'Early modern' }).click(); // 1500-1799
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('blaeu');
  await expect.poll(() => borders(page), { timeout: 5000 }).toEqual({ start: 1500, end: 1783 });
  await page.waitForTimeout(1000); // a late load of the first change would set its archives by now
  expect(await borders(page)).toEqual({ start: 1500, end: 1783 });
  expect(await sourceTiles(page)).toEqual({ start: archiveTiles(page, 1500, 'lines'), end: archiveTiles(page, 1783, 'lines'), areas: archiveTiles(page, 1783, 'areas') });
  await idle(page);
  const shown = await sourceNames(page);
  expect(shown.length).toBeGreaterThan(0);
  const of1783 = fileNames(1783);
  for (const n of shown) expect(of1783.has(n), n).toBe(true);
});

test('a range inside one snapshot leaves the start source empty', async ({ page }) => {
  await open(page, '#y=1600,1700'); // both ends in the 1500 snapshot
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1500 });
  await idle(page);
  expect((await sourceTiles(page)).start).toBe(EMPTY_TILES);
  const [start, end] = await sourceCounts(page);
  expect(start).toBe(0);
  expect(end).toBeGreaterThan(0);
});

test('an era shortcut sets its style without the 250 ms wait of a drag', async ({ page }) => {
  await open(page); // All: the today style
  // Timers of 250 ms (the drag wait) never run from now on; the shortcut must not need one.
  await page.evaluate(() => {
    const orig = window.setTimeout;
    window.setTimeout = (fn, ms, ...args) => (ms === 250 ? 0 : orig(fn, ms, ...args));
  });
  await page.locator('#eras button', { hasText: 'Middle Ages' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('mappa');
  expect(await bodyEra(page)).toBe('mappa');
});

test('an era change sets the marker filters once', async ({ page }) => {
  await open(page);
  // cities.json is in: the city names show.
  await expect.poll(() => page.evaluate(async () => (await window.histmap.map.getSource('cities').getData()).features.length))
    .toBeGreaterThan(0);
  await page.evaluate(() => {
    const { map } = window.histmap;
    window.setFilterCalls = 0;
    const orig = map.setFilter.bind(map);
    map.setFilter = (...args) => {
      window.setFilterCalls++;
      return orig(...args);
    };
  });
  await page.locator('#eras button', { hasText: 'Early modern' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('blaeu');
  await page.waitForTimeout(1000); // syncCities and any late filter update have run
  expect(await page.evaluate(() => window.setFilterCalls)).toBe(2); // circles + labels
});

test('ready waits for the first border load, and the loading bar shows during it', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.route('**/borders/tiles/1783.lines.pmtiles', async (r) => {
    await new Promise((done) => setTimeout(done, 1500));
    await r.continue().catch(() => {}); // the page can be closed by then
  });
  const held = page.waitForRequest('**/borders/tiles/1783.lines.pmtiles');
  await page.goto('/#y=1600,1790');
  await held;
  await page.waitForTimeout(500); // still held for about 1 s
  expect(await page.evaluate(() => window.histmap.ready)).toBe(false);
  await expect(page.locator('#loading')).toBeVisible();
  await page.waitForFunction(() => window.histmap.ready === true);
  expect(await borders(page)).toEqual({ start: 1500, end: 1783 });
  await expect(page.locator('#loading')).toBeHidden();
});

test('changing only the start handle sets only the start source', async ({ page }) => {
  await noPrefetch(page); // why: the idle-time prefetch would request archives too
  const files = [];
  page.on('request', (r) => { if (r.url().includes('/borders/')) files.push(r.url().split('/borders/')[1]); });
  await open(page, '#y=1500,1783');
  await expect.poll(() => borders(page)).toEqual({ start: 1500, end: 1783 });
  await page.evaluate(() => {
    const { map } = window.histmap;
    // A border source is set by making it again (main.js setBorderTiles).
    window.setCalls = [];
    const orig = map.addSource.bind(map);
    map.addSource = (id, source) => { window.setCalls.push([id, source.tiles]); return orig(id, source); };
  });
  const before = files.length;
  // The start handle moves to the end handle: both ends lie in the 1783 snapshot, the era stays.
  const to = await page.evaluate(() => document.getElementById('to').value);
  await setPositions(page, Number(to), Number(to));
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1783 });
  expect(await page.evaluate(() => window.setCalls)).toEqual([['borders-start', [EMPTY_TILES]]]);
  // The layers on the start source are back in their place, on the new source.
  expect(await page.evaluate(() => window.histmap.map.getLayersOrder().filter((l) => window.histmap.map.getLayer(l).source === 'borders-start')))
    .toEqual(['borders-start']);
  expect(await page.evaluate(() => { const o = window.histmap.map.getLayersOrder(); return o.indexOf('borders-start') + 1 === o.indexOf('borders-end'); })).toBe(true);
  expect(files.length).toBe(before); // no border archive is requested again
});

test('every era requests an areas archive', async ({ page }) => {
  const files = [];
  page.on('request', (r) => { if (r.url().includes('/borders/')) files.push(r.url().split('/borders/')[1]); });
  await open(page, '#y=1800,1880');
  await expect.poll(() => era(page)).toBe('imperial');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1783 });
  await expect.poll(() => files.some((f) => f.endsWith('.areas.pmtiles'))).toBe(true);
  expect(await page.evaluate(() => window.histmap.borderSource('areas'))).toBe('borders-areas');

  files.length = 0;
  await page.goto('about:blank'); // a new load, not a hash change
  await page.goto('/#y=1600,1700');
  await page.waitForFunction(() => window.histmap?.ready === true);
  await expect.poll(() => era(page)).toBe('blaeu');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1500 });
  await expect.poll(() => files.some((f) => f.endsWith('.areas.pmtiles'))).toBe(true); // the wash lies on the areas
  const wash = await page.evaluate(() => window.histmap.map.getLayer('blaeu-wash').source);
  expect(wash).toBe('borders-areas');

  files.length = 0;
  await page.goto('about:blank'); // a new load, not a hash change
  await page.goto('/#y=1000,1200');
  await page.waitForFunction(() => window.histmap?.ready === true);
  await expect.poll(() => era(page)).toBe('mappa');
  await expect.poll(() => borders(page)).not.toBeNull();
  await expect.poll(() => files.some((f) => f.endsWith('.lines.pmtiles'))).toBe(true);
  await expect.poll(() => files.some((f) => f.endsWith('.areas.pmtiles'))).toBe(true); // the fills lie on the areas
  expect(await page.evaluate(() => window.histmap.map.getLayer('fills').source)).toBe('borders-areas');
});

test('the today strategy map loads the areas, the terrain raster and the relief tiles', async ({ page }) => {
  const urls = [];
  page.on('request', (r) => urls.push(r.url()));
  await open(page, '#lat=42&lon=24&z=5&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1900 });
  await expect.poll(() => urls.some((u) => u.endsWith('/borders/tiles/1900.areas.pmtiles'))).toBe(true);
  await expect.poll(() => urls.some((u) => u.includes('/terrain/ne2.pmtiles'))).toBe(true);
  await expect.poll(() => urls.some((u) => u.startsWith('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'))).toBe(true);
  const style = await page.evaluate(() => {
    const { map } = window.histmap;
    return { fills: map.getLayer('fills')?.source, hillshade: map.getLayer('hillshade')?.type, font: map.getLayoutProperty('country-names', 'text-font') };
  });
  expect(style).toEqual({ fills: 'borders-areas', hillshade: 'hillshade', font: ['Cinzel Regular'] });
  // The fills are drawn: the area features reach the tiles.
  await expect.poll(() => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: ['fills'] }).length)).toBeGreaterThan(0);
});

test('missing terrain raster: ready, no message, the today style without the raster on the land tone', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/terrain/ne2.pmtiles', (r) => r.fulfill({ status: 404 }));
  await open(page, '#lat=42&lon=24&z=4&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  const style = await page.evaluate(() => {
    const { map } = window.histmap;
    return { ne2: Boolean(map.getSource('ne2')), terrain: Boolean(map.getLayer('terrain')), background: map.getPaintProperty('background', 'background-color'), fills: Boolean(map.getLayer('fills')) };
  });
  expect(style).toEqual({ ne2: false, terrain: false, background: '#c4b98f', fills: true });
  await expect(page.locator('#message')).toBeHidden();
  expect(errors).toEqual([]);
});

test('relief tiles that cannot be reached: one request, flat relief, no message', async ({ page }) => {
  const relief = [];
  page.on('request', (r) => { if (r.url().includes('elevation-tiles-prod')) relief.push(r.url()); });
  await open(page, '#lat=42&lon=24&z=6&y=2000,2024', { reliefDown: true });
  await expect.poll(() => era(page)).toBe('today');
  await page.evaluate(() => new Promise((r) => (window.histmap.map.loaded() ? r() : window.histmap.map.once('idle', r))));
  expect(await page.evaluate(() => Boolean(window.histmap.map.getLayer('hillshade')))).toBe(true);
  expect(relief.length).toBe(1); // the other tiles waited for the first and got flat tiles
  await expect(page.locator('#message')).toBeHidden();
});

test('missing terrain raster in an older era: ready, no message, the era on its paper', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/terrain/ne2.pmtiles', (r) => r.fulfill({ status: 404 }));
  await open(page, '#lat=48&lon=10&z=4&y=1600,1700');
  await expect.poll(() => era(page)).toBe('blaeu');
  const style = await page.evaluate(() => {
    const { map } = window.histmap;
    return { ne2: Boolean(map.getSource('ne2')), terrain: Boolean(map.getLayer('terrain')), background: map.getPaintProperty('background', 'background-color'), fills: Boolean(map.getLayer('fills')), hillshade: Boolean(map.getLayer('hillshade')) };
  });
  expect(style).toEqual({ ne2: false, terrain: false, background: '#f3e9d2', fills: true, hillshade: true });
  await expect(page.locator('#message')).toBeHidden();
  expect(errors).toEqual([]);
});

test('relief host down in an older era: flat relief, no message', async ({ page }) => {
  const relief = [];
  page.on('request', (r) => { if (r.url().includes('elevation-tiles-prod')) relief.push(r.url()); });
  await open(page, '#lat=48&lon=10&z=5&y=1600,1700', { reliefDown: true });
  await expect.poll(() => era(page)).toBe('blaeu');
  await page.evaluate(() => new Promise((r) => (window.histmap.map.loaded() ? r() : window.histmap.map.once('idle', r))));
  expect(await page.evaluate(() => Boolean(window.histmap.map.getLayer('hillshade')))).toBe(true);
  expect(relief.length).toBe(1); // the other tiles waited for the first and got flat tiles
  await expect(page.locator('#message')).toBeHidden();
});

test('a peoples area has no fill in an older era; a state has one', async ({ page }) => {
  // The sample 1500 snapshot (shown for 1600-1700) has one peoples area: Arabs (peoples.js).
  await open(page, '#lat=24&lon=45&z=3&y=1600,1700');
  await expect.poll(() => era(page)).toBe('blaeu');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1500 });
  const areas = () => page.evaluate(() => {
    const features = window.histmap.map.querySourceFeatures(window.histmap.borderSource('areas'), { sourceLayer: 'areas' });
    const of = (name) => features.filter((f) => f.properties.name === name).map((f) => 'ic' in f.properties);
    return { arabs: [...new Set(of('Arabs'))], ottomans: [...new Set(of('Ottoman Empire'))] };
  });
  await expect.poll(async () => (await areas()).arabs.length).toBeGreaterThan(0);
  expect(await areas()).toEqual({ arabs: [false], ottomans: [true] });
});

test('the province lines file loads only from zoom 3, the province names only from zoom 4', async ({ page }) => {
  const lines = [];
  page.on('request', (r) => { if (r.url().endsWith('/provinces-lines.json')) lines.push(r.url()); });
  await open(page, '#lat=42&lon=24&z=1.5&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  await page.waitForTimeout(300);
  expect(lines).toEqual([]);
  const names = () => page.evaluate(async () => (await window.histmap.map.getSource('provinces').getData()).features.length);
  expect(await names()).toBe(0);
  await page.evaluate(() => window.histmap.map.jumpTo({ zoom: 3.5 }));
  await expect.poll(() => lines.length).toBe(1);
  expect(await names()).toBe(0);
  await page.evaluate(() => window.histmap.map.jumpTo({ zoom: 4 }));
  await expect.poll(names).toBeGreaterThan(0);
  await expect.poll(() => lines.length).toBe(1);
  await expect.poll(() => page.evaluate(() => window.histmap.map.querySourceFeatures('province-lines').length)).toBeGreaterThan(0);
  // Once per style: more zoom changes load nothing more.
  await page.evaluate(() => window.histmap.map.jumpTo({ zoom: 5 }));
  await page.waitForTimeout(300);
  expect(lines.length).toBe(1);
});

test('a failed province lines load is tried again at the next zoom change', async ({ page }) => {
  let n = 0;
  await page.route('**/provinces-lines.json', (r) => (++n === 1 ? r.fulfill({ status: 503 }) : r.continue()));
  await open(page, '#lat=42&lon=24&z=1.5&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  await page.evaluate(() => window.histmap.map.jumpTo({ zoom: 4 }));
  await expect.poll(() => n).toBe(1);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.histmap.map.jumpTo({ zoom: 4.5 }));
  await expect.poll(() => n).toBe(2);
  await expect.poll(() => page.evaluate(() => window.histmap.map.querySourceFeatures('province-lines').length)).toBeGreaterThan(0);
  await expect(page.locator('#message')).toBeHidden();
});

test('the Imperial year global state follows the end of the range', async ({ page }) => {
  await open(page, '#y=1800,1880');
  await expect.poll(() => era(page)).toBe('imperial');
  const year = () => page.evaluate(() => ({ global: window.histmap.map.getGlobalState().year, to: window.histmap.state.to }));
  await expect.poll(year).toEqual({ global: 1880, to: 1880 });
  await setPositions(page, 760, 810); // 1810-1860
  await expect.poll(year).toEqual({ global: 1860, to: 1860 });
});

/** Records the `year` global state at every frame that has the old-water layer (Plan I task 8). */
const recordYears = (page) => page.evaluate(() => {
  const { map } = window.histmap;
  window.oldWaterYears = [];
  map.on('render', () => {
    if (map.getLayer('old-water')) window.oldWaterYears.push(map.getGlobalState().year);
  });
});
const recordedYears = (page) => page.evaluate(() => window.oldWaterYears);

test('the old water: every frame of an older era style has the end year, after a full style load', async ({ page }) => {
  await open(page, '#globe=moon&y=1600,1700');
  await recordYears(page);
  await page.selectOption('#globe', 'earth'); // showGlobe: setStyle without diff
  await page.waitForFunction(() => window.histmap.ready === true && !!window.histmap.map.getLayer('old-water'));
  expect(await era(page)).toBe('blaeu');
  await page.evaluate(() => window.histmap.map.jumpTo({ center: [5.5, 52.5], zoom: 5 }));
  // The source loads (the built ?url path works in MapLibre's worker).
  await expect.poll(() => page.evaluate(() => window.histmap.map.querySourceFeatures('old-water').length), { timeout: 10000 })
    .toBeGreaterThan(0);
  const years = await recordedYears(page);
  expect(years.length).toBeGreaterThan(0);
  expect(new Set(years)).toEqual(new Set([1700]));
});

test('the old water: every frame of an older era style has the end year, after a style diff', async ({ page }) => {
  await open(page);
  expect(await era(page)).toBe('today');
  await recordYears(page);
  await setPositions(page, 650, 700); // 1600-1700: settle sets the Blaeu style with a diff
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('blaeu');
  await page.waitForFunction(() => window.histmap.map.loaded());
  const years = await recordedYears(page);
  expect(years.length).toBeGreaterThan(0);
  expect(new Set(years)).toEqual(new Set([1700]));
});

test('an era change on the Moon applies on the way back to Earth', async ({ page }) => {
  await open(page);
  await page.locator('#eras button', { hasText: '19th c.' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('imperial');
  await page.selectOption('#globe', 'moon');
  await page.waitForFunction(() => window.histmap.ready === true && !!window.histmap.map.getSource('basemap'));
  await page.locator('#eras button', { hasText: '20th c.' }).click();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => !!window.histmap.map.getSource('borders-end'))).toBe(false);
  expect(await page.evaluate(() => document.body.dataset.era)).toBeUndefined();
  await page.selectOption('#globe', 'earth');
  await page.waitForFunction(() => window.histmap.ready === true && !!window.histmap.map.getSource('borders-end'));
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('pictorial');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1900 });
});

test('missing border data: a message, the era style, and the markers still work', async ({ page }) => {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await open(page, '', { fail: '**/borders/**' });
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
  expect(await era(page)).toBe('today');
  expect(await bodyEra(page)).toBe('today');
  const before = errors.length;
  for (const [label, id] of [['Early modern', 'blaeu'], ['20th c.', 'pictorial'], ['Middle Ages', 'mappa']]) {
    await page.locator('#eras button', { hasText: label }).click();
    await expect.poll(() => era(page), { timeout: 5000 }).toBe(id);
    expect(await bodyEra(page)).toBe(id);
  }
  await page.waitForTimeout(500);
  // At most one index request (and its error) per settled range change.
  expect(errors.length - before).toBeLessThanOrEqual(3);
  expect(await borders(page)).toBeNull();
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
  await clickMarker(page);
});

test('one missing snapshot archive: a message, then the other snapshots still load', async ({ page }) => {
  await open(page, '', { fail: '**/borders/tiles/1900.lines.pmtiles' }); // "All" ends in the 1900 snapshot
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
  expect(await borders(page)).toBeNull();
  expect(await era(page)).toBe('today');
  await page.locator('#eras button', { hasText: 'Early modern' }).click(); // 1500-1799
  await expect.poll(() => borders(page)).toEqual({ start: 1500, end: 1783 });
  await expect(page.locator('#message')).toBeHidden(); // the borders work again
  expect(await era(page)).toBe('blaeu');
  await clickMarker(page);
});

test('an areas archive that fails: the message shows once and the border sources are empty', async ({ page }) => {
  await open(page, '#y=1800,1880', { fail: '**/*.areas.pmtiles' }); // Imperial has the areas source
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
  expect(await era(page)).toBe('imperial');
  expect(await borders(page)).toBeNull();
  await idle(page);
  expect(await sourceTiles(page)).toEqual({ start: EMPTY_TILES, end: EMPTY_TILES, areas: EMPTY_TILES });
  expect(await sourceCounts(page)).toEqual([0, 0, 0]);
  await expect(page.locator('#message')).toHaveCount(1);
  await clickMarker(page);
});

test('a snapshot whose archives fail: message, empty sources, markers; a year in 1900 clears the message', async ({ page }) => {
  await open(page, '#y=1600,1790', { fail: '**/borders/tiles/1783.*' });
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
  expect(await borders(page)).toBeNull();
  await idle(page);
  expect(await sourceTiles(page)).toEqual({ start: EMPTY_TILES, end: EMPTY_TILES, areas: EMPTY_TILES });
  expect(await sourceCounts(page)).toEqual([0, 0, 0]);
  await clickMarker(page);
  await page.locator('#eras button', { hasText: '20th c.' }).click(); // 1900-1999: the 1900 snapshot
  // why: 15 s: with several pages at once the era change and the border load take 3 to 6 s (5 s failed in 3 of 40 runs with 5 workers)
  await expect.poll(() => borders(page), { timeout: 15000 }).toEqual({ start: null, end: 1900 });
  await expect(page.locator('#message')).toBeHidden();
  // why: polled: MapLibre gives a source made with `tiles` its `tiles` after one animation frame (it failed in 5 of 40 parallel runs)
  await expect.poll(async () => (await sourceTiles(page)).end).toBe(archiveTiles(page, 1900, 'lines'));
  await expect.poll(async () => (await sourceCounts(page))[1], { timeout: 15000 }).toBeGreaterThan(0);
});

test('an archive that fails after borders have shown: message and empty sources inside one era', async ({ page }) => {
  await open(page, '#y=1600,1700', { fail: '**/borders/tiles/1783.*' }); // Blaeu, the 1500 snapshot
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1500 });
  await idle(page);
  expect((await sourceCounts(page))[1]).toBeGreaterThan(0);
  await setPositions(page, 650, 745); // 1600-1790: the end snapshot 1783 fails; the era stays
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
  expect(await era(page)).toBe('blaeu');
  await expect.poll(() => sourceTiles(page)).toEqual({ start: EMPTY_TILES, end: EMPTY_TILES, areas: EMPTY_TILES });
  await idle(page);
  expect(await borders(page)).toBeNull();
  expect(await sourceCounts(page)).toEqual([0, 0, 0]);
});

test('a quick change after a failed load, while tiles load: no old start lines stay', async ({ page }) => {
  let slow = false;
  await page.route('**/borders/tiles/1900.lines.pmtiles', async (r) => {
    if (slow) await new Promise((done) => setTimeout(done, 1500));
    await r.continue().catch(() => {}); // the page can be closed by then
  });
  await open(page, '#y=1600,2024', { fail: '**/borders/tiles/1783.*' }); // today: start 1500, end 1900
  await expect.poll(() => borders(page)).toEqual({ start: 1500, end: 1900 });
  await idle(page);
  // New end tiles now load slowly, so tiles load while the sources change.
  slow = true;
  await page.evaluate(() => window.histmap.map.jumpTo({ zoom: window.histmap.map.getZoom() + 1.5 }));
  await setPositions(page, 745, 1000); // start 1790: the 1783 snapshot fails
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
  await setPositions(page, 910, 1000); // start 1950: both ends in the 1900 snapshot
  await expect.poll(() => borders(page), { timeout: 10000 }).toEqual({ start: null, end: 1900 });
  expect(await sourceTiles(page)).toEqual({ start: EMPTY_TILES, end: archiveTiles(page, 1900, 'lines'), areas: archiveTiles(page, 1900, 'areas') });
  await expect(page.locator('#message')).toBeHidden();
});

/** Records at each animation frame the rendered features of the shown layers of the end and the areas
 *  sources, and the ids of those sources. A layer below the background does not show (main.js parks the
 *  layers of a new snapshot there until its tiles are in). */
const recordFrames = (page) => page.evaluate(() => {
  const { map } = window.histmap;
  window.borderFrames = [];
  window.stopFrames = false;
  const step = () => {
    const order = map.getLayersOrder();
    const bottom = order.indexOf('background');
    const shown = (prefix) => order.filter((id, i) => i > bottom && map.getLayer(id).source?.startsWith(prefix));
    const count = (layers) => (layers.length ? map.queryRenderedFeatures({ layers }).length : 0);
    const [end, areas] = [shown('borders-end'), shown('borders-areas')];
    const sources = [...new Set([...end, ...areas].map((id) => map.getLayer(id).source))].sort().join(',');
    window.borderFrames.push({ end: count(end), areas: count(areas), sources });
    if (!window.stopFrames) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
});
const recordedFrames = (page) => page.evaluate(() => {
  window.stopFrames = true;
  return window.borderFrames;
});
/** The runs of equal border sources in `frames`: one entry per change. */
const sourceRuns = (frames) => frames.map((f) => f.sources).filter((s, i, all) => i === 0 || s !== all[i - 1]);

/** The archives of `year` answer 300 ms late, each request. */
const slowArchives = (page, year) => page.route(`**/borders/tiles/${year}.*`, async (r) => {
  await new Promise((done) => setTimeout(done, 300));
  await r.continue().catch(() => {}); // the page can be closed by then
});

test('a year change keeps the old borders and fills on screen until the new ones are in', async ({ page }) => {
  test.slow(); // why: a rendered-feature query in every frame (slow on a loaded machine)
  await open(page, '#y=1600,1700'); // Blaeu: end and areas from the 1500 snapshot
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1500 });
  await idle(page);
  await slowArchives(page, 1783);
  await recordFrames(page);
  await setPositions(page, 650, 745); // 1600-1790: end and areas from the 1783 snapshot
  await expect.poll(() => borders(page), { timeout: 30000 }).toEqual({ start: 1500, end: 1783 });
  await idle(page);
  const frames = await recordedFrames(page);
  expect(frames.length).toBeGreaterThan(10);
  expect(frames.filter((f) => f.end === 0 || f.areas === 0)).toEqual([]); // no frame without borders or fills
  const runs = sourceRuns(frames);
  expect(runs.length).toBe(2); // the old sources until the swap, then the new ones
  const shown = await sourceNames(page);
  expect(shown.length).toBeGreaterThan(0);
  const of1783 = fileNames(1783);
  for (const n of shown) expect(of1783.has(n), n).toBe(true);
});

test('an era change keeps the old borders and fills on screen until the new ones are in', async ({ page }) => {
  test.slow(); // why: a rendered-feature query in every frame (slow on a loaded machine)
  await open(page, '#y=1600,1700'); // Blaeu, the 1500 snapshot
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1500 });
  await idle(page);
  await slowArchives(page, 1783);
  await recordFrames(page);
  await page.locator('#eras button', { hasText: '19th c.' }).click(); // Imperial, the 1783 snapshot
  await expect.poll(() => era(page)).toBe('imperial');
  await expect.poll(() => borders(page), { timeout: 30000 }).toEqual({ start: null, end: 1783 });
  await idle(page);
  const frames = await recordedFrames(page);
  expect(frames.filter((f) => f.end === 0 || f.areas === 0)).toEqual([]);
  expect(sourceRuns(frames).length).toBe(2);
  // The Imperial layers are in their place: the band above the fills, the names above the borders.
  const order = await page.evaluate(() => window.histmap.map.getLayersOrder().map((id) => id.replace(/~\d+$/, '')));
  expect(order.indexOf('background')).toBe(0);
  expect(order.indexOf('imperial-border-band')).toBeGreaterThan(order.indexOf('fills'));
  expect(order.indexOf('country-names')).toBeGreaterThan(order.indexOf('borders-end'));
  expect(order.filter((id) => id === 'country-names')).toHaveLength(1);
});

test('the palette check of an areas archive is off the critical path, and still warns', async ({ page }) => {
  const file = readFileSync(new URL('../../public/sample/borders/tiles/1783.areas.pmtiles', import.meta.url));
  const metaOffset = Number(file.readBigUInt64LE(24));
  const warnings = [];
  page.on('console', (m) => { if (m.type() === 'warning') warnings.push(m.text()); });
  let asked = false;
  let answered = false;
  await page.route('**/borders/tiles/1783.areas.pmtiles', async (r) => {
    if (!(r.request().headers().range ?? '').startsWith(`bytes=${metaOffset}-`)) return r.continue().catch(() => {});
    asked = true;
    await new Promise((done) => setTimeout(done, 6000));
    answered = true;
    // Metadata of another palette: the check warns.
    return r.fulfill({ status: 206, body: gzipSync(JSON.stringify({ name: 'areas', palette: 'other' })) }).catch(() => {});
  });
  await open(page, '#y=1600,1790'); // Blaeu: the 1783 areas
  expect(await borders(page)).toEqual({ start: 1500, end: 1783 });
  expect((await sourceTiles(page)).areas).toBe(archiveTiles(page, 1783, 'areas'));
  expect(answered).toBe(false); // the borders showed before the metadata came
  await expect.poll(() => asked).toBe(true);
  await expect.poll(() => warnings.some((w) => w.includes('1783.areas.pmtiles have palette other')), { timeout: 10000 }).toBe(true);
});

/** The border archive requests of the page, as "<file> <range>". */
const archiveRequests = (page) => {
  const asked = [];
  page.on('request', (r) => { if (r.url().includes('/borders/tiles/')) asked.push(`${r.url().split('/tiles/')[1]} ${r.headers().range}`); });
  return asked;
};

test('in idle time the archives of the next era buttons open and their tiles of the view load', async ({ page }) => {
  const asked = archiveRequests(page);
  // Early modern with both ends in the 1783 snapshot; the next buttons: Middle Ages (the 117 snapshot, the
  // first of the sample, with fills) and 19th c. (1783).
  await open(page, '#y=1790,1799');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1783 });
  for (const part of ['lines', 'areas']) {
    // The header, then tiles.
    await expect.poll(() => asked.filter((a) => a.startsWith(`117.${part}.pmtiles`)).length, { timeout: 10000 }).toBeGreaterThan(2);
  }
});

test('the prefetch starts once the borders show, also when the map is idle before that', async ({ page }) => {
  // The 1783 archive headers come late: the map is idle before the borders show.
  await page.route('**/borders/tiles/1783.*', async (r) => {
    if ((r.request().headers().range ?? '').startsWith('bytes=0-')) await new Promise((done) => setTimeout(done, 1500));
    await r.continue().catch(() => {});
  });
  const asked = archiveRequests(page);
  await open(page, '#y=1790,1799');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1783 });
  await expect.poll(() => asked.filter((a) => a.startsWith('117.areas.pmtiles')).length, { timeout: 10000 }).toBeGreaterThan(2);
});

/** The first [offset, length] of each request of `file` in `asked`. */
const rangesOf = (asked, file) => asked.filter((a) => a.startsWith(`${file} `)).map((a) => a.split(' ')[1]);

test('the prefetch loads the start and end archives of the next buttons, areas first, and their tiles of the view', async ({ page }) => {
  const asked = archiveRequests(page);
  // 19th c. in the 1783 snapshot; the next buttons: Early modern (start 1500, end 1783) and 20th c. (1900).
  await open(page, '#y=1800,1899');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1783 });
  // The start snapshot of Early modern: its lines archive, the header and then tiles.
  await expect.poll(() => rangesOf(asked, '1500.lines.pmtiles').filter((r) => r !== 'bytes=0-16383').length, { timeout: 10000 }).toBeGreaterThan(0);
  // The end snapshot of 20th c.: both parts, the areas first.
  for (const part of ['areas', 'lines']) {
    await expect.poll(() => rangesOf(asked, `1900.${part}.pmtiles`).filter((r) => r !== 'bytes=0-16383').length, { timeout: 10000 }).toBeGreaterThan(0);
  }
  const first = (file) => asked.findIndex((a) => a.startsWith(`${file} `));
  expect(first('1900.areas.pmtiles')).toBeLessThan(first('1900.lines.pmtiles'));
});

test('in idle time, after the next buttons, every other era button loads: all entries first, then the tiles of the view', async ({ page }) => {
  const asked = archiveRequests(page);
  // Antiquity in the 117 snapshot (the first of the sample); its next button (Middle Ages) is 117 too. The other
  // buttons: Early modern (1500, 1783), 19th c. (1783), 20th c. and Today (1900).
  await open(page, '#y=-500,400');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 117 });
  // why: 1500.lines too: with Antiquity in 117, Early modern is the one button that needs the 1500 snapshot
  const files = ['1500.lines', '1783.lines', '1783.areas', '1900.lines', '1900.areas'];
  const tilesOf = (file) => rangesOf(asked, `${file}.pmtiles`).filter((r) => r !== 'bytes=0-16383');
  for (const file of files) await expect.poll(() => tilesOf(file).length, { timeout: 15000 }).toBeGreaterThan(0);
  // The entry (header, root, metadata) of every other archive comes before the tiles of any of them.
  const index = (file, entry) => asked.findIndex((a) => a.startsWith(`${file}.pmtiles `) && (a.endsWith(' bytes=0-16383') === entry));
  expect(Math.max(...files.map((f) => index(f, true)))).toBeLessThan(Math.min(...files.map((f) => index(f, false))));
  // The nearest era first: Early modern and 19th c. (1783) before 20th c. and Today (1900).
  const firstTile = (year) => Math.min(index(`${year}.lines`, false), index(`${year}.areas`, false));
  expect(firstTile(1783)).toBeLessThan(firstTile(1900));
});

test('in idle time the drawings of the other eras are made; a click into a far era then makes none', async ({ page }) => {
  await page.addInitScript(() => {
    window.svgRasters = 0; // the drawings are SVG images made into bitmaps (drawings/index.js rasterise)
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (this.src.startsWith('data:image/svg+xml')) window.svgRasters++;
      return decode.call(this);
    };
  });
  await open(page); // Today: its next era is Pictorial; Antiquity (Ptolemaic) is the farthest
  await expect.poll(() => borders(page)).not.toBeNull();
  await idle(page);
  // Until no drawing is made for 2 s.
  let last = -1;
  await expect.poll(async () => {
    const n = await page.evaluate(() => window.svgRasters);
    const done = n > 0 && n === last;
    last = n;
    return done;
  }, { intervals: [2000], timeout: 60000 }).toBe(true);
  const before = await page.evaluate(() => window.svgRasters);
  await page.locator('#eras button', { hasText: 'Antiquity' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('ptolemaic');
  await expect.poll(() => borders(page), { timeout: 10000 }).not.toBeNull();
  await idle(page);
  expect(await page.evaluate(() => window.svgRasters)).toBe(before);
});

/** The glyph PBFs, web font files and old-water files that the page requests, as decoded paths. */
const assetRequests = (page) => {
  const asked = [];
  page.on('request', (r) => {
    const path = decodeURIComponent(new URL(r.url()).pathname);
    if (/\/fonts\/.+\.pbf$|\.woff2?$|old-water/.test(path)) asked.push(path);
  });
  return asked;
};
/** The Mappa style's own assets: the glyphs of its blackletter names and of its city names (and no web font). */
const MAPPA_ASSET = /UnifrakturMaguntia|unifrakturmaguntia|EB Garamond Italic/;

test('no prefetch on a hidden page; it starts when the page shows', async ({ page }) => {
  await page.addInitScript(() => {
    window.pageHidden = true;
    Object.defineProperty(document, 'hidden', { get: () => window.pageHidden });
  });
  const asked = archiveRequests(page);
  const files = assetRequests(page);
  await open(page, '#y=1790,1799');
  await idle(page);
  await page.waitForTimeout(1500);
  expect(asked.filter((a) => a.startsWith('117.'))).toEqual([]); // the archives of the next button (Middle Ages)
  expect(files.filter((a) => MAPPA_ASSET.test(a))).toEqual([]); // no glyph or font of the next era either
  await page.evaluate(() => {
    window.pageHidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => asked.filter((a) => a.startsWith('117.')).length, { timeout: 10000 }).toBeGreaterThan(2);
  await expect.poll(() => files.filter((a) => MAPPA_ASSET.test(a)).length, { timeout: 10000 }).toBeGreaterThan(0);
});

test('no prefetch with the data saver on', async ({ page }) => {
  await noPrefetch(page);
  const asked = archiveRequests(page);
  const files = assetRequests(page);
  await open(page, '#y=1790,1799');
  await idle(page);
  await page.waitForTimeout(1500);
  // Only the shown 1783 snapshot: no archive of another button, not even its entry.
  expect(asked.filter((a) => !a.startsWith('1783.'))).toEqual([]);
  // No glyph or web font of the next era (Middle Ages: Mappa) either.
  expect(files.filter((a) => MAPPA_ASSET.test(a))).toEqual([]);
});

test('in idle time the glyphs of the next eras load; a click into that era then requests none', async ({ page }) => {
  const asked = assetRequests(page);
  // Early modern (Blaeu); the next button Middle Ages has the Mappa style.
  await open(page, '#y=1790,1799');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1783 });
  // Every glyph range of the Mappa names before any click.
  await expect.poll(() => asked.filter((a) => a.includes('/fonts/UnifrakturMaguntia Regular/')).length, { timeout: 10000 }).toBe(6);
  await idle(page);
  await page.waitForTimeout(500);
  const before = asked.length;
  await page.locator('#eras button', { hasText: 'Middle Ages' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('mappa');
  await expect.poll(() => borders(page), { timeout: 10000 }).toEqual({ start: null, end: 117 }); // the first snapshot of the sample
  await idle(page);
  // The names are drawn with the prefetched glyphs: no glyph or font request of the Mappa style.
  await expect.poll(() => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: [window.histmap.borderLayer('country-names')] }).length))
    .toBeGreaterThan(0);
  expect(asked.slice(before).filter((a) => MAPPA_ASSET.test(a))).toEqual([]);
});

test('two era changes request old-water.json once, and the old water still shows', async ({ page }) => {
  const asked = assetRequests(page);
  await open(page, '#lat=52.5&lon=5.5&z=5&y=1790,1799'); // Blaeu, over the Zuiderzee
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1783 });
  for (const [label, id] of [['19th c.', 'imperial'], ['Middle Ages', 'mappa']]) {
    await page.locator('#eras button', { hasText: label }).click();
    await expect.poll(() => era(page), { timeout: 5000 }).toBe(id);
    await idle(page);
    await expect.poll(() => page.evaluate(() => window.histmap.map.querySourceFeatures('old-water').length), { timeout: 10000 })
      .toBeGreaterThan(0);
  }
  expect(asked.filter((a) => a.includes('old-water'))).toHaveLength(1);
});

test('a revisit of a snapshot reads its archives from memory: no border request', async ({ page }) => {
  await noPrefetch(page);
  await open(page, '#y=1600,1700'); // the 1500 snapshot
  await expect.poll(() => borders(page), { timeout: 10000 }).toEqual({ start: null, end: 1500 });
  await idle(page);
  await setPositions(page, 650, 745); // the 1783 snapshot
  await expect.poll(() => borders(page), { timeout: 10000 }).toEqual({ start: 1500, end: 1783 });
  await idle(page);
  const asked = archiveRequests(page);
  await setPositions(page, 650, 700); // back to the 1500 snapshot only
  await expect.poll(() => borders(page), { timeout: 10000 }).toEqual({ start: null, end: 1500 });
  await idle(page);
  // why: only the 1500 archives; a late palette check of the 1783 areas may still read its metadata
  expect(asked.filter((a) => a.startsWith('1500.'))).toEqual([]);
  const [start, end] = await sourceCounts(page);
  expect(start).toBe(0);
  expect(end).toBeGreaterThan(0);
});

test('the border message shows again after a globe change', async ({ page }) => {
  await open(page, '', { fail: '**/borders/**' });
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
  await page.selectOption('#globe', 'mars');
  await page.waitForFunction(() => window.histmap.ready === true && !!window.histmap.map.getSource('basemap'));
  await expect(page.locator('#message')).toBeHidden();
  await page.selectOption('#globe', 'earth');
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
});

test('the selection ring of another globe does not come to Earth', async ({ page }) => {
  await open(page, '#globe=moon');
  await clickMarker(page);
  await page.selectOption('#globe', 'earth');
  await page.waitForFunction(() => window.histmap.ready === true && !!window.histmap.map.getSource('borders-end'));
  await page.locator('#eras button', { hasText: 'Early modern' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('blaeu');
  const ring = await page.evaluate(async () => (await window.histmap.map.getSource('selected').getData()).features.length);
  expect(ring).toBe(0);
});

test('a marker opens the panel in the Blaeu era', async ({ page }) => {
  await open(page);
  await page.locator('#eras button', { hasText: 'Early modern' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('blaeu');
  await clickMarker(page);
});

test('the Pictorial era shows drawings that take no clicks', async ({ page }) => {
  const missing = [];
  page.on('console', (m) => {
    if (/image/i.test(m.text()) && /could not be loaded|missing/i.test(m.text())) missing.push(m.text());
  });
  await open(page, '#y=1900,1999');
  await expect.poll(() => era(page)).toBe('pictorial');
  await expect.poll(() => page.evaluate(async () => (await window.histmap.map.getSource('drawings').getData()).features.length))
    .toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: ['drawings'] }).length))
    .toBeGreaterThan(0);
  // A drawing in view with no marker within 40 px.
  const target = await page.evaluate(() => {
    const { map } = window.histmap;
    for (const f of map.queryRenderedFeatures({ layers: ['drawings'] })) {
      const p = map.project(f.geometry.coordinates);
      const near = map.queryRenderedFeatures([[p.x - 40, p.y - 40], [p.x + 40, p.y + 40]], { layers: ['items-circles'] });
      if (near.length === 0) return { x: p.x, y: p.y };
    }
    return null;
  });
  expect(target).not.toBeNull();
  const box = await page.locator('#map canvas').boundingBox();
  await page.mouse.click(box.x + target.x, box.y + target.y);
  await page.waitForTimeout(300);
  await expect(page.locator('#info')).toBeHidden();
  await expect(page.locator('#wheel')).toBeHidden();
  expect(missing).toEqual([]);
});

/** The names of the rendered city labels. */
const cityLabels = (page) => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: ['city-labels'] })
  .map((f) => f.properties.name).sort());

test('the Early modern era shows the city names of the cities source, not the OpenFreeMap places', async ({ page }) => {
  await open(page, '#lat=45&lon=15&z=3&y=1500,1700');
  await expect.poll(() => era(page)).toBe('blaeu');
  const layer = await page.evaluate(() => window.histmap.map.getStyle().layers.find((l) => l.id === 'city-labels'));
  expect(layer.source).toBe('cities');
  const sources = await page.evaluate(() => window.histmap.map.getStyle().layers.map((l) => l['source-layer']));
  expect(sources).not.toContain('place');
  await expect.poll(() => cityLabels(page)).toContain('Roma');
  const names = await page.evaluate(async () => (await window.histmap.map.getSource('cities').getData()).features.map((f) => f.properties.name));
  for (const n of await cityLabels(page)) expect(names).toContain(n);
});

test('a range change renames a city: Constantinople in 1400, Kostantiniyye in 1700', async ({ page }) => {
  await open(page, '#lat=41&lon=29&z=4&y=1300,1400');
  await expect.poll(() => cityLabels(page)).toContain('Constantinople');
  await setPositions(page, 650, 700); // 1600-1700: the Blaeu style replaces the Mappa style
  // why: polled longer: on a loaded machine the new border tiles, which go first, delay the city tiles
  await expect.poll(() => cityLabels(page), { timeout: 10000 }).toContain('Kostantiniyye');
  expect(await cityLabels(page)).not.toContain('Constantinople');
});

test('the city names follow the end year of the range', async ({ page }) => {
  await open(page, '#lat=41&lon=29&z=4&y=1400,1500'); // starts before 1453, ends after it
  await expect.poll(() => cityLabels(page)).toContain('Kostantiniyye');
  expect(await cityLabels(page)).not.toContain('Constantinople');
});

test('the marker labels of cities give way to the era names; the markers stay', async ({ page }) => {
  // The sample tiles have no city items, so this checks the layer filters (cities.test.js checks the expression).
  await open(page, '#lat=48&lon=10&z=5&y=1500,1700');
  const filters = () => page.evaluate(() => {
    const { map } = window.histmap;
    return { circles: JSON.stringify(map.getFilter('items-circles')), labels: JSON.stringify(map.getFilter('items-labels')) };
  });
  /** True when the filter (JSON) has a `match` on `qid` that lists Istanbul (Q406). */
  const hidesIstanbul = (json) => {
    const has = (e) => Array.isArray(e) && ((e[0] === 'match' && Array.isArray(e[2]) && e[2].includes(406)) || e.some(has));
    return has(JSON.parse(json));
  };
  await expect.poll(async () => hidesIstanbul((await filters()).labels)).toBe(true);
  expect(hidesIstanbul((await filters()).circles)).toBe(false);
  // A filter change (a group off) keeps the rule.
  const before = (await filters()).circles;
  await page.locator('#groups input').first().click();
  await expect.poll(async () => (await filters()).circles).not.toBe(before);
  expect(hidesIstanbul((await filters()).labels)).toBe(true);
  // No era style, no era names: the Moon keeps all marker labels.
  await page.selectOption('#globe', 'moon');
  await page.waitForFunction(() => window.histmap.ready === true && !!window.histmap.map.getSource('basemap'));
  expect(hidesIstanbul((await filters()).labels)).toBe(false);
});

test('a city without an era name in the end year keeps its marker label', async ({ page }) => {
  // Istanbul (Q406) has no name before 667 BCE: its marker label stays; Byzantion from then.
  const labels = () => page.evaluate(() => JSON.parse(JSON.stringify(window.histmap.map.getFilter('items-labels'))));
  const listed = (e, qid) => Array.isArray(e) && ((e[0] === 'match' && Array.isArray(e[2]) && e[2].includes(qid)) || e.some((x) => listed(x, qid)));
  const hasMatch = (e) => Array.isArray(e) && ((e[0] === 'match' && Array.isArray(e[2])) || e.some(hasMatch));
  await open(page, '#lat=41&lon=29&z=4&y=-1100,-1000');
  await expect.poll(async () => hasMatch(await labels())).toBe(true); // other cities are named then
  expect(listed(await labels(), 406)).toBe(false);
  await page.goto('about:blank'); // a new load, not a hash change
  await open(page, '#lat=41&lon=29&z=4&y=-600,-500');
  await expect.poll(async () => listed(await labels(), 406)).toBe(true);
});

/** Opens with cities.json answered by `answer` (a route handler); collects page errors. */
async function openWithCities(page, answer) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/cities.json', answer);
  await open(page, '#lat=45&lon=15&z=3&y=1500,1700');
  await expect.poll(() => era(page)).toBe('blaeu');
  await page.waitForTimeout(500);
  return errors;
}
const citiesData = (page) => page.evaluate(async () => (await window.histmap.map.getSource('cities').getData()).features.length);

test('missing cities.json: no city labels, no message, and the markers still work', async ({ page }) => {
  const errors = await openWithCities(page, (r) => r.fulfill({ status: 404 }));
  expect(await citiesData(page)).toBe(0);
  expect(await cityLabels(page)).toEqual([]);
  await expect(page.locator('#message')).toBeHidden();
  await clickMarker(page);
  expect(errors).toEqual([]);
});

test('a malformed cities.json: no city labels, no message, no errors', async ({ page }) => {
  const errors = await openWithCities(page, (r) => r.fulfill({ json: { cities: [] } }));
  expect(await citiesData(page)).toBe(0);
  await expect(page.locator('#message')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a failed cities.json load is tried again at the next range change', async ({ page }) => {
  let failing = true;
  await openWithCities(page, (r) => (failing ? r.fulfill({ status: 404 }) : r.continue()));
  expect(await citiesData(page)).toBe(0);
  failing = false;
  await setPositions(page, 650, 690); // a new range: settle loads cities.json again
  await expect.poll(() => citiesData(page)).toBeGreaterThan(0);
});

/** Review screenshots per era (era-styles spec 7), like screens.spec.js; each era task adds its row. */
const ERA_SHOTS = [
  ['ptolemaic', '#lat=30&lon=25&z=2&y=-499,300'],
  ['mappa', '#lat=30&lon=20&z=2&y=500,1300'],
  ['blaeu', '#lat=30&lon=10&z=2&y=1500,1700'],
  ['imperial', '#lat=25&lon=20&z=2&y=1800,1880'],
  ['pictorial', '#lat=20&lon=15&z=2&y=1900,1950'],
  ['today', '#lat=25&lon=40&z=2&y=2000,2026'],
];

for (const [id, hash] of ERA_SHOTS) {
  test(`screens: the ${id} era`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, hash);
    await expect.poll(() => era(page)).toBe(id);
    await page.screenshot({ path: `test-results/screens/era-${id}.png` });
    expect(errors).toEqual([]);
  });
}

/** A point of the map canvas (CSS px) where the topmost marker or map name is a feature of `layer`,
 *  not under a panel; searched around each rendered feature. `name`: only that name; `bilingual`: only
 *  a name that differs from its English name. */
async function topPoint(page, layer, { name = null, bilingual = false } = {}) {
  return page.evaluate(([layer, name, bilingual]) => {
    const pass = (p) => (name === null || p.name === name) && (!bilingual || (p.en && p.name !== p.en));
    const { map } = window.histmap;
    const canvas = map.getCanvas();
    const box = canvas.getBoundingClientRect();
    const free = (x, y) => document.elementFromPoint(box.left + x, box.top + y) === canvas;
    const layers = ['items-circles', 'city-labels', 'province-names', 'country-names'].filter((id) => map.getLayer(id));
    for (const f of map.queryRenderedFeatures({ layers: [layer] })) {
      if (!pass(f.properties)) continue;
      // Whole pixels: the mouse moves to whole pixels too.
      const q = map.project(f.geometry.coordinates);
      const p = { x: Math.round(q.x), y: Math.round(q.y) };
      for (let dy = 0; dy <= 40; dy += 2) {
        for (let dx = -60; dx <= 60; dx += 3) {
          for (const y of [p.y + dy, p.y - dy]) {
            const x = p.x + dx;
            const top = map.queryRenderedFeatures([x, y], { layers })[0];
            if (top?.layer.id === layer && pass(top.properties) && free(x, y)) return { x, y, props: top.properties };
          }
        }
      }
    }
    return null;
  }, [layer, name, bilingual]);
}

/** Moves the mouse to a map point (CSS px of the canvas) in small steps, as a real mouse does. */
async function hoverAt(page, pt) {
  const box = await page.locator('#map canvas').boundingBox();
  await page.mouse.move(box.x + pt.x, box.y + pt.y, { steps: 4 });
}

test('the today era shows the province names and lines of the sample', async ({ page }) => {
  await open(page, '#lat=48.5&lon=11&z=6&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  const provinces = () => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: ['province-names'] })
    .map((f) => f.properties.name));
  await expect.poll(async () => (await provinces()).length).toBeGreaterThan(3);
  // Local names of the sample, not the English ones (Tirol, Wallonie, Luzern, Bayern, ...).
  const local = ['Tirol', 'Wallonie', 'Luzern', 'Bayern', 'Jihocesky', 'Bourgogne-Franche-Comte'];
  expect((await provinces()).some((n) => local.includes(n))).toBe(true);
  await expect.poll(() => page.evaluate(() => window.histmap.map.querySourceFeatures('province-lines').length)).toBeGreaterThan(0);
  // Hover on a province name: the local name with the English name in brackets.
  const pt = await topPoint(page, 'province-names', { bilingual: true });
  expect(pt).not.toBeNull();
  await hoverAt(page, pt);
  await expect(page.locator('#hover')).toHaveText(`${pt.props.name} (${pt.props.en})`);
  // Another era has no provinces.
  await page.locator('#eras button', { hasText: '19th c.' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('imperial');
  expect(await page.evaluate(() => !!window.histmap.map.getSource('provinces'))).toBe(false);
});

test('missing provinces.json: no province names, no message, no errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/provinces.json', (r) => r.fulfill({ status: 404 }));
  await open(page, '#lat=48.5&lon=11&z=6&y=2000,2024');
  await page.waitForTimeout(500);
  expect(await page.evaluate(async () => (await window.histmap.map.getSource('provinces').getData()).features.length)).toBe(0);
  await expect(page.locator('#message')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a click on a country name of the today map opens its page in the Countries tab', async ({ page }) => {
  await open(page, '#lat=40&lon=-3.5&z=5&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  await expect.poll(() => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: ['country-names'] })
    .map((f) => f.properties.name))).toContain('Kingdom of Spain');
  const at = await topPoint(page, 'country-names', { name: 'Kingdom of Spain' });
  const box = await page.locator('#map canvas').first().boundingBox();
  await page.mouse.click(box.x + at.x, box.y + at.y);
  await expect(page).toHaveURL(/\/country\/spain$/);
  await expect(page.locator('main h1')).toContainText('Spain');
});

test('a click on an old state opens its panel, and the panel opens its page', async ({ page }) => {
  await open(page, '#lat=39&lon=33&z=5&y=1600,1700'); // Anatolia, with the borders of 1500
  await expect.poll(() => era(page)).toBe('blaeu');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1500 });
  await idle(page);
  // A place on the land of the state without a marker near it: the click on a marker is for the marker
  const at = await page.evaluate(() => {
    const { map, layer } = { map: window.histmap.map, layer: window.histmap.map.getStyle().layers.map((l) => l.id).find((id) => /^fills(~|$)/.test(id)) };
    const canvas = map.getCanvas();
    const box = canvas.getBoundingClientRect();
    for (let y = 80; y < box.height - 80; y += 20) {
      for (let x = 80; x < box.width - 80; x += 20) {
        if (document.elementFromPoint(box.left + x, box.top + y) !== canvas) continue;
        if (map.queryRenderedFeatures([[x - 30, y - 30], [x + 30, y + 30]], { layers: ['items-circles'] }).length) continue;
        if (map.queryRenderedFeatures([x, y], { layers: [layer] })[0]?.properties.name === 'Ottoman Empire') return { x: box.left + x, y: box.top + y };
      }
    }
    return null;
  });
  expect(at).not.toBeNull();
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#info-heading')).toHaveText('Ottoman Empire');
  await expect(page.locator('#info-group')).toHaveText('An old state');
  await expect(page.locator('#info-dates')).toContainText('1922');
  await expect(page.locator('#info-extract')).not.toHaveText('Loading summary…');
  await page.locator('#info-page').click();
  await expect(page).toHaveURL(/\/state\/ottoman-empire$/);
  await expect(page.locator('main h1')).toHaveText('Ottoman Empire');
});

test('hover on a country name gives the local and the English name; a marker under the pointer wins', async ({ page }) => {
  await open(page, '#lat=40&lon=-3.5&z=5&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  await expect.poll(() => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: ['country-names'] })
    .map((f) => f.properties.name))).toContain('Kingdom of Spain');
  const country = await topPoint(page, 'country-names', { name: 'Kingdom of Spain' });
  expect(country).not.toBeNull();
  await hoverAt(page, country);
  await expect(page.locator('#hover')).toHaveText('Espana (Spain) · situation and parties');

  // A marker: its own hover text, also where a map name lies under it (around Paris, where the sample
  // has markers on names also with the smaller markers of the quiet look).
  await page.evaluate(() => new Promise((r) => {
    const { map } = window.histmap;
    map.once('idle', r);
    map.jumpTo({ center: [2.35, 48.86], zoom: 5 });
  }));
  await expect.poll(() => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: ['items-circles'] }).length)).toBeGreaterThan(0);
  const marker = await page.evaluate(() => {
    const { map } = window.histmap;
    const canvas = map.getCanvas();
    const box = canvas.getBoundingClientRect();
    const names = ['city-labels', 'province-names', 'country-names'];
    let any = null;
    for (const f of map.queryRenderedFeatures({ layers: ['items-circles'] })) {
      const c = map.project(f.geometry.coordinates);
      for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const [x, y] = [c.x + dx, c.y + dy];
        if (document.elementFromPoint(box.left + x, box.top + y) !== canvas) continue;
        const hits = map.queryRenderedFeatures([x, y], { layers: ['items-circles', ...names] });
        if (hits[0]?.layer.id !== 'items-circles') continue;
        const pt = { x, y, props: hits[0].properties, onName: hits.some((h) => names.includes(h.layer.id)) };
        if (pt.onName) return pt;
        any ??= pt;
      }
    }
    return any;
  });
  expect(marker).not.toBeNull();
  expect(marker.onName).toBe(true); // the sample has a marker on a name in this view
  await hoverAt(page, marker);
  await expect(page.locator('#hover')).toContainText(marker.props.label ?? marker.props.title);
});

test('missing provinces-lines.json: no province lines, no message, no page errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/provinces-lines.json', (r) => r.fulfill({ status: 404 }));
  await open(page, '#lat=48.5&lon=11&z=6&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.histmap.map.querySourceFeatures('province-lines').length)).toBe(0);
  await expect(page.locator('#message')).toBeHidden();
  expect(errors).toEqual([]);
});

test('today: the marker labels show by importance, and the state list loads', async ({ page }) => {
  await open(page, '#lat=48.5&lon=11&z=5.5&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  /** The rendered labels and circles at `z` (after the map is idle), as { i, qid } lists. */
  const shown = (z) => page.evaluate(async (zoom) => {
    const { map } = window.histmap;
    map.jumpTo({ zoom });
    await new Promise((r) => map.once('idle', r));
    const props = (layer) => map.queryRenderedFeatures({ layers: [layer] }).map((f) => ({ i: f.properties.i, qid: f.properties.qid }));
    return { labels: props('items-labels'), circles: props('items-circles') };
  }, z);
  // The sample has no item of importance 65 or more near Munich: its markers show at zoom 5 and 6 with
  // no label, and their labels show from zoom 7.
  const z5 = await shown(5.5);
  expect(z5.circles.length).toBeGreaterThan(0);
  expect(z5.labels).toEqual([]);
  const z6 = await shown(6.5);
  expect(z6.circles.length).toBeGreaterThan(0);
  expect(z6.labels).toEqual([]);
  // From zoom 7 every importance has a label, but no state (the country names name them).
  const states = new Set(await page.evaluate(async () => (await fetch('sample/states.json')).json()));
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.histmap.map.getLayoutProperty('items-labels', 'text-field')).includes('"match"'))).toBe(true);
  // The language list loads too: below zoom 7 the `low` name leaves the languages out.
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.histmap.map.getLayoutProperty('items-labels', 'text-field')).includes('"low"'))).toBe(true);
  // The marker labels lie below the map names (placed after them); the circles stay on top.
  const order = await page.evaluate(() => window.histmap.map.getStyle().layers.map((l) => l.id));
  expect(order.indexOf('items-labels')).toBeLessThan(order.indexOf('city-labels'));
  expect(order.indexOf('items-labels')).toBeLessThan(order.indexOf('province-names'));
  expect(order.indexOf('items-labels')).toBeLessThan(order.indexOf('country-names'));
  expect(order.indexOf('items-circles')).toBeGreaterThan(order.indexOf('country-names'));
  expect(order).not.toContain('drawings'); // no drawings in the today era
  const z7 = await shown(7.5);
  expect(z7.labels.length).toBeGreaterThan(0);
  expect(z7.labels.filter((l) => states.has(l.qid))).toEqual([]);
  // An older era is quiet too (Plan I): the labels by importance, the states without a label, the
  // marker labels below the city names.
  await page.locator('#eras button', { hasText: '19th c.' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('imperial');
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.histmap.map.getLayoutProperty('items-labels', 'text-field')).includes('"match"'))).toBe(true);
  const field = JSON.stringify(await page.evaluate(() => window.histmap.map.getLayoutProperty('items-labels', 'text-field')));
  expect(field).toContain('"step"');
  await expect.poll(() => borders(page)).not.toBeNull(); // the old borders have gone
  const older = await page.evaluate(() => window.histmap.map.getStyle().layers.map((l) => l.id.replace(/~\d+$/, '')));
  expect(older.indexOf('items-labels')).toBeLessThan(older.indexOf('city-labels'));
  expect(older.indexOf('items-circles')).toBeGreaterThan(older.indexOf('country-names'));
});

test('today: an item listed in states.json keeps its marker but has no label', async ({ page }) => {
  // The sample tiles near Munich have no state items, so a labelled item of the view stands in for one.
  const view = '#lat=48.14&lon=11.58&z=8&y=2000,2024';
  const shown = () => page.evaluate(async () => {
    const { map } = window.histmap;
    if (!map.loaded()) await new Promise((r) => map.once('idle', r));
    const props = (layer) => map.queryRenderedFeatures({ layers: [layer] }).map((f) => f.properties.qid);
    return { labels: props('items-labels'), circles: props('items-circles') };
  });
  await open(page, view);
  await expect.poll(async () => (await shown()).labels.length).toBeGreaterThan(0);
  const qid = (await shown()).labels[0];
  await page.route('**/states.json', (r) => r.fulfill({ json: [qid] }));
  await page.goto('about:blank'); // a new load, not a hash change
  await open(page, view);
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.histmap.map.getLayoutProperty('items-labels', 'text-field')).includes('"match"'))).toBe(true);
  await expect.poll(async () => (await shown()).circles).toContain(qid);
  expect((await shown()).labels).not.toContain(qid); // the same view gave it a label above
});

test('today: an item that is a province (its QID in provinces.json) keeps its marker but has no label', async ({ page }) => {
  // As above: a labelled item of the view stands in for a province; states.json is empty, so only the
  // province list leaves the label out.
  const view = '#lat=48.14&lon=11.58&z=8&y=2000,2024';
  const shown = () => page.evaluate(async () => {
    const { map } = window.histmap;
    if (!map.loaded()) await new Promise((r) => map.once('idle', r));
    const props = (layer) => map.queryRenderedFeatures({ layers: [layer] }).map((f) => f.properties.qid);
    return { labels: props('items-labels'), circles: props('items-circles') };
  });
  await open(page, view);
  await expect.poll(async () => (await shown()).labels.length).toBeGreaterThan(0);
  const qid = (await shown()).labels[0];
  await page.route('**/states.json', (r) => r.fulfill({ json: [] }));
  await page.route('**/provinces.json', async (r) => {
    const json = await (await r.fetch()).json();
    json.push({ id: `Q${qid}`, lon: 0, lat: 0, area: 1, en: 'Test', names: [{ from: 2000, to: null, name: 'Test' }] });
    await r.fulfill({ json });
  });
  await page.goto('about:blank'); // a new load, not a hash change
  await open(page, view);
  // The label text is ['let', 'name', ['match', ['get', 'qid'], [QIDs], '', name], …].
  await expect.poll(() => page.evaluate((q) => {
    const name = window.histmap.map.getLayoutProperty('items-labels', 'text-field')[2];
    return name[0] === 'match' && name[2].includes(q);
  }, qid)).toBe(true);
  await expect.poll(async () => (await shown()).circles).toContain(qid);
  expect((await shown()).labels).not.toContain(qid);
});

test('an older era: an item listed in historical-provinces.json has no marker label, also when the list is late', async ({ page }) => {
  // No item has this QID: only the label expression is checked. The style does not wait for the list (the answer
  // comes after 1 s), so syncStates sets the marker labels again when it arrives.
  const qid = 987654321;
  await page.route('**/historical-provinces.json', async (r) => {
    await new Promise((done) => setTimeout(done, 1000));
    await r.fulfill({ json: [qid] }).catch(() => {}); // the page can be closed by then
  });
  /** Whether the marker label text leaves `qid` out (true) or not (false); null while it has no list at all. */
  const leftOut = () => page.evaluate((q) => {
    // The label text is ['let', 'name', ['match', ['get', 'qid'], [QIDs], '', name], …].
    const name = window.histmap.map.getLayoutProperty('items-labels', 'text-field')?.[2];
    return name?.[0] === 'match' ? name[2].includes(q) : null;
  }, qid);
  await open(page, '#lat=48.14&lon=11.58&z=8&y=1600,1790');
  await expect.poll(() => era(page)).toBe('blaeu');
  await expect.poll(leftOut).toBe(true);
  // The today era leaves out its provinces (provinces.json) and not these.
  await page.locator('#eras button', { hasText: 'Today' }).click();
  await expect.poll(() => era(page), { timeout: 5000 }).toBe('today');
  await expect.poll(leftOut).toBe(false);
});

test('the today era does not load historical-provinces.json', async ({ page }) => {
  const asked = [];
  page.on('request', (r) => { if (r.url().includes('historical-provinces.json')) asked.push(r.url()); });
  await open(page, '#lat=48.14&lon=11.58&z=8&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
});

/** Gaul at zoom 5 in the Ptolemaic era, where the province names show (from zoom 4). The sample snapshot 117, the
 *  only one before 1500, shows for every range of Antiquity and the Middle Ages; it has the Roman provinces (Plan J). */
const ROMAN_VIEW = '#lat=44&lon=2&z=5&y=-499,117';
/** Provinces of the view (the table has Latin names; one name can give way to another, so a test asks for two of them). */
const VIEW_NAMES = ['Lugdunensis', 'Aquitania', 'Narbonensis', 'Tarraconensis', 'Belgica'];

/** The names that the era style draws for the provinces now. why: the layer id comes from the app (`borderLayer`):
 *  the border swap gives the layers of a new snapshot the suffix `~n`, and a layer that waits for its tiles has no live id. */
const provinceNames = (page) => page.evaluate(() => {
  const { map, borderLayer } = window.histmap;
  const id = borderLayer('historical-province-names');
  return id && map.getLayer(id) ? [...new Set(map.queryRenderedFeatures({ layers: [id] }).map((f) => f.properties.name))] : [];
});
/** How many of the names of VIEW_NAMES the era style draws now. */
const viewNameCount = async (page) => (await provinceNames(page)).filter((n) => VIEW_NAMES.includes(n)).length;
/** The number of rendered features of the border layer `id` (as built; 0 when the style on the map has no such layer). */
const renderedCount = (page, id) => page.evaluate((layer) => {
  const { map, borderLayer } = window.histmap;
  const live = borderLayer(layer);
  return live && map.getLayer(live) ? map.queryRenderedFeatures({ layers: [live] }).length : 0;
}, id);
/** The province features in the loaded tiles of the end source: the solid lines (no `a`), the dotted lines (`a` is 1) and the names. */
const provinceFeatures = (page) => page.evaluate(() => {
  const features = window.histmap.map.querySourceFeatures(window.histmap.borderSource('end'), { sourceLayer: 'lines' });
  const lines = features.filter((f) => f.properties.k === 'pline');
  return {
    solid: lines.filter((f) => !('a' in f.properties)).length,
    dotted: lines.filter((f) => f.properties.a === 1).length,
    names: features.filter((f) => f.properties.k === 'plabel').length,
  };
});
/** The province layers (ids as built) that the style on the map has now, the old ones that wait for a swap too. */
const provinceLayers = (page) => page.evaluate(() => window.histmap.map.getStyle().layers
  .map((l) => l.id.replace(/~\d+$/, '')).filter((id) => id.startsWith('historical-province-')));

test('the Roman provinces of 117 show in the Ptolemaic era', async ({ page }) => {
  await open(page, ROMAN_VIEW);
  await expect.poll(() => era(page)).toBe('ptolemaic');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 117 });
  // The Latin names of the table (two of the provinces of Gaul and Spain), drawn by the era style
  await expect.poll(() => viewNameCount(page), { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  // Both kinds of line are in the tiles of the end source: solid where an open source gives the line, dotted where it is computed
  await expect.poll(async () => (await provinceFeatures(page)).solid, { timeout: 15000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await provinceFeatures(page)).dotted, { timeout: 15000 }).toBeGreaterThan(0);
  // and their two layers draw them
  await expect.poll(() => renderedCount(page, 'historical-province-lines')).toBeGreaterThan(0);
  await expect.poll(() => renderedCount(page, 'historical-province-dots')).toBeGreaterThan(0);
});

test('the Roman provinces of 117 show in the Mappa era too', async ({ page }) => {
  await open(page, '#lat=44&lon=2&z=5&y=500,1499'); // 117 is the only snapshot of the sample before 1500: it shows for the Middle Ages too
  await expect.poll(() => era(page)).toBe('mappa');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 117 });
  await expect.poll(() => viewNameCount(page), { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  await expect.poll(() => renderedCount(page, 'historical-province-lines')).toBeGreaterThan(0);
});

test('the provinces change with the borders: Rome in 117, the imperial circles in 1783, none today', async ({ page }) => {
  test.slow(); // why: two era changes, each with a border swap: 3 to 6 s each when several pages run at once
  await open(page, ROMAN_VIEW);
  await expect.poll(() => viewNameCount(page), { timeout: 15000 }).toBeGreaterThanOrEqual(2); // 117 has them first
  await page.locator('#eras button', { hasText: 'Early modern' }).click();
  await expect.poll(() => era(page), { timeout: 10000 }).toBe('blaeu');
  await expect.poll(() => borders(page), { timeout: 30000 }).toEqual({ start: 1500, end: 1783 });
  await idle(page);
  // The view reaches the Holy Roman Empire: its circles have names and lines, and no Roman name is left
  await expect.poll(async () => (await provinceNames(page)).filter((n) => n.endsWith(' Circle')).length, { timeout: 15000 }).toBeGreaterThan(0);
  expect(await viewNameCount(page)).toBe(0);
  await expect.poll(() => renderedCount(page, 'historical-province-lines')).toBeGreaterThan(0);
  // The today era has its own provinces: the swap takes the layers of the old eras away
  await page.locator('#eras button', { hasText: 'Today' }).click();
  await expect.poll(() => era(page), { timeout: 10000 }).toBe('today');
  await expect.poll(() => provinceLayers(page), { timeout: 30000 }).toEqual([]);
});

test('the Ottoman vilayets of 1900 show in the Pictorial era, with dotted lines', async ({ page }) => {
  await open(page, '#lat=39&lon=33&z=5&y=1900,1950');
  await expect.poll(() => era(page)).toBe('pictorial');
  await expect.poll(async () => (await provinceNames(page)).filter((n) => ['Konya', 'Ankara', 'Sivas', 'Aydin', 'Aleppo'].includes(n)).length, { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  // Their lines follow modern provinces: approximate
  await expect.poll(() => renderedCount(page, 'historical-province-dots')).toBeGreaterThan(0);
});

test('missing historical-provinces.json: no message, no errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let asked = 0;
  await page.route('**/historical-provinces.json', (r) => {
    asked++;
    return r.fulfill({ status: 404 });
  });
  await open(page, ROMAN_VIEW);
  await expect.poll(() => era(page)).toBe('ptolemaic');
  await expect.poll(() => asked).toBeGreaterThan(0); // the list is asked for, and fails
  // The names come with the borders, not with the list: they show
  await expect.poll(() => viewNameCount(page), { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  await expect(page.locator('#message')).toBeHidden();
  expect(errors).toEqual([]);
});

test('hover on a city name gives no text outside the today era', async ({ page }) => {
  await open(page, '#lat=48.5&lon=11&z=6&y=1900,1950');
  await expect.poll(() => era(page)).toBe('pictorial');
  await expect.poll(() => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: ['city-labels'] }).length)).toBeGreaterThan(0);
  const city = await topPoint(page, 'city-labels');
  expect(city).not.toBeNull();
  await hoverAt(page, city);
  await page.waitForTimeout(300);
  await expect(page.locator('#hover')).toBeHidden();
});

test('missing states.json and languages.json: ready, no message, the marker labels stay', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/states.json', (r) => r.fulfill({ status: 404 }));
  await page.route('**/languages.json', (r) => r.fulfill({ status: 404 }));
  await open(page, '#lat=48.14&lon=11.58&z=8&y=2000,2024');
  await expect.poll(() => era(page)).toBe('today');
  await expect.poll(() => page.evaluate(() => window.histmap.map.queryRenderedFeatures({ layers: ['items-labels'] }).length)).toBeGreaterThan(0);
  await expect(page.locator('#message')).toBeHidden();
  expect(errors).toEqual([]);
});
