// The DOM of the Countries tab. Page texts are data: they go in as text nodes, never as HTML.
import { LIKELIHOOD, ROLES, ageNotice, chamberSegments, formatDate, isoDay, nextVotes } from './model.js';

/** An element: h('p', { class: 'x' }, 'text', child, ...); null children are left out. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v === true ? '' : v);
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const number = new Intl.NumberFormat('en');
const compact = (v) => {
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)} billion`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)} million`;
  return number.format(v);
};

const refLinks = (refs) => h('span', { class: 'refs' }, refs.map((r) => h('a', { href: `#source-${r}`, 'data-source': r, 'aria-label': `Source ${r}` }, String(r))));

/** The countries by region (or, with a search, the hits in one list). */
export function listView(hits, currentId, grouped) {
  const link = ({ entry, via }) => h(
    'li', {},
    h('a', { href: `#${entry.id}`, 'aria-current': entry.id === currentId ? 'page' : null }, entry.name),
    via && h('span', { class: 'via' }, via),
  );
  if (!grouped) return h('ul', {}, hits.map(link));
  const regions = [...new Set(hits.map((x) => x.entry.region))].sort((a, b) => a.localeCompare(b));
  return h('div', {}, regions.map((region) => h('section', {}, h('h2', {}, region), h('ul', {}, hits.filter((x) => x.entry.region === region).map(link)))));
}

function about() {
  return h(
    'p', { class: 'about' },
    'An AI model (Claude) writes these pages from the sources that each page lists, and a script checks the names and numbers against them. '
    + 'The aims of a party are what the party says it wants, not a judgement of it. Check the sources before you rely on a detail. '
    + 'The text is based on English Wikipedia and, for the aims of many parties, on their programmes and on news reports. It is available under ',
    h('a', { href: 'https://creativecommons.org/licenses/by-sa/4.0/', target: '_blank', rel: 'noopener' }, 'CC BY-SA 4.0'), '.',
  );
}

/** The start page: what the tab is, and the next votes. */
export function homeView(entries, today = isoDay()) {
  const votes = nextVotes(entries, today).slice(0, 24);
  const months = [...new Set(votes.map((v) => v.next.date.slice(0, 7)))];
  return h(
    'article', { class: 'home' },
    h('h1', {}, 'Countries today'),
    h('p', { class: 'summary' }, `Where ${entries.length} countries stand now, what is likely to come next, and what each political party wants.`),
    votes.length > 0 && h(
      'section', { 'aria-labelledby': 'votes' },
      h('h2', { id: 'votes' }, 'Next national votes'),
      h('dl', { class: 'calendar' }, months.map((m) => [
        h('dt', {}, formatDate(m)),
        votes.filter((v) => v.next.date.startsWith(m)).map((v) => h(
          'dd', {}, h('a', { href: `#${v.id}` }, v.name), ` ${v.next.what}`,
          v.next.date.length === 10 && h('span', { class: 'day' }, formatDate(v.next.date).replace(/ \d+$/, '')),
        )),
      ])),
    ),
    about(),
  );
}

