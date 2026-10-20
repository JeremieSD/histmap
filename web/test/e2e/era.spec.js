// Era styles and historical borders on the atlas Earth (era-styles spec 2.1, 4.5); sample data.
import { expect, test } from '@playwright/test';

async function open(page, hash = '', { bordersFail = false } = {}) {
  await page.route('https://en.wikipedia.org/api/rest_v1/**', (r) => r.fulfill({ json: { extract: 'Summary.', thumbnail: null, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/X' } } } }));
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  if (bordersFail) await page.route('**/borders/**', (r) => r.fulfill({ status: 404 }));
  await page.goto(`/${hash}`);
  await page.waitForFunction(() => window.histmap?.ready === true);
}

const era = (page) => page.evaluate(() => window.histmap.era);
const borders = (page) => page.evaluate(() => window.histmap.borders);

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
    await expect.poll(() => era(page), { timeout: 2000 }).toBe(id);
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

test('an era change on the Moon applies on the way back to Earth', async ({ page }) => {
  await open(page);
  await page.locator('#eras button', { hasText: '19th c.' }).click();
  await expect.poll(() => era(page), { timeout: 2000 }).toBe('imperial');
  await page.selectOption('#globe', 'moon');
  await page.waitForFunction(() => window.histmap.ready === true && !!window.histmap.map.getSource('basemap'));
  await page.locator('#eras button', { hasText: '20th c.' }).click();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => !!window.histmap.map.getSource('borders-end'))).toBe(false);
  expect(await page.evaluate(() => document.body.dataset.era)).toBeUndefined();
  await page.selectOption('#globe', 'earth');
  await page.waitForFunction(() => window.histmap.ready === true && !!window.histmap.map.getSource('borders-end'));
  await expect.poll(() => era(page), { timeout: 2000 }).toBe('pictorial');
  await expect.poll(() => borders(page)).toEqual({ start: null, end: 1900 });
});

test('missing border files: a message, and the markers still work', async ({ page }) => {
  await open(page, '', { bordersFail: true });
  await expect(page.locator('#message')).toHaveText('Historical borders are not available now.');
  await clickMarker(page);
});

test('a marker opens the panel in the Blaeu era', async ({ page }) => {
  await open(page);
  await page.locator('#eras button', { hasText: 'Early modern' }).click();
  await expect.poll(() => era(page), { timeout: 2000 }).toBe('blaeu');
  await clickMarker(page);
});
