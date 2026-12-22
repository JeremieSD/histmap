// The DOM of the Countries tab. Page texts are data: they go in as text nodes, never as HTML.
import { LIKELIHOOD, ROLES, STANCES, ageNotice, axisEnd, chamberSegments, formatDate, isoDay, lastDay, linePoints, nextVotes, withHistory, yearName } from './model.js';

/** An element: h('p', { class: 'x' }, 'text', child, ...); null children are left out. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v === true ? '' : v);
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';
/** The same for SVG. */
function svg(tag, props = {}, ...children) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined) el.setAttribute(k, v);
  el.append(...children.flat(Infinity).filter(Boolean));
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
    + 'The text is based on English Wikipedia and, for the aims of many parties and for AI, on programmes, official pages and news reports. It is available under ',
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
    h('p', { class: 'summary' }, `Where ${entries.length} countries stand now, how they got here, which armed groups are active, what is likely to come next and in the long term, and what each political party wants.`),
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

function facts(page, figures, today) {
  const over = page.next && lastDay(page.next.date) < today; // the notice says it too
  const rows = [
    ['System', page.system],
    ...page.leaders.map((l) => [l.role, l.party ? `${l.name} (${l.party})` : l.name]),
    [over ? 'Last known vote' : 'Next vote', page.next ? `${page.next.what}, ${page.next.by ? 'by ' : ''}${formatDate(page.next.date)}` : 'No date is set'],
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
    credit(sources[from]),
  );
}

const credit = (source, ...more) => h('p', { class: 'credit' }, 'Data: ', h('a', { href: source.url, target: '_blank', rel: 'noopener' }, source.title), `, ${source.licence}`, ...more);

function armedView({ armed }, long, sources, now) {
  const deaths = long?.deaths;
  const inOrder = Object.keys(STANCES).map((stance) => [stance, armed.groups.filter((g) => g.stance === stance)]).filter(([, list]) => list.length);
  return h(
    'section', { 'aria-labelledby': 'armed' },
    h('h2', { id: 'armed', tabindex: '-1' }, 'Armed groups'),
    h('p', {}, armed.text, refLinks(armed.refs)),
    deaths && [
      // Many texts already give this count.
      !armed.text.includes('Uppsala') && h('p', { class: 'deaths' }, h('b', {}, number.format(deaths[now - 1] ?? 0)), ` people died in armed conflict on its territory in ${now - 1}`,
        deaths[now] !== undefined && [', and ', h('b', {}, number.format(deaths[now])), ` from January to September ${now} (provisional)`], '.'),
      credit(sources.ucdp),
    ],
    inOrder.map(([stance, list]) => h(
      'section', { class: 'role' },
      h('h3', {}, STANCES[stance]),
      list.map((g) => h(
        'div', { class: 'party' },
        h('h4', {}, g.name, g.short && g.short !== g.name && h('span', { class: 'short' }, ` ${g.short}`)),
        h('p', { class: 'meta' }, g.kind),
        h('dl', { class: 'group' },
          g.area && [h('dt', {}, 'Where'), h('dd', {}, g.area)],
          g.strength && [h('dt', {}, 'Strength'), h('dd', {}, g.strength)],
          g.aims.length > 0 && [h('dt', {}, 'Wants'), g.aims.map((a) => h('dd', {}, a))],
          h('dt', {}, 'Now'), h('dd', {}, g.now, refLinks(g.refs))),
      )),
    )),
  );
}

