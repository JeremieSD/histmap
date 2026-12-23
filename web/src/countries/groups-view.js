// The list of all armed groups, and the page of a group that is active in more than one country. HTML text (html.js).
import { about, number, refLinks, sourceList, timed } from './format.js';
import { h } from './html.js';
import { groupAnchor } from './links.js';
import { OLD_AFTER_DAYS, STANCES, formatDate, isoDay } from './model.js';
import { boxOf, cropWorld, viewRound, worldMap } from './world-map.js';

const listed = (parts) => parts.map((p, i) => [i > 0 && (i === parts.length - 1 ? ' and ' : ', '), p]);
const short = (g) => g.short && g.short !== g.name && h('span', { class: 'short' }, ` ${g.short}`);

/** All groups: first those with their own page, then the others by country. `pages` = all country pages, `entries` = index.json. */
export function groupsView({ groups, pages, entries, links }) {
  const nameOf = new Map(entries.map((e) => [e.id, e.name]));
  const shared = new Set(groups.flatMap((g) => g.on.map(([country, name]) => `${country}|${name}`)));
  const own = pages.map((p) => ({ id: p.id, name: p.name, region: entries.find((e) => e.id === p.id).region, groups: p.armed.groups.filter((g) => !shared.has(`${p.id}|${g.name}`)) })).filter((c) => c.groups.length);
  const regions = [...new Set(own.map((c) => c.region))].sort((a, b) => a.localeCompare(b));
  const count = groups.length + own.reduce((n, c) => n + c.groups.length, 0);
  return h(
    'article', { class: 'groups' },
    h('h1', {}, 'Armed groups'),
    h('p', { class: 'summary' }, `Rebels, jihadists, militias and large gangs: ${number.format(count)} groups in ${new Set(pages.filter((p) => p.armed.groups.length).map((p) => p.id)).size} countries, what they want and what they do now.`),
    h('p', {}, h('a', { href: links.compare({ by: 'deaths' }) }, 'See the deaths in armed conflict on the world map')),
    h('section', { 'aria-labelledby': 'across' },
      h('h2', { id: 'across' }, 'In more than one country'),
      h('ul', { class: 'cross' }, [...groups].sort((a, b) => a.name.localeCompare(b.name)).map((g) => h('li', {},
        h('a', { href: links.group(g.id) }, g.name), short(g), h('span', { class: 'kind' }, g.kind),
        h('span', { class: 'where' }, listed(g.on.map(([id]) => nameOf.get(id)))))))),
    h('section', { 'aria-labelledby': 'one' },
      h('h2', { id: 'one' }, 'In one country'),
      regions.map((region) => [
        h('h3', {}, region),
        h('dl', { class: 'by-country' }, own.filter((c) => c.region === region).map((c) => [
          h('dt', {}, h('a', { href: links.country(c.id, 'armed') }, c.name)),
          c.groups.map((g) => h('dd', {}, h('a', { href: links.country(c.id, groupAnchor(g.name)) }, g.name), h('span', { class: 'kind' }, g.kind, g.stance !== 'other' && `; ${STANCES[g.stance][0].toLowerCase()}${STANCES[g.stance].slice(1)}`))),
        ])),
      ])),
    about(),
  );
}

/** Where the group is: its countries bright, their neighbours dark, with the names that have room. */
function whereMap(world, group, nameOf) {
  const ids = group.on.map(([id]) => id);
  const view = viewRound(world, ids);
  const crop = cropWorld(world, view);
  const size = view[2] / 32;
  const placed = [];
  const names = ids.map((id) => {
    const [l, t, r, b] = boxOf(world, id, view);
    const wide = nameOf.get(id).length * size * 0.5;
    const at = { x: Math.min(Math.max((l + r) / 2, view[0] + wide / 2 + size / 3), view[0] + view[2] - wide / 2 - size / 3), y: (t + b) / 2 };
    const hits = placed.some((p) => Math.abs(p.x - at.x) < (p.wide + wide) / 2 && Math.abs(p.y - at.y) < size);
    if (hits) return null;
    placed.push({ ...at, wide });
    return h('text', { x: at.x.toFixed(0), y: (at.y + size / 3).toFixed(0), 'font-size': size.toFixed(1), 'text-anchor': 'middle' }, nameOf.get(id));
  });
  const map = worldMap({ world: crop, view, classOf: (id) => (ids.includes(id) ? 'on' : 'land'), label: `Map: ${group.name} is active in ${ids.map((id) => nameOf.get(id)).join(', ')}`, more: h('g', { class: 'names', 'aria-hidden': 'true' }, names) });
  return h('figure', { class: 'where-map' }, map);
}

/** One group. `pages` = the pages of its countries, in the order of `group.on`; `groups` = groups/index.json. */
export function groupView({ group, groups, pages, world, links }, today = isoDay()) {
  const nameOf = new Map(pages.map((p) => [p.id, p.name]));
  const linked = group.links.map((l) => ({ ...l, to: groups.find((g) => g.id === l.group) })).filter((l) => l.to);
  const old = isoDay(new Date(Date.parse(group.asOf) + OLD_AFTER_DAYS * 86_400_000));
  return h(
    'article', { class: 'one-group' },
    h('p', { class: 'back' }, h('a', { href: links.groups }, 'All armed groups')),
    h('h1', {}, group.name, group.short && group.short !== group.name && h('span', { class: 'local' }, ` ${group.short}`)),
    h('p', { class: 'written' }, `${group.kind}. Written on ${formatDate(group.asOf)}.`),
    h('p', { class: 'notice', role: 'note', ...timed({ after: old }, today) }, 'This page is more than six months old. The leaders, the strength and the land of the group can be different now.'),
    h('p', { class: 'summary' }, group.summary),
    whereMap(world, group, nameOf),
    h('dl', { class: 'facts' }, group.facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    group.parts.map((p, i) => h('section', { 'aria-labelledby': `part-${i + 1}` }, h('h2', { id: `part-${i + 1}` }, p.title), h('p', {}, p.text, refLinks(p.refs)))),
    h('section', { 'aria-labelledby': 'countries' },
      h('h2', { id: 'countries' }, 'In each country'),
      group.on.map(([id, name], i) => {
        const own = pages[i].armed.groups.find((g) => g.name === name);
        if (!own) throw new Error(`${name} is not on the page of ${id}: correct scripts/briefings/groups/list.mjs`);
        return h('div', { class: 'party' },
          h('h3', {}, h('a', { href: links.country(id, groupAnchor(name)) }, nameOf.get(id)), own.stance !== 'other' && h('span', { class: 'short' }, ` ${STANCES[own.stance]}`)),
          h('dl', { class: 'group' },
            own.area && [h('dt', {}, 'Where'), h('dd', {}, own.area)],
            own.strength && [h('dt', {}, 'Strength'), h('dd', {}, own.strength)],
            h('dt', {}, 'Now'), h('dd', {}, own.now)));
      })),
    linked.length > 0 && h('section', { 'aria-labelledby': 'linked' },
      h('h2', { id: 'linked' }, 'Other groups'),
      h('ul', { class: 'linked' }, linked.map((l) => h('li', {}, h('a', { href: links.group(l.to.id) }, l.to.name), h('span', { class: 'kind' }, l.how))))),
    h('section', { class: 'sources', 'aria-labelledby': 'sources' }, h('h2', { id: 'sources' }, 'Sources'), sourceList(group.sources), about()),
  );
}
