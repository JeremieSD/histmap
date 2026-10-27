import { expect, test } from '@playwright/test';

async function open(page, hash = '') {
  await page.route('https://en.wikipedia.org/api/rest_v1/**', (r) => r.fulfill({ json: { extract: 'Summary.', thumbnail: null, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/X' } } } }));
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto(`/${hash}`);
  await page.waitForFunction(() => window.histmap?.ready === true);
}

test('fonts are self-hosted and loaded', async ({ page }) => {
  const external = [];
  page.on('request', (r) => { if (r.url().includes('fonts.googleapis') || r.url().includes('fonts.gstatic')) external.push(r.url()); });
  await open(page);
  const ok = await page.evaluate(async () => {
    await document.fonts.ready;
    return ['600 24px "Cormorant Garamond"', '16px "EB Garamond"', '13px "IBM Plex Mono"'].map((f) => document.fonts.check(f));
  });
  expect(ok).toEqual([true, true, true]);
  expect(external).toEqual([]);
});

test('slider shows the era ticks', async ({ page }) => {
  await open(page);
  await expect(page.locator('#ticks .tick')).toHaveCount(7);
  await expect(page.locator('#ticks .tick').first()).toHaveText('500 BCE');
});

test('moon uses its raster base map', async ({ page }) => {
  await open(page, '#globe=moon');
  const src = await page.evaluate(() => window.histmap.map.getSource('basemap')?.url);
  expect(src).toContain('basemaps/moon.pmtiles');
});

test('phone layout has no overlaps', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const boxes = await page.evaluate(() => {
    const ids = ['top', 'panel-toggle', 'time'];
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    const attr = document.querySelector('.maplibregl-ctrl-attrib').getBoundingClientRect();
    const nav = document.querySelector('.maplibregl-ctrl-group').getBoundingClientRect();
    return [...ids.map((id) => ({ id, ...r(id).toJSON() })), { id: 'attrib', ...attr.toJSON() }, { id: 'nav', ...nav.toJSON() }];
  });
  const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      expect(overlap(boxes[i], boxes[j]), `${boxes[i].id} overlaps ${boxes[j].id}`).toBe(false);
    }
  }
  const time = boxes.find((b) => b.id === 'time');
  expect(time.right).toBeLessThanOrEqual(390);
  expect(time.width).toBeGreaterThan(300);
});

test('catalogue card: drop cap and mono dates', async ({ page }) => {
  await open(page);
  const target = await page.evaluate(() => {
    const { map } = window.histmap;
    const f = map.queryRenderedFeatures({ layers: ['items-circles'] })[0];
    const p = map.project(f.geometry.coordinates);
    return { x: p.x, y: p.y };
  });
  const box = await page.locator('#map canvas').boundingBox();
  await page.mouse.click(box.x + target.x, box.y + target.y);
  await expect(page.locator('#info')).toBeVisible();
  const style = await page.evaluate(() => ({
    dates: getComputedStyle(document.getElementById('info-dates')).fontFamily,
    cap: getComputedStyle(document.getElementById('info-heading'), '::first-letter').fontSize,
    heading: getComputedStyle(document.getElementById('info-heading')).fontSize,
  }));
  expect(style.dates).toContain('IBM Plex Mono');
  expect(parseFloat(style.cap)).toBeGreaterThan(parseFloat(style.heading));
});

test('gold halo follows the globe', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('halo')).getPropertyValue('--r')));
  await expect(page.locator('#halo')).toBeVisible();
  // The rendered globe at the default view is about 200 px in radius (1280x720 viewport).
  expect(r).toBeGreaterThan(150);
  expect(r).toBeLessThan(300);
  await page.evaluate(() => window.histmap.map.jumpTo({ zoom: 6 }));
  await expect(page.locator('#halo')).toBeHidden();
});

test('About lists every data source', async ({ page }) => {
  await open(page);
  await page.locator('#about summary').click();
  const text = await page.locator('#about').innerText();
  for (const source of ['Wikidata', 'Wikipedia', 'OpenStreetMap', 'OpenFreeMap', 'USGS Astrogeology', 'NASA', 'historical-basemaps', 'Cliopatria', 'Pleiades', 'Natural Earth II', 'Terrain Tiles', 'Mapzen', 'AWS Open Data', 'Natural Earth admin-1', 'OpenHistoricalMap', 'Ancient World Mapping Center']) {
    expect(text).toContain(source);
  }
});
