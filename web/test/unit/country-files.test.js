// The HTML files of the Countries tab, as the build makes them (scripts/pages/plugin.mjs).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allPages, fill, reader } from '../../scripts/pages/plugin.mjs';
import { rootOf } from '../../src/countries/links.js';
import { render, routesOf } from '../../src/countries/site.js';

describe('the form of the pages', () => {
  const form = readFileSync('countries.html', 'utf8');
  const get = reader();
  const pages = allPages({ routesOf, render }, get, '2026-12-23');

  it('each page has its own title, text, address and picture, and no mark stays', () => {
    const titles = new Set();
    for (const [route, page] of pages) {
      const html = fill(form, route, page);
      expect(html, route).not.toMatch(/<!--(head|tabs|list|page)-->|undefined|\[object|NaN/);
      expect(html, route).toContain(`<link rel="canonical" href="https://histmap-1nn.pages.dev/${route}">`);
      expect(page.description.length, route).toBeGreaterThan(60);
      expect(existsSync(`public/briefings/cards/${page.image}.jpg`), `${route}: npm run briefings:cards`).toBe(true);
      expect(page.written, route).toMatch(/^\d{4}-\d\d-\d\d$/);
      titles.add(page.title);
    }
    expect(titles.size).toBe(routesOf(get).length);
  });
  it('fixes the paths of a page one step down, and marks its tab', () => {
    const html = fill(form, 'country/mali', render('country/mali', get, '2026-12-23'));
    expect(html).toContain('src="../src/countries/main.js"');
    expect(html).toContain('<a id="tab-map" href="../">Map</a>');
    expect(html).toContain('<a href="../countries" aria-current="true">Countries</a>');
    expect(html).toContain('data-view="country" data-route="country/mali"');
    expect(html).toMatch(/<a href="\.\.\/country\/mali" aria-current="page">Mali<\/a>/);
  });
  it('all links inside the site go to a page, and all links inside a page go to a part of it', () => {
    const html = new Map(pages.map(([route, page]) => [route, String(page.body)]));
    const ids = new Map([...html].map(([route, text]) => [route, [...text.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])]));
    const wrong = [];
    for (const [route, text] of html) {
      if (new Set(ids.get(route)).size !== ids.get(route).length) wrong.push(`${route}: an id two times`);
      for (const [, href] of text.matchAll(/<a [^>]*?href="([^"]+)"/g)) {
        if (/^https?:/.test(href)) continue;
        const [path, part] = href.replace(rootOf(route), '').split('#');
        const to = href.startsWith('#') ? route : path.split('?')[0];
        if (to === '') continue; // the map
        if (!html.has(to) || (part && !ids.get(to).includes(part))) wrong.push(`${route}: ${href}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
