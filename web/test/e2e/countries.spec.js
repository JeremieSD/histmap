// The Countries tab (countries.html). No map: the pages are static files.
import { expect, test } from '@playwright/test';

test('the tabs go from the map to the countries and back to the same view', async ({ page }) => {
  await page.goto('/#lat=48&lon=11&z=4');
  await page.waitForFunction(() => sessionStorage.getItem('histmap:view') !== null || !!document.querySelector('canvas'));
  await page.keyboard.press('Tab');
  await expect(page.locator('#top .tabs [aria-current]')).toHaveText('Map');
  await page.evaluate(() => sessionStorage.setItem('histmap:view', '#globe=earth&lat=48.0000&lon=11.0000&z=4.00'));
  await page.getByRole('link', { name: 'Countries' }).click();
  await expect(page.locator('h1')).toHaveText('Countries today');
  await expect(page.locator('#tab-map')).toHaveAttribute('href', './#globe=earth&lat=48.0000&lon=11.0000&z=4.00');
});

test('a country opens from the list, with its parts, and the link is the country', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/countries.html');
  await page.locator('#list').getByRole('link', { name: 'France', exact: true }).click();
  await expect(page).toHaveURL(/#france$/);
  await expect(page).toHaveTitle('France – histmap');
  await expect(page.locator('main h1')).toContainText('France');
  await expect(page.locator('main h1')).toBeFocused();
  for (const name of ['The situation now', 'What comes next', 'Parties and what they want', 'Sources']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await expect(page.locator('#list [aria-current]')).toHaveText('France');
  // A source number goes to its source; the link stays the country.
  await page.locator('a[data-source]').first().click();
  await expect(page.locator('#source-1')).toBeFocused();
  await expect(page).toHaveURL(/#france$/);
  await expect(page.getByRole('link', { name: 'Show on the map' })).toHaveAttribute('href', /^\.\/#globe=earth&lat=[\d.]+&lon=/);
  await page.goBack();
  await expect(page.locator('h1')).toHaveText('Countries today');
  expect(errors).toEqual([]);
});

test('the search finds a country by its name and by a party', async ({ page }) => {
  await page.goto('/countries.html');
  await page.locator('#find').fill('germ');
  await expect(page.locator('#list a')).toHaveText(['Germany']);
  await page.locator('#find').fill('national rally');
  await expect(page.locator('#list li', { hasText: 'France' })).toContainText('National Rally (RN)');
  await page.locator('#find').fill('germ');
  await page.locator('#find').press('Enter');
  await expect(page.locator('main h1')).toContainText('Germany');
});

test('a wrong link shows the start page; a file that does not load gives a message', async ({ page }) => {
  await page.goto('/countries.html#atlantis');
  await expect(page.locator('h1')).toHaveText('Countries today');
  await page.route('**/briefings/pages/spain.json', (route) => route.abort());
  await page.goto('/countries.html#spain');
  await expect(page.locator('h1')).toHaveText('This page did not load');
});

test('on a phone nothing is wider than the screen, and the list hides behind a country', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const hash of ['', '#united-states', '#bosnia-and-herzegovina', '#iraq']) {
    await page.goto(`/countries.html${hash}`);
    await expect(page.locator('main h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await expect(page.locator('#find')).toBeVisible({ visible: hash === '' });
    await page.goto('about:blank');
  }
});
