import { expect, test } from '@playwright/test';

async function open(page, hash = '') {
  await page.route('https://en.wikipedia.org/api/rest_v1/**', (r) => r.fulfill({ json: { extract: 'Summary.', thumbnail: null, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/X' } } } }));
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto(`/${hash}`);
  await page.waitForFunction(() => window.histmap?.ready === true);
}

/** Screen point of a marker with exactly `want` ('one') or at least two ('many') markers within 12 px. */
async function spot(page, want) {
  const find = (w) => {
    const { map } = window.histmap;
    const c = map.getCanvas();
    for (const f of map.querySourceFeatures('items', { sourceLayer: 'items' })) {
      const q = map.project(f.geometry.coordinates);
      if (q.x < 80 || q.y < 80 || q.x > c.clientWidth - 80 || q.y > c.clientHeight - 200) continue;
      const near = map.queryRenderedFeatures([[q.x - 12, q.y - 12], [q.x + 12, q.y + 12]], { layers: ['items-circles'] })
        .filter((g) => { const p = map.project(g.geometry.coordinates); return Math.hypot(p.x - q.x, p.y - q.y) <= 12; });
      const n = new Set(near.map((g) => g.properties.qid)).size;
      if ((w === 'one' && n === 1) || (w === 'many' && n >= 2)) return { x: q.x, y: q.y, n };
    }
    return null;
  };
  await page.waitForFunction(`(${find})(${JSON.stringify(want)}) !== null`);
  const p = await page.evaluate(([fn, w]) => eval(fn)(w), [`(${find})`, want]);
  const box = await page.locator('#map canvas').boundingBox();
  return { x: box.x + p.x, y: box.y + p.y, n: p.n };
}

test('a click on stacked markers opens the spider wheel', async ({ page }) => {
  await open(page, '#lat=48.8&lon=2.4&z=2');
  const p = await spot(page, 'many');
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#wheel .wheel-item').first()).toBeVisible();
  const items = page.locator('#wheel .wheel-item');
  expect(await items.count()).toBeGreaterThanOrEqual(2);
  await expect(items.first()).toBeFocused();
  await expect(items.first()).toHaveAttribute('aria-label', /.+/);
  await expect(page.locator('#info')).toBeHidden();
  // Each item writes its name in front of the map.
  if (p.n <= 12) await expect(page.locator('#wheel .wheel-item .wheel-name').first()).toBeVisible();
  else await expect(page.locator('#wheel .wheel-list .wheel-row').first()).toBeVisible();
});

test('a wheel item opens the info panel and closes the wheel', async ({ page }) => {
  await open(page, '#lat=48.8&lon=2.4&z=2');
  const p = await spot(page, 'many');
  await page.mouse.click(p.x, p.y);
  const label = await page.locator('#wheel .wheel-item').nth(1).getAttribute('aria-label');
  await page.locator('#wheel .wheel-item').nth(1).click();
  await expect(page.locator('#wheel .wheel-item')).toHaveCount(0);
  await expect(page.locator('#info')).toBeVisible();
  expect(label.startsWith(await page.locator('#info-heading').innerText())).toBe(true);
  const selected = await page.evaluate(() => window.histmap.map.getSource('selected').serialize().data.features.length);
  expect(selected).toBe(1);
});

test('Escape, an outside click and a map move close the wheel', async ({ page }) => {
  await open(page, '#lat=48.8&lon=2.4&z=2');
  const p = await spot(page, 'many');
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#wheel .wheel-item').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#wheel .wheel-item')).toHaveCount(0);

  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#wheel .wheel-item').first()).toBeVisible();
  await page.mouse.click(p.x + 200, p.y - 150);
  await expect(page.locator('#wheel .wheel-item')).toHaveCount(0);

  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#wheel .wheel-item').first()).toBeVisible();
  await page.evaluate(() => window.histmap.map.panBy([40, 0], { duration: 0 }));
  await expect(page.locator('#wheel .wheel-item')).toHaveCount(0);
});

test('a click on a single marker still opens the panel directly', async ({ page }) => {
  await open(page);
  const p = await spot(page, 'one');
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info')).toBeVisible();
  await expect(page.locator('#wheel .wheel-item')).toHaveCount(0);
});
