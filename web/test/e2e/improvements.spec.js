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

test('desktop filters collapse/reopen and support All, None, and Solo', async ({ page }) => {
  await open(page);
  await expect(page.locator('#filters')).toBeVisible();
  await page.locator('#panel-collapse').click();
  await expect(page.locator('#filters')).toBeHidden();
  await expect(page.locator('#panel-toggle')).toBeVisible();
  await page.locator('#panel-toggle').click();
  await expect(page.locator('#filters')).toBeVisible();

  await page.locator('#groups-none').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('&g=&');

  await page.locator('#groups-all').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('&g=0,1,2,3,4,5,6,7,8,9,10&');

  await page.locator('#groups .group-row').nth(1).hover();
  await page.locator('#groups .group-row').nth(1).locator('.group-only').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('&g=1&');
});

test('search loads global index, flies to match, adjusts range, and opens info panel', async ({ page }) => {
  await open(page, '#y=1900,2026');
  const firstSearch = await page.evaluate(async () => {
    const res = await fetch('./sample/search.json');
    const rows = await res.json();
    return rows.find((r) => r[5] !== null && r[5] < 1900 && (r[6] === null || r[6] < 1900)) ?? rows[0];
  });
  expect(firstSearch).toBeTruthy();

  await page.keyboard.press('/');
  await expect(page.locator('#search-input')).toBeVisible();
  await page.locator('#search-input').fill(firstSearch[1]);
  await expect(page.locator('#search-results .search-item').first()).toBeVisible();
  await page.locator('#search-results .search-item').first().click();

  await expect(page.locator('#info')).toBeVisible();
  await expect(page.locator('#info-heading')).toHaveText(firstSearch[1]);
  if (firstSearch[5] !== null && firstSearch[5] < 1900 && firstSearch[6] !== null && firstSearch[6] < 1900) {
    await expect.poll(() => page.evaluate(() => window.histmap.state.from)).toBeLessThan(1900);
  }
});

/** The label and QID of a loaded marker (the "items" source) with a name of 3+ letters. */
const markerOf = (page) => page.evaluate(() => window.histmap.map.querySourceFeatures('items', { sourceLayer: 'items' })
  .map((f) => ({ label: f.properties.label, qid: f.properties.qid }))
  .find((m) => typeof m.label === 'string' && m.label.length >= 3));

test('search finds a loaded marker by its name (no search index on the Moon)', async ({ page }) => {
  await open(page, '#globe=moon');
  const marker = await markerOf(page);
  expect(marker).toBeTruthy();
  await page.keyboard.press('/');
  await page.locator('#search-input').fill(marker.label);
  await expect(page.locator('#search-results .search-item').first()).toContainText(marker.label);
});

test('a marker and its search index row give one result', async ({ page }) => {
  await open(page);
  const both = await page.evaluate(async () => {
    const rows = await (await fetch('./sample/search.json')).json();
    const names = new Map(rows.map((r) => [r[0], r[1]]));
    return window.histmap.map.querySourceFeatures('items', { sourceLayer: 'items' })
      .map((f) => ({ qid: f.properties.qid, label: f.properties.label }))
      .find((m) => names.get(Number(m.qid)) === m.label && m.label.length >= 3);
  });
  expect(both).toBeTruthy();
  await page.keyboard.press('/');
  await page.locator('#search-input').fill(both.label);
  await expect(page.locator('#search-results .search-item').first()).toBeVisible();
  await expect(page.locator('#search-results .search-item > span:first-child', { hasText: new RegExp(`^${both.label}$`) })).toHaveCount(1);
});

test('without the search API, no item= goes into the hash, and an item= edit changes nothing', async ({ page }) => {
  await open(page, '#y=1900,2026&item=Q1');
  await page.keyboard.press('/');
  const name = await page.evaluate(async () => (await (await fetch('./sample/search.json')).json())[0][1]);
  await page.locator('#search-input').fill(name);
  await page.locator('#search-results .search-item').first().click();
  await expect(page.locator('#info')).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => location.hash)).not.toContain('item=');
  await page.locator('#share-link').click();
  expect(await page.evaluate(() => location.href)).not.toContain('item=');
  await page.evaluate(() => { location.hash = `${location.hash}&item=Q5`; });
  await page.waitForTimeout(300);
  await expect(page.locator('#info')).toBeVisible();
});

test('inline year edit, era keyboard shortcuts, and copy link work', async ({ page }) => {
  await open(page, '#y=1000,1800');
  await page.locator('#from-label').click();
  const edit = page.locator('#from-label input.year-edit');
  await expect(edit).toBeVisible();
  await edit.fill('44 BCE');
  await edit.press('Enter');
  await expect(page.locator('#from-label')).toHaveText('44 BCE');
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('y=-43,1800');

  await page.keyboard.press('[');
  await expect(page.locator('#to-label')).toHaveText('1799');
  await page.keyboard.press(']');
  await expect(page.locator('#to-label')).toHaveText('1899');

  await page.locator('#share-link').click();
  await expect(page.locator('#share-link')).toHaveAttribute('data-copied', 'true');
});

test('planetary globe uses low-zoom labels, shows undated recovery hint, and responds to hashchange', async ({ page }) => {
  await open(page, '#globe=mars');
  expect(await page.evaluate(() => document.body.dataset.globeKind)).toBe('planet');
  expect(await page.evaluate(() => window.histmap.map.getLayer('items-labels')?.minzoom)).toBe(2);
  await expect(page.locator('#planet-time-note')).toBeVisible();

  await page.locator('#undated').uncheck();
  await expect(page.locator('#planet-undated-hint')).toBeVisible();
  await page.locator('#planet-show-undated').click();
  await expect(page.locator('#undated')).toBeChecked();
  await expect(page.locator('#planet-undated-hint')).toBeHidden();

  await page.evaluate(() => { location.hash = '#globe=earth&lat=41.9&lon=12.5&z=5&y=-500,117'; });
  await expect.poll(() => page.evaluate(() => window.histmap.state.globe)).toBe('earth');
  await expect(page.locator('#from-label')).toHaveText('501 BCE');
  await expect(page.locator('#to-label')).toHaveText('117 CE');
});

