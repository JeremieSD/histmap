// The page of a country, the start page and the list, as HTML text (html.js). Page texts are data: `h` writes them as text.
import { lineChart } from './charts.js';
import { about, compact, credit, minus, number, outLink, refLinks, sourceList, timed } from './format.js';
import { h } from './html.js';
import { groupAnchor } from './links.js';
import { chance } from './forecasts-view.js';
import { LIKELIHOOD, OUTCOMES, ROLES, STANCES, chamberSegments, formatDate, isoDay, lastDay, nextVotes, notices, withHistory, yearName } from './model.js';

/** The countries by region (or, with a search, the hits in one list). */
export function listView(hits, currentId, grouped, links) {
  const link = ({ entry, via }) => h(
    'li', {},
    h('a', { href: entry.href ?? links.country(entry.id), 'aria-current': entry.id === currentId ? 'page' : null }, entry.name),
    via && h('span', { class: 'via' }, via),
  );
  if (!grouped) return h('ul', {}, hits.map(link));
  const regions = [...new Set(hits.map((x) => x.entry.region))].sort((a, b) => a.localeCompare(b));
  return h('div', {}, regions.map((region) => h('section', {}, h('h2', {}, region), h('ul', {}, hits.filter((x) => x.entry.region === region).map(link)))));
}

/** The start page: what the tab is, and the next votes. A vote that is over goes away by itself (clock.js). */
export function homeView({ entries, links }, today = isoDay()) {
  const votes = nextVotes(entries, today);
  const months = [...new Set(votes.map((v) => v.next.date.slice(0, 7)))];
  return h(
    'article', { class: 'home' },
    h('h1', {}, 'Countries today'),
    h('p', { class: 'summary' }, `Where ${entries.length} countries stand now, how they got here, which armed groups are active, what is likely to come next and in the long term, and what each political party wants.`),
    h('ul', { class: 'ways' },
      h('li', {}, h('a', { href: links.compare() }, 'Compare countries'), ' on a world map and side by side, from births to unemployment.'),
      h('li', {}, h('a', { href: links.groups }, 'Armed groups'), ' by country, with a page for each group that is active in more than one.'),
      h('li', {}, h('a', { href: links.forecasts }, 'Forecasts'), ': each one has a percentage, and a date on which we check it.'),
      h('li', {}, h('a', { href: links.states }, 'Old states'), ', from Sumer to Yugoslavia, and who is on their land now.')),
    votes.length > 0 && h(
      'section', { 'aria-labelledby': 'votes' },
      h('h2', { id: 'votes' }, 'Next national votes'),
      h('dl', { class: 'calendar' }, months.map((m) => {
        const list = votes.filter((v) => v.next.date.startsWith(m));
        return [
          h('dt', timed({ until: list.map((v) => lastDay(v.next.date)).sort().at(-1) }, today), formatDate(m)),
          list.map((v) => h(
            'dd', timed({ until: lastDay(v.next.date) }, today), h('a', { href: links.country(v.id) }, v.name), ` ${v.next.what}`,
            v.next.date.length === 10 && h('span', { class: 'day' }, formatDate(v.next.date).replace(/ \d+$/, '')),
          )),
        ];
      })),
    ),
    about(),
  );
}

function facts(page, figures, today) {
  const voted = page.next && lastDay(page.next.date);
  const rows = [
    ['System', page.system],
    ...page.leaders.map((l) => [l.role, l.party ? `${l.name} (${l.party})` : l.name]),
    [voted ? [h('span', timed({ until: voted }, today), 'Next vote'), h('span', timed({ after: voted }, today), 'Last known vote')] : 'Next vote', page.next ? `${page.next.what}, ${page.next.by ? 'by ' : ''}${formatDate(page.next.date)}` : 'No date is set'],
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
      h('span', { class: 'year' }, p.y),
      h('span', { class: 'plot' },
        h('span', { class: `column${p.v < 0 ? ' below' : ''}`, style: `height: ${pct(Math.abs(p.v))}` }),
        // Each column has its value: there are ten at most, so no tip is necessary.
        h('span', { class: 'value', style: `bottom: calc(${pct(-low)} + ${pct(Math.max(0, p.v))})` }, minus(p.v), h('span', { class: 'unseen' }, `%${p.f ? ', forecast' : ''}`))),
    ))),
    credit(sources[from]),
  );
}