function facts(page, figures) {
  const rows = [
    ['System', page.system],
    ...page.leaders.map((l) => [l.role, l.party ? `${l.name} (${l.party})` : l.name]),
    ['Next vote', page.next ? `${page.next.what}, ${page.next.by ? 'by ' : ''}${formatDate(page.next.date)}` : 'No date is set'],
    figures.population && ['Population', `${compact(figures.population.v)} (${figures.population.y})`],
    figures.gdpPerHead && ['GDP per person', `$${number.format(figures.gdpPerHead.v)} (${figures.gdpPerHead.y})`],
    figures.inflation && ['Inflation', `${figures.inflation.v}% (${figures.inflation.y})`],
    figures.unemployment && ['Unemployment', `${figures.unemployment.v}% (${figures.unemployment.y})`],
  ].filter(Boolean);
  return h('dl', { class: 'facts' }, rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
}

/** Growth by year: filled columns for the past, outlined columns for the forecast, one zero line. */
function growthChart(growth, sources) {
  const { points, from } = growth;
  const high = Math.max(0, ...points.map((p) => p.v));
  const low = Math.min(0, ...points.map((p) => p.v));
  const span = high - low || 1;
  const pct = (v) => `${((v / span) * 100).toFixed(2)}%`;
  const forecast = points.some((p) => p.f);
  return h(
    'figure', { class: 'growth' },
    h('figcaption', {}, h('strong', {}, 'Growth of the economy'), ` Change of real GDP in a year, in %.${forecast ? ' Outlined columns are forecasts.' : ''}`),
    h('ol', { class: 'columns', style: `--zero: ${pct(-low)}` }, points.map((p) => h(
      'li', { class: p.f ? 'forecast' : null },
      h('span', { class: 'year' }, String(p.y)),
      h('span', { class: 'plot' },
        h('span', { class: `column${p.v < 0 ? ' below' : ''}`, style: `height: ${pct(Math.abs(p.v))}` }),
        // Each column has its value: there are ten at most, so no tip is necessary.
        h('span', { class: 'value', style: `bottom: calc(${pct(-low)} + ${pct(Math.max(0, p.v))})` }, String(p.v).replace('-', '−'), h('span', { class: 'unseen' }, `%${p.f ? ', forecast' : ''}`))),
    ))),
    h('p', { class: 'credit' }, 'Data: ', h('a', { href: sources[from].url, target: '_blank', rel: 'noopener' }, sources[from].title), `, ${sources[from].licence}`),
  );
}

const SEGMENT_NAMES = { government: 'Government', support: 'Supports it', other: 'Others and empty seats', opposition: 'Opposition' };

/** The balance of the chamber: one strip from the government side to the opposition side, with the majority line. */
function chamberStrip(page) {
  const chamber = chamberSegments(page);
  if (!chamber) return null;
  const { total, majority, segments } = chamber;
  const share = (n) => `${((n / total) * 100).toFixed(3)}%`;
  return h(
    'figure', { class: 'chamber' },
    h('figcaption', {}, h('strong', {}, page.chamber.name), ` ${number.format(total)} seats, ${number.format(majority)} for a majority.`),
    h('div', { class: 'strip', 'aria-hidden': 'true' },
      segments.map((s) => h('span', { class: `seats ${s.role}`, style: `width: ${share(s.seats)}`, 'data-tip': `${SEGMENT_NAMES[s.role]}: ${s.seats}` })),
      h('span', { class: 'half' })),
    h('ul', { class: 'key' }, segments.map((s) => h('li', {}, h('span', { class: `swatch-box ${s.role}`, 'aria-hidden': 'true' }), `${SEGMENT_NAMES[s.role]} `, h('b', {}, number.format(s.seats))))),
  );
}

function partiesView(page) {
  const groups = Object.keys(ROLES).map((role) => [role, page.parties.filter((p) => p.role === role)]).filter(([, list]) => list.length);
  return h(
    'section', { 'aria-labelledby': 'parties' },
    h('h2', { id: 'parties' }, 'Parties and what they want'),
    chamberStrip(page),
    page.partiesNote && h('p', {}, page.partiesNote.text, refLinks(page.partiesNote.refs)),
    groups.map(([role, list]) => h(
      'section', { class: 'role' },
      h('h3', {}, ROLES[role]),
      list.map((p) => h(
        'div', { class: 'party' },
        h('h4', {}, p.name, p.short && p.short !== p.name && h('span', { class: 'short' }, ` ${p.short}`)),
        h('p', { class: 'meta' }, [p.position, p.seats !== null && `${number.format(p.seats)} ${p.seats === 1 ? 'seat' : 'seats'}`].filter(Boolean).join(', '), !p.aims.length && refLinks(p.refs)),
        p.aims.length > 0 && h('ul', {}, p.aims.map((a, i) => h('li', {}, a, i === p.aims.length - 1 && refLinks(p.refs)))),
      )),
    )),
    page.parties.some((p) => !p.aims.length) && h('p', { class: 'meta' }, 'A party without a list: we found no published programme that says clearly what it wants.'),
  );
}

/** One country. `country` = { page, figures, sources (of the figures), local, colour, mapLink }. */
export function countryView({ page, figures = {}, figureSources, local, colour, mapLink }, today = isoDay()) {
  const notice = ageNotice(page, today);
  return h(
    'article', { class: 'country', style: colour ? `--country: ${colour}` : null },
    h('p', { class: 'back' }, h('a', { href: '#' }, 'All countries')),
    h('h1', { tabindex: '-1' }, page.name, local && local !== page.name && h('span', { class: 'local' }, ` ${local}`)),
    h('p', { class: 'written' }, `Written on ${formatDate(page.asOf)}. `, mapLink && h('a', { href: mapLink }, 'Show on the map')),
    notice && h('p', { class: 'notice', role: 'note' }, notice),
    h('p', { class: 'summary' }, page.summary),
    facts(page, figures),
    h(
      'section', { 'aria-labelledby': 'situation' },
      h('h2', { id: 'situation' }, 'The situation now'),
      page.situation.map((s) => [h('h3', {}, s.title), h('p', {}, s.text, refLinks(s.refs))]),
    ),
    h(
      'section', { 'aria-labelledby': 'outlook' },
      h('h2', { id: 'outlook' }, 'What comes next'),
      h('ul', { class: 'expected' }, page.expected.map((e) => h('li', { class: e.likelihood }, h('b', {}, LIKELIHOOD[e.likelihood]), h('span', {}, e.text, refLinks(e.refs))))),
      page.calendar.length > 0 && [
        h('h3', {}, 'On the calendar'),
        h('dl', { class: 'calendar' }, page.calendar.map((c) => [h('dt', {}, formatDate(c.date)), h('dd', {}, c.text, refLinks(c.refs))])),
      ],
      figures.growth && growthChart(figures.growth, figureSources),
    ),
    partiesView(page),
    h(
      'section', { class: 'sources', 'aria-labelledby': 'sources' },
      h('h2', { id: 'sources' }, 'Sources'),
      h('ol', {}, page.sources.map((s, i) => h(
        'li', { id: `source-${i + 1}`, tabindex: '-1' },
        h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.title), ` ${origin(s)}`,
      ))),
      about(),
    ),
  );
}

/** Where a source comes from: a party programme or a report has a publisher; Wikipedia has versions. */
function origin(s) {
  if (s.publisher) return [s.publisher, s.date && formatDate(s.date)].filter(Boolean).join(', ');
  return `${s.url.includes('wikipedia.org') ? 'Wikipedia, version of' : 'read on'} ${formatDate(s.date)}`;
}

export function errorView(text) {
  return h('article', { class: 'error' }, h('h1', {}, 'This page did not load'), h('p', {}, text), h('p', {}, h('a', { href: '#' }, 'All countries')));
}
