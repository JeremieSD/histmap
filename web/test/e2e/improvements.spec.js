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