function armedView({ id, armed }, long, { sources, now } = {}, groups, links) {
  const deaths = long?.deaths;
  const pageOf = (g) => groups.find((x) => x.on.some(([country, name]) => country === id && name === g.name));
  const inOrder = Object.keys(STANCES).map((stance) => [stance, armed.groups.filter((g) => g.stance === stance)]).filter(([, list]) => list.length);
  return h(
    'section', { 'aria-labelledby': 'armed' },
    h('h2', { id: 'armed' }, 'Armed groups'),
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
        'div', { class: 'party', id: groupAnchor(g.name) },
        h('h4', {}, g.name, g.short && g.short !== g.name && h('span', { class: 'short' }, ` ${g.short}`)),
        h('p', { class: 'meta' }, g.kind),
        h('dl', { class: 'group' },
          g.area && [h('dt', {}, 'Where'), h('dd', {}, g.area)],
          g.strength && [h('dt', {}, 'Strength'), h('dd', {}, g.strength)],
          g.aims.length > 0 && [h('dt', {}, 'Wants'), g.aims.map((a) => h('dd', {}, a))],
          h('dt', {}, 'Now'), h('dd', {}, g.now, refLinks(g.refs))),
        pageOf(g) && h('p', { class: 'see' }, h('a', { href: links.group(pageOf(g).id) }, `${g.short ?? g.name} in all countries`)),
      )),
    )),
  );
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
        series: [{ values: population.line.map((v) => (million ? v / 1e6 : v)) }],
        format: (v, axis) => `${number.format(million && !axis ? Number(v.toFixed(v < 10 ? 2 : 1)) : v)}${million && !axis ? ' million' : ''}`, unit: million ? 'million' : '',
      }),
      lineChart({
        title: 'Children per woman', note: 'Fertility rate (TFR); at 2.1 the population stays stable', years, now, series: [{ values: fertility.line }],
        format: (v, axis) => (axis ? String(v) : v.toFixed(1)), mark: { v: 2.1, text: '2.1' },
      })),
    h('div', { class: 'table' }, h('table', {},
      h('thead', {}, h('tr', {}, h('td', {}), at.map((y) => h('th', { scope: 'col' }, y)))),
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
    h('p', { class: 'credit' }, 'Estimates: ', [ai && sources.microsoft, exposed && sources.ilo].filter(Boolean).map((s, i) => [i > 0 && '; ', outLink(s.url, s.title)]), ', CC BY 4.0'),
  ];
}

