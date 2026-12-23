// The pages of the Countries tab. No map: each page is a static HTML file.
import { expect, test } from '@playwright/test';

test('the tabs go from the map to the countries and back to the same view', async ({ page }) => {
  await page.goto('/#lat=48&lon=11&z=4');
  // The map saves its view itself, when it is ready and after each move.
  const saved = () => page.evaluate(() => sessionStorage.getItem('histmap:view'));
  await expect.poll(saved, { timeout: 30_000 }).toMatch(/lat=48\.0+&lon=11\.0+&z=4\.0+/);
  await page.keyboard.press('Tab');
  await expect(page.locator('#top .tabs [aria-current]')).toHaveText('Map');
  await page.getByRole('link', { name: 'Countries' }).click();
  await expect(page.locator('h1')).toHaveText('Countries today');
  await expect(page.locator('#tab-map')).toHaveAttribute('href', `./${await saved()}`);
  await page.locator('#list').getByRole('link', { name: 'France', exact: true }).click();
  await expect(page.locator('#tab-map')).toHaveAttribute('href', `../${await saved()}`);
});

test('a country opens from the list at its own address, with its parts', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/countries');
  await page.locator('#list').getByRole('link', { name: 'France', exact: true }).click();
  await expect(page).toHaveURL(/\/country\/france$/);
  await expect(page).toHaveTitle('France: situation, history, outlook and parties – histmap');
  await expect(page.locator('main h1')).toContainText('France');
  for (const name of ['The situation now', 'How it got here', 'Armed groups', 'What comes next', 'The long term', 'Parties and what they want', 'Sources']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await expect(page.locator('#list [aria-current]')).toHaveText('France');
  await expect(page.locator('#list [aria-current]')).toBeInViewport();
  // A source number goes to its source, a part name to its part.
  await page.locator('.refs a').first().click();
  await expect(page.locator('#source-1')).toBeInViewport();
  await expect(page).toHaveURL(/\/country\/france#source-1$/);
  await page.getByRole('navigation', { name: 'Parts of this page' }).getByRole('link', { name: 'The long term' }).click();
  await expect(page.locator('#long-term')).toBeInViewport();
  // A pointer on a line shows the value of a year.
  const chart = page.getByRole('img', { name: /^Children per woman/ });
  await chart.scrollIntoViewIfNeeded();
  const box = await chart.boundingBox();
  const reading = page.locator('figure', { has: chart }).locator('.reading');
  await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2);
  await expect(reading).toHaveText(/^2100: \d\.\d \(projection\)$/);
  await page.mouse.move(box.x + box.width / 2, box.y - 120);
  await expect(reading).toHaveText(/^Fertility rate/);
  await expect(page.getByRole('link', { name: 'Show on the map', exact: true })).toHaveAttribute('href', /^\.\.\/#globe=earth&lat=[\d.]+&lon=/);
  // The sentences that we test later.
  await page.getByText(/^Our forecasts with a percentage/).click();
  await expect(page.locator('.checks dd').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('a turning point opens the map at its place, with the borders before and after it', async ({ page }) => {
  await page.goto('/country/poland');
  const part = page.locator('section[aria-labelledby=history]');
  await expect(part.locator('.turns > li')).toHaveCount(8);
  const link = part.getByRole('link', { name: 'Open the map at the borders of 1800' });
  await expect(link).toHaveAttribute('href', /&y=\d{4},1800&u=0$/);
  await expect(link.getByRole('img')).toHaveAccessibleName(/^The land of Poland in 1800: .*Prussia/);
  await link.click();
  await expect(page).toHaveURL(/#globe=earth&lat=5\d(\.\d+)?&lon=(1|2)\d(\.\d+)?&.*y=\d{4},1800/);
  // The Countries tab goes back to the country.
  await page.goBack();
  await expect(page.locator('main h1')).toContainText('Poland');
});

test('the search finds a country, a party, an armed group and an old state, on each page', async ({ page }) => {
  await page.goto('/country/mali');
  const find = page.locator('#find');
  await find.fill('germ');
  await expect(page.locator('#list a').first()).toHaveText('Germany'); // the country of today first, then the old states
  await expect(page.locator('#list li', { hasText: '1871–1918' }).getByRole('link')).toHaveAttribute('href', '../state/german-empire');
  await find.fill('national rally');
  await expect(page.locator('#list li', { hasText: 'France' })).toContainText('National Rally (RN)');
  await find.fill('boko');
  await expect(page.locator('#list li', { hasText: 'Armed group' }).getByRole('link')).toHaveAttribute('href', '../group/boko-haram');
  await find.fill('');
  await expect(page.locator('#list [aria-current]')).toHaveText('Mali');
  await find.fill('germ');
  await find.press('Enter');
  await expect(page).toHaveURL(/\/country\/germany$/);
});

test('old links go to the new address; a wrong address is an error', async ({ page }) => {
  await page.goto('/countries.html#poland');
  await expect(page).toHaveURL(/\/country\/poland$/);
  await page.goto('/countries.html#atlantis');
  await expect(page.locator('h1')).toHaveText('Countries today');
  expect((await page.goto('/country/atlantis')).status()).toBe(404);
});

test('compare: the map, the table and the chosen countries work together', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/compare');
  await expect(page.locator('body[data-ready=yes]')).toHaveCount(1);
  const land = (id) => page.locator(`.world path[data-id=${id}]:not(.dot)`);
  await expect(land('niger')).toHaveClass('s4');

  // Another number colours the map, sorts the table and stays in the address.
  await page.getByLabel('Colour by').selectOption('gdp');
  await expect(land('niger')).toHaveClass('s0');
  await expect(page).toHaveURL(/\/compare\?by=gdp$/);
  await expect(page.locator('#rows th[aria-sort=descending]')).toHaveText('GDP per person');
  const first = page.locator('#rows tbody tr').first();
  await expect(first).toContainText('Monaco');
  await page.getByRole('button', { name: 'GDP per person' }).click();
  await expect(first).not.toContainText('Monaco');

  // A region moves the map and makes the table shorter.
  await page.getByLabel('Region').selectOption('South America');
  await expect(page.locator('#rows tbody tr')).toHaveCount(12);
  await expect.poll(() => page.locator('svg.world').getAttribute('viewBox')).not.toMatch(/^0 0 /);

  // The tip says the number and the place; a click puts the country side by side.
  await land('brazil').hover();
  await expect(page.locator('#tip')).toHaveText(/^Brazil \$[\d,]+\d+ of \d+$/);
  await land('brazil').click();
  await page.getByRole('checkbox', { name: 'Chile side by side' }).check();
  await page.getByLabel('Add a country side by side').fill('Poland');
  await expect(page.locator('.picked li')).toHaveText([/Brazil/, /Chile/, /Poland/]);
  await expect(page).toHaveURL(/with=brazil,chile,poland$/);
  await expect(page.locator('.side .words').first()).not.toContainText('…');
  await expect(page.getByRole('img', { name: /^Population, 2025 = 100: Brazil .*; Chile .*; Poland/ })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Chile' }).click();
  await expect(page.locator('.picked li')).toHaveCount(2);

  // The address opens the same state.
  await page.reload();
  await expect(page.locator('.picked li')).toHaveText([/Brazil/, /Poland/]);
  await expect(page.getByLabel('Region')).toHaveValue('South America');
  await expect(page.locator('#rows th[aria-sort=ascending]')).toHaveText('GDP per person');
  await expect(page.getByRole('checkbox', { name: 'Brazil side by side' })).toBeChecked();
  expect(errors).toEqual([]);
});

test('armed groups: the list, a group in more than one country, and its places', async ({ page }) => {
  await page.goto('/groups');
  await page.getByRole('link', { name: 'Boko Haram', exact: true }).click();
  await expect(page).toHaveURL(/\/group\/boko-haram$/);
  await expect(page.getByRole('img', { name: /^Map: Boko Haram is active in .*Nigeria$/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Where it stands now' })).toBeVisible();
  await page.locator('section[aria-labelledby=countries]').getByRole('link', { name: 'Nigeria' }).click();
  await expect(page).toHaveURL(/\/country\/nigeria#group-boko-haram$/);
  await expect(page.locator('#group-boko-haram')).toBeInViewport();
  await page.locator('#group-boko-haram').getByRole('link', { name: /in all countries$/ }).click();
  await expect(page).toHaveURL(/\/group\/boko-haram$/);
});

test('old states: the list, a page, its map and its links', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/states');
  await page.locator('.eras').getByRole('link', { name: 'Ottoman Empire', exact: true }).click();
  await expect(page).toHaveURL(/\/state\/ottoman-empire$/);
  await expect(page.locator('main h1')).toHaveText('Ottoman Empire');
  await expect(page.locator('.old-map svg .outline')).toBeVisible();
  await expect(page.locator('.old-map a')).toHaveAttribute('href', /^\.\.\/#globe=earth&lat=[\d.]+&lon=[\d.]+&z=[\d.]+&y=\d+,\d+$/);
  await page.locator('section[aria-labelledby=today]').getByRole('link', { name: 'Turkey', exact: true }).click();
  await expect(page).toHaveURL(/\/country\/turkey#history$/);
  // The search finds an old state by a name of the map.
  await page.locator('#find').fill('ottoman');
  await expect(page.locator('#list').getByRole('link', { name: 'Ottoman Empire' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('forecasts: the score and the next dates', async ({ page }) => {
  await page.goto('/forecasts');
  await expect(page.locator('#score')).toHaveText('How good are they?');
  await expect(page.locator('.claims li:visible').first()).toBeVisible();
  const closed = page.locator('details:not([open])').first();
  await closed.locator('summary').click();
  await expect(page.locator('details[open] .claims li').last()).toBeVisible();
});

test('a page reads its own day: past votes go away', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2028-02-01T12:00:00Z'));
  await page.goto('/country/poland');
  await expect(page.locator('.notice:visible')).toContainText('was due by 11 November 2027');
  await expect(page.locator('.facts').first()).toContainText('Last known vote');
});

test('on a phone nothing is wider than the screen, and the list hides behind a page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['countries', 'country/united-states', 'country/bosnia-and-herzegovina', 'country/iraq', 'country/malaysia', 'compare?with=bosnia-and-herzegovina,saint-vincent,poland', 'groups', 'group/jnim', 'forecasts', 'states', 'state/ottoman-empire']) {
    await page.goto(`/${path}`);
    await expect(page.locator('main h1')).toBeVisible();
    if (path.startsWith('compare')) await expect(page.locator('.picked li')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
    // The tabs fit too.
    expect(await page.evaluate(() => { const t = document.querySelector('#bar .tabs'); return t.scrollWidth - t.clientWidth; }), path).toBeLessThanOrEqual(0);
    await expect(page.locator('#find')).toBeVisible({ visible: path === 'countries' });
  }
});
