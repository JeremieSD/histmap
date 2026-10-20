// Era styles and historical borders on the atlas Earth (era-styles spec 2.1, 4.5); sample data.
import { expect, test } from '@playwright/test';

const BORDERS_MESSAGE = 'Historical borders are not available now.';

/** `fail`: a glob of border files that answer 404; `slow`: a glob of border files that answer after 1.5 s. */
async function open(page, hash = '', { fail = null, slow = null } = {}) {
  await page.route('https://en.wikipedia.org/api/rest_v1/**', (r) => r.fulfill({ json: { extract: 'Summary.', thumbnail: null, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/X' } } } }));
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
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

const era = (page) => page.evaluate(() => window.histmap.era);
const borders = (page) => page.evaluate(() => window.histmap.borders);
const bodyEra = (page) => page.evaluate(() => document.body.dataset.era);

/** Feature counts of the data in the `borders-end` source and of the sample file of `year`. */
const endData = (page, year) => page.evaluate(async (y) => {
  const shown = await window.histmap.map.getSource('borders-end').getData();
  const file = await (await fetch(`sample/borders/${y}.geojson`)).json();
  return { shown: shown.features.length, file: file.features.length };
}, year);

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
    const layers = await page.evaluate(() => window.histmap.map.getStyle().layers.map((l) => l.id));
    expect(layers).toContain('country-names');
    expect(layers).toContain('items-circles');
  }
});

test('the hash range picks the border snapshots', async ({ page }) => {
  await open(page, '#y=1600,1790');
  await expect.poll(() => borders(page)).toEqual({ start: 1500, end: 1783 });
  // The border tiles are made in the worker after setData.
  await expect.poll(() => page.evaluate(() => window.histmap.map.querySourceFeatures('borders-end').length)).toBeGreaterThan(0);
  await expect(page.locator('#cartouche')).toHaveText('Nova Totius Terrarum Orbis Tabula');
});

test('a fast drag ends with the style and borders of the last range', async ({ page }) => {
  await open(page);
  await setPositions(page, 850, 910); // 1900-1950
  await page.waitForTimeout(30);
  await setPositions(page, 650, 700); // 1600-1700
  await page.waitForTimeout(1000);
  expect(await era(page)).toBe('blaeu');
  expect((await borders(page)).end).toBe(1500);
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

test('a slow border file that arrives late does not replace newer borders', async ({ page }) => {
  await open(page, '#y=1500,1600', { slow: '**/borders/1900.geojson' });
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1500 });
  await setPositions(page, 850, 910); // 1900-1950: its border file takes 1.5 s
  await page.waitForTimeout(400); // past the 250 ms settle: the 1900 load has started
  await setPositions(page, 650, 700); // 1600-1700
  await page.waitForTimeout(2000); // the 1900 file has arrived
  expect(await era(page)).toBe('blaeu');
  expect(await borders(page)).toEqual({ start: null, end: 1500 });
  const { shown, file } = await endData(page, 1500);
  expect(shown).toBe(file);
});

test('the Imperial year global state follows the end of the range', async ({ page }) => {
  await open(page, '#y=1800,1880');
  await expect.poll(() => era(page)).toBe('imperial');
  const year = () => page.evaluate(() => ({ global: window.histmap.map.getGlobalState().year, to: window.histmap.state.to }));
  await expect.poll(year).toEqual({ global: 1880, to: 1880 });
  await setPositions(page, 760, 810); // 1810-1860
  await expect.poll(year).toEqual({ global: 1860, to: 1860 });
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

test('missing border files: a message, the era style, and the markers still work', async ({ page }) => {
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

test('one missing snapshot file: a message, then the other snapshots still load', async ({ page }) => {
  await open(page, '', { fail: '**/borders/1900.geojson' }); // "All" ends in the 1900 snapshot
  await expect(page.locator('#message')).toHaveText(BORDERS_MESSAGE);
  expect(await borders(page)).toBeNull();
  expect(await era(page)).toBe('today');
  await page.locator('#eras button', { hasText: 'Early modern' }).click(); // 1500-1799
  await expect.poll(() => borders(page)).toEqual({ start: 1500, end: 1783 });
  await expect(page.locator('#message')).toBeHidden(); // the borders work again
  expect(await era(page)).toBe('blaeu');
  await clickMarker(page);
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