function longTermView({ longTerm }, long, own, newest) {
  return h(
    'section', { 'aria-labelledby': 'long-term' },
    h('h2', { id: 'long-term' }, 'The long term'),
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

/** The small map of a point: the states of that year, today's outline of the country on top. It opens the big map. */
function historyMap({ map, when }, outline, name, mapAt) {
  const year = yearName(map.year);
  const states = map.on.map(([state]) => state);
  return h(
    'figure', { class: 'then' },
    h('a', { href: mapAt?.(map.before ?? map.year, map.year), 'aria-label': `Open the map at the borders of ${year}` },
      h(
        'svg', { viewBox: '0 0 480 360', role: 'img', 'aria-label': states.length ? `The land of ${name} in ${year}: ${states.join(', ')}` : `The borders round ${name} in ${year}` },
        map.land && h('path', { class: 'land', d: map.land }),
        map.states.map(([state, colour, d]) => h('path', { class: 'state', fill: colour, d }, h('title', {}, state))),
        h('path', { class: 'outline', d: outline }),
      )),
    h('figcaption', {},
      h('span', { class: 'borders' }, `Borders of ${year}`),
      map.on.length > 0 && h('ul', {}, map.on.map(([state, colour]) => h('li', {}, h('span', { class: 'swatch-box', style: `background: ${colour}`, 'aria-hidden': 'true' }), state)))),
  );
}

function historyView({ lead, outline, points }, name, refsOf, mapAt) {
  return h(
    'section', { 'aria-labelledby': 'history' },
    h('h2', { id: 'history' }, 'How it got here'),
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
      outLink('https://github.com/Seshat-Global-History-Databank/cliopatria', 'Cliopatria'), ', CC BY 4.0, ',
      outLink('https://github.com/aourednik/historical-basemaps', 'Historical Basemaps'), ', GPL-3.0, and Natural Earth',
    ),
  );
}

const PARTS = { situation: 'The situation now', history: 'How it got here', armed: 'Armed groups', outlook: 'What comes next', 'long-term': 'The long term', parties: 'Parties', sources: 'Sources' };

/** The claims of a country that we test later, or have tested. */
function checksView(claims, links, today) {
  if (!claims.length) return null;
  const tested = claims.filter((c) => c.result);
  const waiting = claims.filter((c) => !c.result).sort((a, b) => lastDay(a.by).localeCompare(lastDay(b.by)));
  return [
    tested.length > 0 && [
      h('h3', {}, 'Our earlier forecasts'),
      h('ul', { class: 'expected' }, tested.map((c) => h('li', { class: c.result.outcome }, h('b', {}, OUTCOMES[c.result.outcome]), h('span', {}, c.claim, ` We said ${c.p}%. `, h('em', {}, c.result.text, ' '), outLink(c.result.source.url, 'Source'))))),
    ],
    waiting.length > 0 && h(
      'details', { class: 'checks' },
      h('summary', {}, `Our forecasts with a percentage: ${waiting.length}`),
      h('dl', { class: 'calendar claims-here' }, waiting.map((c) => [h('dt', {}, formatDate(c.by), chance(c.p)), h('dd', {}, c.claim, c.why && h('span', { class: 'why' }, ' ', c.why), h('span', { class: 'test' }, ' We check: ', c.test))])),
      h('p', { class: 'see' }, h('a', { href: links.forecasts }, 'The forecasts of all countries, and how good they are')),
    ),
  ];
}

/** One country.
 *  @param {{ page: object, history?: object | null, figures?: object, figureSources?: object, long?: object, local?: string, colour?: string,
 *    at?: [number, number, number], groups?: object[], claims?: object[], links: object }} data
 *  `history` = history/<id>.json; `figures` = the numbers of this country, `figureSources` = where they come from; `long` = long-term.json;
 *  `at` = [lat, lon, zoom] on the big map; `groups` = groups/index.json; `claims` = those of this country in forecasts.json. */
export function countryView({ page, history, figures = {}, figureSources, long, local, colour, at, groups = [], claims = [], links }, today = isoDay()) {
  const { sources, refsOf } = withHistory(page, history);
  const own = long?.countries[page.id];
  const calendar = page.calendar.filter((c) => lastDay(c.date) >= today);
  const place = at && `#globe=earth&lat=${at[0]}&lon=${at[1]}&z=${at[2]}`;
  // u=0: only the items that have a date in these years.
  const mapAt = at && ((from, to) => links.map(`${place}&y=${from},${to}&u=0`));
  return h(
    'article', { class: 'country', style: colour ? `--country: ${colour}` : null },
    h('p', { class: 'back' }, h('a', { href: links.home }, 'All countries')),
    h('h1', {}, page.name, local && local !== page.name && h('span', { class: 'local' }, ` ${local}`)),
    h('p', { class: 'written' }, `Written on ${formatDate(page.asOf)}. `, at && h('a', { href: links.map(place) }, 'Show on the map'), at && ' ', h('a', { href: links.compare({ with: [page.id] }) }, 'Compare with other countries')),
    notices(page).map(({ text, ...when }) => h('p', { class: 'notice', role: 'note', ...timed(when, today) }, text)),
    h('p', { class: 'summary' }, page.summary),
    h('nav', { class: 'parts', 'aria-label': 'Parts of this page' }, Object.entries(PARTS).filter(([id]) => id !== 'history' || history).map(([id, name]) => h('a', { href: `#${id}` }, name))),
    facts(page, figures, today),
    h(
      'section', { 'aria-labelledby': 'situation' },
      h('h2', { id: 'situation' }, 'The situation now'),
      page.situation.map((s) => [h('h3', {}, s.title), h('p', {}, s.text, refLinks(s.refs))]),
    ),
    history && historyView(history, page.name, refsOf, mapAt),
    armedView(page, own, long, groups, links),
    h(
      'section', { 'aria-labelledby': 'outlook' },
      h('h2', { id: 'outlook' }, 'What comes next'),
      h('ul', { class: 'expected' }, page.expected.map((e) => h('li', { class: e.likelihood }, h('b', {}, LIKELIHOOD[e.likelihood]), h('span', {}, e.text, refLinks(e.refs))))),
      checksView(claims, links, today),
      calendar.length > 0 && [
        h('h3', timed({ until: calendar.map((c) => lastDay(c.date)).sort().at(-1) }, today), 'On the calendar'),
        h('dl', { class: 'calendar' }, calendar.map((c) => [h('dt', timed({ until: lastDay(c.date) }, today), formatDate(c.date)), h('dd', timed({ until: lastDay(c.date) }, today), c.text, refLinks(c.refs))])),
      ],
      figures.growth && growthChart(figures.growth, figureSources),
    ),
    longTermView(page, long, own, figures.population),
    partiesView(page),
    h('section', { class: 'sources', 'aria-labelledby': 'sources' }, h('h2', { id: 'sources' }, 'Sources'), sourceList(sources), about()),
  );
}
