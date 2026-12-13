import { expect, test } from '@playwright/test';

const SUMMARY = {
  extract: 'Test summary text.',
  thumbnail: null,
  content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Test' } },
};

async function open(page, hash = '') {
  await page.route('https://en.wikipedia.org/api/rest_v1/**', (r) => r.fulfill({ json: SUMMARY }));
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto(`/${hash}`);
  await page.waitForFunction(() => window.histmap?.ready === true);
}

async function waitReady(page) {
  await page.waitForFunction(() => window.histmap?.ready === true);
}

async function setRange(page, id, value) {
  await page.locator(id).evaluate((el, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test('globe menu lists the globes with data', async ({ page }) => {
  await open(page);
  const options = await page.locator('#globe option').allTextContents();
  expect(options).toEqual(expect.arrayContaining(['Earth', 'Mars', 'Moon']));
  await expect(page.locator('#globe')).toHaveValue('earth');
});

test('click on a marker opens the info panel', async ({ page }) => {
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
  await expect(page.locator('#info-heading')).not.toBeEmpty();
  await expect(page.locator('#info-extract')).toHaveText('Test summary text.');
  await expect(page.locator('#info-link')).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Test');
  await page.locator('#info-close').click();
  await expect(page.locator('#info')).toBeHidden();
});

test('time slider changes the filter and the hash', async ({ page }) => {
  await open(page);
  await setRange(page, '#from', 600); // 1500
  await setRange(page, '#to', 750); // 1800
  await expect(page.locator('#from-label')).toHaveText('1500');
  await expect(page.locator('#to-label')).toHaveText('1800');
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('y=1500,1800');
  // The filter follows the slider at most every 120 ms (Plan G), so it is polled, not read once.
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.histmap.map.getFilter('items-circles')))).toContain('1800');
  await expect(page.locator('#undated')).toBeChecked();
});

test('crossed handles keep a valid range', async ({ page }) => {
  await open(page);
  await setRange(page, '#to', 600); // 1500
  await setRange(page, '#from', 750); // 1800 > to
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('y=1500,1800');
});

test('group checkbox and undated checkbox update the filter', async ({ page }) => {
  await open(page);
  await page.locator('#groups input[data-group="1"]').uncheck();
  await page.locator('#undated').uncheck();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('u=0');
  const hash = await page.evaluate(() => location.hash);
  expect(hash).toMatch(/g=0,2,3,4,5,6,7,8,9,10(&|$)/);
});

test('the future option is off at first, and goes into the hash and the filter', async ({ page }) => {
  await open(page);
  await expect(page.locator('#future')).not.toBeChecked();
  const hasFuture = () => page.evaluate(() => JSON.stringify(window.histmap.map.getFilter('items-circles')).includes('">",["get","s"]'));
  expect(await hasFuture()).toBe(false);
  await page.locator('#future').check();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('f=1');
  await expect.poll(hasFuture).toBe(true);
});

test('globe change updates the hash and the source', async ({ page }) => {
  await open(page);
  await page.locator('#globe').selectOption('mars');
  await waitReady(page);
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('globe=mars');
  const url = await page.evaluate(() => window.histmap.map.getSource('items')?.url);
  expect(url).toContain('mars.pmtiles');
});

test('missing tiles show a message', async ({ page }) => {
  await page.route('**/mars.pmtiles', (r) => r.abort());
  await open(page);
  await page.locator('#globe').selectOption('mars');
  await waitReady(page);
  await expect(page.locator('#message')).toHaveText('Markers for Mars are not available now.');
  await page.locator('#globe').selectOption('earth');
  await waitReady(page);
  await expect(page.locator('#message')).toBeHidden();
});

test('hash is read at start', async ({ page }) => {
  await open(page, '#globe=moon&lat=10&lon=20&z=2&y=1500,1600&g=1,2&u=0');
  await expect(page.locator('#globe')).toHaveValue('moon');
  await expect(page.locator('#from-label')).toHaveText('1500');
  await expect(page.locator('#to-label')).toHaveText('1600');
  await expect(page.locator('#undated')).not.toBeChecked();
  await expect(page.locator('#groups input[data-group="0"]')).not.toBeChecked();
  await expect(page.locator('#groups input[data-group="1"]')).toBeChecked();
});

test('bad hash values are ignored', async ({ page }) => {
  await open(page, '#globe=pluto9&lat=999&y=abc');
  await expect(page.locator('#globe')).toHaveValue('earth');
  await expect(page.locator('#from-label')).toHaveText('3000 BCE');
});

test('a globe that failed can load later', async ({ page }) => {
  let block = true;
  await page.route('**/mars.pmtiles', (r) => (block ? r.abort() : r.fallback()));
  await open(page);
  await page.locator('#globe').selectOption('mars');
  await waitReady(page);
  await expect(page.locator('#message')).toHaveText('Markers for Mars are not available now.');
  block = false;
  await page.locator('#globe').selectOption('earth');
  await waitReady(page);
  await page.locator('#globe').selectOption('mars');
  await waitReady(page);
  await expect(page.locator('#message')).toBeHidden();
  expect(await page.evaluate(() => window.histmap.map.getSource('items')?.url)).toContain('mars.pmtiles');
});

test('missing marker data keeps its message', async ({ page }) => {
  await page.route('**/globes.json', (r) => r.abort());
  await open(page);
  await expect(page.locator('#message')).toHaveText('Marker data is not available now.');
});
