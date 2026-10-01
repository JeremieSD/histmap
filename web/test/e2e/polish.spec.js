import { expect, test } from '@playwright/test';

async function open(page, hash = '') {
  await page.route('https://en.wikipedia.org/api/rest_v1/**', (r) => r.fulfill({ json: { extract: 'Summary.', thumbnail: null, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/X' } } } }));
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto(`/${hash}`);
  await page.waitForFunction(() => window.histmap?.ready === true);
}

async function markerPoint(page) {
  // In globe view a large queryRenderedFeatures box finds almost nothing (MapLibre), so take the
  // positions from the source data and confirm each with a small box around its screen point.
  const find = () => {
    const { map } = window.histmap;
    const c = map.getCanvas();
    for (const f of map.querySourceFeatures('items', { sourceLayer: 'items' })) {
      const q = map.project(f.geometry.coordinates);
      if (q.x < 20 || q.y < 20 || q.x > c.clientWidth - 20 || q.y > c.clientHeight - 20) continue;
      const hit = map.queryRenderedFeatures([[q.x - 3, q.y - 3], [q.x + 3, q.y + 3]], { layers: ['items-circles'] });
      if (hit.length) return { x: q.x, y: q.y };
    }
    return null;
  };
  await page.waitForFunction(`(${find})() !== null`);
  const p = await page.evaluate((fn) => eval(fn)(), `(${find})`);
  const box = await page.locator('#map canvas').boundingBox();
  return { x: box.x + p.x, y: box.y + p.y };
}

test('globe menu is grouped by system', async ({ page }) => {
  await open(page);
  const groups = await page.locator('#globe optgroup').evaluateAll((els) => els.map((e) => e.label));
  expect(groups).toEqual(['Earth & Moon', 'Mars & its moons']);
  await expect(page.locator('#globe optgroup[label="Earth & Moon"] option')).toHaveText(['Earth', 'Moon']);
});

test('era shortcut sets the range and shows as pressed', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Middle Ages' }).click();
  await expect(page.locator('#from-label')).toHaveText('500 CE');
  await expect(page.locator('#to-label')).toHaveText('1499');
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('y=500,1499');
  await expect(page.getByRole('button', { name: 'Middle Ages' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false');
});

test('slider tells the year to screen readers', async ({ page }) => {
  await open(page, '#y=1500,1600');
  await expect(page.locator('#from')).toHaveAttribute('aria-valuetext', '1500');
  await expect(page.locator('#to')).toHaveAttribute('aria-valuetext', '1600');
});

test('hover label shows name and dates', async ({ page }) => {
  await open(page);
  const pt = await markerPoint(page);
  await page.mouse.move(pt.x, pt.y);
  await expect(page.locator('#hover')).toBeVisible();
  await expect(page.locator('#hover')).not.toBeEmpty();
  await page.mouse.move(5, 400, { steps: 8 }); // a real mouse moves in many small steps
  await expect(page.locator('#hover')).toBeHidden();
});

test('selection ring, focus and Escape', async ({ page }) => {
  await open(page);
  const pt = await markerPoint(page);
  await page.mouse.click(pt.x, pt.y);
  await expect(page.locator('#info')).toBeVisible();
  await expect(page.locator('#info-heading')).toBeFocused();
  const selected = () => page.evaluate(() => window.histmap.map.getSource('selected').serialize().data.features.length);
  expect(await selected()).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('#info')).toBeHidden();
  expect(await selected()).toBe(0);
});

test('loading line is hidden when the map is idle', async ({ page }) => {
  await open(page);
  await expect(page.locator('#loading')).toHaveCount(1);
  await expect(page.locator('#loading')).toBeHidden();
});

test('a click in empty space next to the globe opens nothing', async ({ page }) => {
  await open(page);
  await page.mouse.move(5, 400, { steps: 8 });
  await page.mouse.click(5, 400);
  await page.waitForTimeout(300);
  await expect(page.locator('#info')).toBeHidden();
  await expect(page.locator('#hover')).toBeHidden();
});

const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
  test(`info panel with a long text stays clear of the slider (${size.width}px), no empty image frame`, async ({ page }) => {
    await page.setViewportSize(size);
    const long = 'A long summary sentence about this place. '.repeat(60);
    await page.route('https://en.wikipedia.org/api/rest_v1/**', (r) => r.fulfill({ json: { extract: long, thumbnail: null, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/X' } } } }));
    await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto('/');
    await page.waitForFunction(() => window.histmap?.ready === true);
    const pt = await markerPoint(page);
    await page.mouse.click(pt.x, pt.y);
    await expect(page.locator('#info-extract')).toContainText('A long summary');
    await expect(page.locator('#info-image')).toBeHidden();
    const info = await page.locator('#info').boundingBox();
    const time = await page.locator('#time').boundingBox();
    expect(overlap(info, time), `info ${JSON.stringify(info)} time ${JSON.stringify(time)}`).toBe(false);
  });
}