// Runs only in the "search-api" project: a build with VITE_SEARCH_API=/api (playwright.config.js). No real
// server: /api/* is stubbed.
test.describe('search API @api', () => {
  const ROW = (qid, name, extra = {}) => ({ qid, name, title: name, lat: 10, lon: 20, s: null, e: null, g: 0, i: 5, ...extra });
  const searchesOf = (page) => {
    const seen = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/search')) seen.push(new URL(req.url()));
    });
    return seen;
  };

  test('an API item of the Moon globe shows in the results', async ({ page }) => {
    const seen = searchesOf(page);
    await page.route('**/api/search**', (r) => r.fulfill({ json: [ROW(990001, 'Zzyzx Crater')] }));
    await open(page, '#globe=moon');
    await page.keyboard.press('/');
    await page.locator('#search-input').fill('Zzyzx');
    await expect(page.locator('#search-results .search-item', { hasText: 'Zzyzx Crater' })).toBeVisible();
    expect(seen.at(-1).searchParams.get('globe')).toBe('moon');
    expect(seen.at(-1).searchParams.get('q')).toBe('Zzyzx');
    expect(seen.at(-1).searchParams.get('limit')).toBe('25');
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some((e) => e.name.includes('search.json')))).toBe(false);
  });

  test('a late answer for an old query does not show', async ({ page }) => {
    await page.route('**/api/search**', async (r) => {
      const q = new URL(r.request().url()).searchParams.get('q');
      if (q === 'Zzyx') {
        await new Promise((res) => setTimeout(res, 800));
        await r.fulfill({ json: [ROW(990002, 'Zzyx Old')] }).catch(() => {});
      } else {
        await r.fulfill({ json: [ROW(990003, 'Zzyxw New')] });
      }
    });
    await open(page, '#globe=moon');
    await page.keyboard.press('/');
    await page.locator('#search-input').fill('Zzyx');
    await page.locator('#search-input').fill('Zzyxw');
    await expect(page.locator('#search-results .search-item', { hasText: 'Zzyxw New' })).toBeVisible();
    await page.waitForTimeout(1200);
    await expect(page.locator('#search-results .search-item', { hasText: 'Zzyx Old' })).toHaveCount(0);
    await expect(page.locator('#search-results .search-item', { hasText: 'Zzyxw New' })).toBeVisible();
  });

  test('an API error keeps the local results and shows no message', async ({ page }) => {
    await page.route('**/api/search**', (r) => r.fulfill({ status: 500, json: { error: 'internal' } }));
    await open(page);
    await page.keyboard.press('/');
    const answered = page.waitForResponse((res) => res.url().includes('/api/search'));
    await page.locator('#search-input').fill('Zzyzx');
    expect((await answered).status()).toBe(500);
    // The local result (here: no local match) stays; no API item and no message.
    await expect(page.locator('#search-results .search-empty')).toHaveText('No matching places');
    await page.waitForTimeout(300);
    await expect(page.locator('#search-results .search-item')).toHaveCount(0);
    await expect(page.locator('#search-results .search-empty')).toBeVisible();
    await expect(page.locator('#message')).toBeHidden();
  });

  test('an API error keeps a local marker match', async ({ page }) => {
    await page.route('**/api/search**', (r) => r.fulfill({ status: 500, json: { error: 'internal' } }));
    await open(page, '#globe=moon');
    const marker = await markerOf(page);
    expect(marker).toBeTruthy();
    await page.keyboard.press('/');
    const answered = page.waitForResponse((res) => res.url().includes('/api/search'));
    await page.locator('#search-input').fill(marker.label);
    expect((await answered).status()).toBe(500);
    await page.waitForTimeout(300);
    await expect(page.locator('#search-results .search-item').first()).toContainText(marker.label);
    await expect(page.locator('#message')).toBeHidden();
  });

  test('#item= opens the panel of the item (on its globe) and closing removes it from the hash', async ({ page }) => {
    await page.route('**/api/item/**', (r) => r.fulfill({ json: { ...ROW(990004, 'Stub Place'), globe: 'moon' } }));
    await open(page, '#item=Q990004');
    await expect(page.locator('#info')).toBeVisible();
    await expect(page.locator('#info-heading')).toHaveText('Stub Place');
    await expect.poll(() => page.evaluate(() => location.hash)).toContain('globe=moon');
    await expect.poll(() => page.evaluate(() => location.hash)).toContain('&item=Q990004');
    await page.locator('#info-close').click();
    await expect(page.locator('#info')).toBeHidden();
    await expect.poll(() => page.evaluate(() => location.hash)).not.toContain('item=');
  });

  test('#item= with an unknown QID opens nothing and shows no message', async ({ page }) => {
    await page.route('**/api/item/**', (r) => r.fulfill({ status: 404, json: { error: 'not found' } }));
    const answered = page.waitForResponse((res) => res.url().includes('/api/item/'));
    await open(page, '#item=Q1');
    await answered;
    await page.waitForTimeout(300);
    await expect(page.locator('#info')).toBeHidden();
    await expect(page.locator('#message')).toBeHidden();
  });
});
