// Vite plugin: the Countries tab as HTML files, one for each address (src/countries/site.js), so that each country has its own
// title, link preview and search result, and opens without a script.
//
// Build: takes the finished countries.html as the form of all pages, and adds sitemap.xml, robots.txt and 404.html.
// Dev server: makes a page when somebody opens it.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { esc, h } from '../../src/countries/html.js';
import { linksFrom, rootOf } from '../../src/countries/links.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const briefings = `${root}public/briefings/`;
/** The address of the site, for the links that must be complete: previews, the sitemap, "canonical". */
export const SITE = (process.env.HISTMAP_SITE ?? 'https://histmap-1nn.pages.dev').replace(/\/?$/, '/');
export const CARD = { width: 800, height: 420 };

/** Reads a file of public/briefings/ again only when it changed. */
export function reader(dir = briefings) {
  const seen = new Map();
  return (path) => {
    const time = statSync(dir + path).mtimeMs;
    if (seen.get(path)?.time !== time) seen.set(path, { time, data: JSON.parse(readFileSync(dir + path, 'utf8')) });
    return seen.get(path).data;
  };
}

/** The lines of <head> that are different on each page. */
export function headOf(route, page) {
  const card = `briefings/cards/${page.image}.jpg`;
  const meta = (key, content) => h('meta', { [key.startsWith('og:') || key.startsWith('article:') ? 'property' : 'name']: key, content });
  return [
    h('title', {}, `${page.title} – histmap`),
    meta('description', page.description),
    h('link', { rel: 'canonical', href: SITE + route }),
    meta('og:site_name', 'histmap'), meta('og:type', ['country', 'group', 'state'].includes(page.view) ? 'article' : 'website'),
    meta('og:title', page.title), meta('og:description', page.description), meta('og:url', SITE + route),
    ...(existsSync(`${root}public/${card}`) ? [meta('og:image', SITE + card), meta('og:image:width', CARD.width), meta('og:image:height', CARD.height), meta('twitter:card', 'summary_large_image')] : [meta('twitter:card', 'summary')]),
    page.written && meta('article:modified_time', page.written),
  ].filter(Boolean).join('\n    ');
}

/** The pages of the header: [address, name]. The first two are also the tabs of the map. */
const TABS = [['countries', 'Countries'], ['compare', 'Compare'], ['groups', 'Armed groups'], ['forecasts', 'Forecasts'], ['states', 'Old states']];
const TAB_OF = { country: 'countries', group: 'groups', state: 'states' };
function tabs(route) {
  const { root: up } = linksFrom(rootOf(route));
  const [kind, id] = route.split('/');
  return [h('a', { id: 'tab-map', href: up }, 'Map'), ...TABS.map(([to, name]) => h('a', { href: up + to, 'aria-current': (TAB_OF[kind] ?? kind) === to ? (id ? 'true' : 'page') : null }, name))].join('\n        ');
}

/** Puts a page in its form (countries.html): the marks <!--head-->, <!--tabs-->, <!--list--> and <!--page-->. */
export function fill(form, route, page) {
  const up = rootOf(route);
  const marks = { '<!--head-->': headOf(route, page), '<!--tabs-->': tabs(route), '<!--list-->': String(page.list), '<!--page-->': String(page.body), 'data-view=""': `data-view="${page.view}" data-route="${esc(route)}"` };
  let html = form;
  for (const mark of Object.keys(marks)) if (!html.includes(mark)) throw new Error(`countries.html has no ${mark}`);
  if (up !== './') html = html.replace(/(\s(?:src|href)=")\.\//g, `$1${up}`);
  for (const [mark, text] of Object.entries(marks)) html = html.replace(mark, () => text);
  return html;
}

/** For all wrong addresses, at any depth: it needs no other file. */
const missing = () => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>No such page – histmap</title>
    <style>
      body { margin: 0; padding: 18vh 24px; background: #070b1a; color: #d8ccb0; font: 20px/1.5 'EB Garamond', Georgia, serif; }
      main { max-width: 34rem; margin: 0 auto; } h1 { color: #efe3c4; font-size: 44px; line-height: 1.1; margin: 0 0 12px; } a { color: #efe3c4; text-decoration-color: #c9a54a; }
    </style>
  </head>
  <body><main><h1>No such page</h1><p>The address is wrong, or the page has moved. Go to <a href="${SITE}">the map</a> or to <a href="${SITE}countries">all countries</a>.</p></main></body>
</html>
`;

const sitemap = (pages) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([route, day]) => `<url><loc>${esc(SITE + route)}</loc>${day ? `<lastmod>${day}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;

/** The HTML files of all pages: [[route, page]]. */
export function allPages(site, get, today) {
  return site.routesOf(get).map((route) => [route, site.render(route, get, today)]);
}

export function countryPages() {
  const get = reader();
  return {
    name: 'histmap-country-pages',
    enforce: 'post',
    /** The map page: its link preview. */
    transformIndexHtml(html, { path }) {
      if (!/(^|\/)index\.html$/.test(path)) return undefined;
      const about = 'A globe with the places of English Wikipedia and the borders of the world through time, and a page for each country today.';
      const image = `${SITE}briefings/cards/histmap.jpg`;
      const meta = (key, content) => ({ tag: 'meta', attrs: { [key.startsWith('og:') ? 'property' : 'name']: key, content }, injectTo: 'head' });
      return [
        meta('description', about), { tag: 'link', attrs: { rel: 'canonical', href: SITE }, injectTo: 'head' }, meta('og:site_name', 'histmap'), meta('og:type', 'website'), meta('og:title', 'histmap: history on a globe'), meta('og:description', about),
        meta('og:url', SITE), meta('og:image', image), meta('og:image:width', CARD.width), meta('og:image:height', CARD.height), meta('twitter:card', 'summary_large_image'),
      ];
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        try {
          const route = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1).replace(/\.html$/, '');
          const site = await server.ssrLoadModule('/src/countries/site.js');
          const page = route && site.render(route, get);
          if (!page) { next(); return; }
          const form = readFileSync(`${root}countries.html`, 'utf8').replace(/(\s(?:src|href)=")\.\//g, '$1/');
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml(req.url, fill(form, route, page)));
        } catch (e) {
          next(e);
        }
      });
    },
    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        const form = bundle['countries.html'];
        if (!form) throw new Error('The build has no countries.html');
        const site = await import('../../src/countries/site.js');
        const text = String(form.source);
        const pages = allPages(site, get);
        const emit = (fileName, source) => this.emitFile({ type: 'asset', fileName, source });
        for (const [route, page] of pages) {
          if (route === 'countries') form.source = fill(text, route, page);
          else emit(`${route}.html`, fill(text, route, page));
        }
        emit('sitemap.xml', sitemap([['', null], ...pages.map(([route, page]) => [route, page.written])]));
        emit('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
        emit('404.html', missing());
      },
    },
  };
}