const BOX = { w: 300, h: 130 };
/** One line from 1950 to 2100: solid to this year, dotted for the projection. A pointer on it shows the value of a year. */
function lineChart({ title, note, years, values, now, format, unit, mark }) {
  const high = axisEnd(Math.max(...values, mark?.v ?? 0));
  const points = linePoints(years, values, { ...BOX, low: 0, high });
  const xOf = (year) => ((year - years[0]) / (years.at(-1) - years[0])) * BOX.w;
  const path = (list) => `M${list.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
  const last = years.findLastIndex((y) => y <= now);
  const yMark = mark && BOX.h - (mark.v / high) * BOX.h;
  const line = svg('g', { class: 'pointer', visibility: 'hidden' }, svg('line', { y1: 0, y2: BOX.h }), svg('circle', { r: 4.5 }));
  const read = h('span', { class: 'reading' }, note);
  const plot = svg(
    'svg', { viewBox: `-1 -16 ${BOX.w + 2} ${BOX.h + 40}`, role: 'img', 'aria-label': `${title}: ${format(values[0])} in ${years[0]}, ${format(values[last])} in ${years[last]}, ${format(values.at(-1))} in ${years.at(-1)}` },
    svg('rect', { class: 'ahead', x: xOf(now), y: 0, width: BOX.w - xOf(now), height: BOX.h }),
    [0, high].map((v) => svg('line', { class: 'grid', x1: 0, x2: BOX.w, y1: BOX.h - (v / high) * BOX.h, y2: BOX.h - (v / high) * BOX.h })),
    svg('text', { x: 0, y: -4, class: 'tick' }, `${format(high, true)}${unit ? ` ${unit}` : ''}`),
    mark && [svg('line', { class: 'mark', x1: 0, x2: BOX.w, y1: yMark, y2: yMark }), svg('text', { class: 'tick', x: 0, y: yMark - 4 }, mark.text)],
    svg('path', { class: 'past', d: path(points.slice(0, last + 1)) }),
    svg('path', { class: 'projection', d: path(points.slice(last)) }),
    [1950, 2000, 2050, 2100].map((y) => svg('text', { class: 'tick', x: xOf(y), y: BOX.h + 17, 'text-anchor': y === 1950 ? 'start' : y === 2100 ? 'end' : 'middle' }, String(y))),
    line,
  );
  const show = (e) => {
    const r = plot.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * (BOX.w + 2) - 1;
    const i = points.reduce((best, p, n) => (Math.abs(p[0] - x) < Math.abs(points[best][0] - x) ? n : best), 0);
    line.setAttribute('visibility', 'visible');
    line.setAttribute('transform', `translate(${points[i][0].toFixed(1)} 0)`);
    line.lastChild.setAttribute('cy', points[i][1].toFixed(1));
    read.textContent = `${years[i]}: ${format(values[i])}${years[i] > now ? ' (projection)' : ''}`;
  };
  plot.addEventListener('pointermove', show);
  plot.addEventListener('pointerdown', show);
  plot.addEventListener('pointerleave', () => { line.setAttribute('visibility', 'hidden'); read.textContent = note; });
  return h('figure', { class: 'line' }, h('figcaption', {}, h('strong', {}, title), read), plot);
}

const QUARTERS = { '03': 'January to March', '06': 'April to June', '09': 'July to September', 12: 'October to December' };
const quarter = (day) => `${QUARTERS[day.slice(5, 7)]} ${day.slice(0, 4)}`;

/** The numbers of the long term: two lines and a table with this year, 2050 and 2100. */
function peopleFigures(own, long, newest) {
  const { years, now, sources } = long;
  const at = [now, 2050, 2100];
  const { population, fertility, age, old, work } = own;
  const million = Math.max(...population.line) >= 1e6;
  const rows = [
    ['Population', at.map((y) => compact(population.at[y]))],
    ['Children per woman', at.map((y) => fertility.at[y].toFixed(1))],
    ['Median age', at.map((y) => String(age[y]))],
    ['Aged 15 to 64', at.map((y) => `${work[y]}%`)],
    ['Aged 65 or more', at.map((y) => `${old[y]}%`)],
  ];
  const differs = newest && Math.abs(population.at[now] / newest.v - 1) > 0.04;
  return [
    h('div', { class: 'lines' },
      lineChart({
        title: 'Population', note: million ? 'In millions; the shaded part is a projection' : 'The shaded part is a projection', years, now,
        values: population.line.map((v) => (million ? v / 1e6 : v)),
        format: (v, axis) => `${number.format(million && !axis ? Number(v.toFixed(v < 10 ? 2 : 1)) : v)}${million && !axis ? ' million' : ''}`, unit: million ? 'million' : '',
      }),
      lineChart({
        title: 'Children per woman', note: 'Fertility rate (TFR); at 2.1 the population stays stable', years, now, values: fertility.line,
        format: (v, axis) => (axis ? String(v) : v.toFixed(1)), mark: { v: 2.1, text: '2.1' },
      })),
    h('div', { class: 'table' }, h('table', {},
      h('thead', {}, h('tr', {}, h('td', {}), at.map((y) => h('th', { scope: 'col' }, String(y))))),
      h('tbody', {}, rows.map(([name, cells]) => h('tr', {}, h('th', { scope: 'row' }, name), cells.map((c) => h('td', {}, c))))))),
    credit(sources.un, differs && `. This projection starts from another number of people than the newest count (${compact(newest.v)} in ${newest.y}).`),
  ];
}

function aiFigures({ ai, exposed }, sources) {
  if (!ai && !exposed) return null;
  return [
    h('dl', { class: 'facts' },
      ai && h('div', {}, h('dt', {}, 'Use generative AI'), h('dd', {}, `${ai.v}% of the people aged 15 to 64 (${quarter(ai.day)})${ai.before ? `; ${ai.before.v}% in ${quarter(ai.before.day)}` : ''}`)),
      exposed && h('div', {}, h('dt', {}, 'Jobs that AI can change'), h('dd', {}, `${exposed.v}% (${exposed.y})${exposed.high !== undefined ? `; most tasks can be automated in ${exposed.high}%` : ''}`))),
    h('p', { class: 'credit' }, 'Estimates: ', [ai && sources.microsoft, exposed && sources.ilo].filter(Boolean).map((s, i) => [i > 0 && '; ', h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.title)]), ', CC BY 4.0'),
  ];
}

function longTermView({ longTerm }, long, own, newest) {
  return h(
    'section', { 'aria-labelledby': 'long-term' },
    h('h2', { id: 'long-term', tabindex: '-1' }, 'The long term'),
    h('p', { class: 'lead' }, longTerm.summary),
    longTerm.parts.map((s) => [
      h('h3', {}, s.title),
      h('p', {}, s.text, refLinks(s.refs)),
      s.title === 'Population' && own?.population && peopleFigures(own, long, newest),
      s.title === 'AI and work' && own && aiFigures(own, long.sources),
    ]),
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
    h('h2', { id: 'parties', tabindex: '-1' }, 'Parties and what they want'),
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

/** The small map of a point: the states of that year, today's outline of the country on top. It opens the big map. */
function historyMap({ map, when }, outline, name, mapAt) {
  const year = yearName(map.year);
  const states = map.on.map(([state]) => state);
  return h(
    'figure', { class: 'then' },
    h('a', { href: mapAt?.(map.before ?? map.year, map.year), 'aria-label': `Open the map at the borders of ${year}` },
      svg(
        'svg', { viewBox: '0 0 480 360', role: 'img', 'aria-label': states.length ? `The land of ${name} in ${year}: ${states.join(', ')}` : `The borders round ${name} in ${year}` },
        map.land && svg('path', { class: 'land', d: map.land }),
        map.states.map(([state, colour, d]) => svg('path', { class: 'state', fill: colour, d }, svg('title', {}, state))),
        svg('path', { class: 'outline', d: outline }),
      )),
    h('figcaption', {},
      h('span', { class: 'borders' }, `Borders of ${year}`),
      map.on.length > 0 && h('ul', {}, map.on.map(([state, colour]) => h('li', {}, h('span', { class: 'swatch-box', style: `background: ${colour}`, 'aria-hidden': 'true' }), state)))),
  );
}

function historyView({ lead, outline, points }, name, refsOf, mapAt) {
  return h(
    'section', { 'aria-labelledby': 'history' },
    h('h2', { id: 'history', tabindex: '-1' }, 'How it got here'),
    h('p', { class: 'lead' }, lead),
    h('ol', { class: 'turns' }, points.map((p) => h(
      'li', { class: p.map ? null : 'wide' },
      h('div', {},
        h('p', { class: 'when' }, p.when.replace(/^(early|mid|late)\b/, (w) => w[0].toUpperCase() + w.slice(1))),
        h('h3', {}, p.title),
        h('p', {}, p.text, refLinks(refsOf(p.refs))),
        p.years && mapAt && h('p', { class: 'see' }, h('a', { href: mapAt(...p.years), 'aria-label': `Show on the map: ${p.when}` }, 'Show on the map'))),
      p.map && historyMap(p, outline, name, mapAt),
    ))),
    points.some((p) => p.map) && h(
      'p', { class: 'credit' }, `The light line is ${name} today. Old borders are approximate and can be wrong. Border data: `,
      h('a', { href: 'https://github.com/Seshat-Global-History-Databank/cliopatria', target: '_blank', rel: 'noopener' }, 'Cliopatria'), ', CC BY 4.0, ',
      h('a', { href: 'https://github.com/aourednik/historical-basemaps', target: '_blank', rel: 'noopener' }, 'Historical Basemaps'), ', GPL-3.0, and Natural Earth',
    ),
  );
}

const PARTS = { situation: 'The situation now', history: 'How it got here', armed: 'Armed groups', outlook: 'What comes next', 'long-term': 'The long term', parties: 'Parties', sources: 'Sources' };

/** One country. `history` = history/<id>.json or null; `mapAt(from, to)` = the link to the big map in these years; `long` = long-term.json; `figures` = the numbers of this country, `figureSources` = where they come from. */
export function countryView({ page, history, figures = {}, figureSources, long, local, colour, mapLink, mapAt }, today = isoDay()) {
  const { sources, refsOf } = withHistory(page, history);
  const own = long?.countries[page.id];
  const notice = ageNotice(page, today);
  const calendar = page.calendar.filter((c) => lastDay(c.date) >= today);
  return h(
    'article', { class: 'country', style: colour ? `--country: ${colour}` : null },
    h('p', { class: 'back' }, h('a', { href: '#' }, 'All countries')),
    h('h1', { tabindex: '-1' }, page.name, local && local !== page.name && h('span', { class: 'local' }, ` ${local}`)),
    h('p', { class: 'written' }, `Written on ${formatDate(page.asOf)}. `, mapLink && h('a', { href: mapLink }, 'Show on the map')),
    notice && h('p', { class: 'notice', role: 'note' }, notice),
    h('p', { class: 'summary' }, page.summary),
    h('nav', { class: 'parts', 'aria-label': 'Parts of this page' }, Object.entries(PARTS).filter(([id]) => id !== 'history' || history).map(([id, name]) => h('a', { href: `#${id}`, 'data-part': id }, name))),
    facts(page, figures, today),
    h(
      'section', { 'aria-labelledby': 'situation' },
      h('h2', { id: 'situation', tabindex: '-1' }, 'The situation now'),
      page.situation.map((s) => [h('h3', {}, s.title), h('p', {}, s.text, refLinks(s.refs))]),
    ),
    history && historyView(history, page.name, refsOf, mapAt),
    armedView(page, own, long?.sources, long?.now),
    h(
      'section', { 'aria-labelledby': 'outlook' },
      h('h2', { id: 'outlook', tabindex: '-1' }, 'What comes next'),
      h('ul', { class: 'expected' }, page.expected.map((e) => h('li', { class: e.likelihood }, h('b', {}, LIKELIHOOD[e.likelihood]), h('span', {}, e.text, refLinks(e.refs))))),
      calendar.length > 0 && [
        h('h3', {}, 'On the calendar'),
        h('dl', { class: 'calendar' }, calendar.map((c) => [h('dt', {}, formatDate(c.date)), h('dd', {}, c.text, refLinks(c.refs))])),
      ],
      figures.growth && growthChart(figures.growth, figureSources),
    ),
    longTermView(page, long, own, figures.population),
    partiesView(page),
    h(
      'section', { class: 'sources', 'aria-labelledby': 'sources' },
      h('h2', { id: 'sources', tabindex: '-1' }, 'Sources'),
      h('ol', {}, sources.map((s, i) => h(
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
