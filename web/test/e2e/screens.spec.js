import { expect, test } from '@playwright/test';

const VIEWS = [
  { name: 'desktop-earth', size: { width: 1280, height: 800 }, hash: '' },
  { name: 'desktop-moon', size: { width: 1280, height: 800 }, hash: '#globe=moon' },
  { name: 'desktop-mars', size: { width: 1280, height: 800 }, hash: '#globe=mars' },
  { name: 'phone-earth', size: { width: 390, height: 844 }, hash: '' },
];

for (const v of VIEWS) {
  test(`screens: ${v.name}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(v.size);
    await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto(`/${v.hash}`);
    await page.waitForFunction(() => window.histmap?.ready === true);
    await page.screenshot({ path: `test-results/screens/${v.name}.png` });
    expect(errors).toEqual([]);
  });
}
