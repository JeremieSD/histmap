// What changed between two versions of a country page, for the person who approves it (changes.mjs).
import { LIKELIHOOD, ROLES, STANCES, formatDate } from '../../src/countries/model.js';
import { prose } from './check.mjs';
import { sentenceDiff } from './text.mjs';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const vote = (n) => (n ? `${n.what}, ${n.by ? 'by ' : ''}${formatDate(n.date)}` : 'none');
const leaders = (p) => p.leaders.map((l) => `${l.role} ${l.name}${l.party ? ` (${l.party})` : ''}`).join(', ');

/** Lines about a list with names: new, gone, and the changed `fields` ({ label: (item) => text }). */
function named(what, before, after, fields) {
  const [old, now] = [before, after].map((list) => new Map(list.map((x) => [x.name, x])));
  const added = [...now.keys()].filter((n) => !old.has(n));
  const gone = [...old.keys()].filter((n) => !now.has(n));
  return [
    added.length && `${what} new: ${added.join(', ')}`, gone.length && `${what} gone: ${gone.join(', ')}`,
    ...Object.entries(fields).map(([label, of]) => {
      const list = after.filter((x) => old.has(x.name) && of(x) !== of(old.get(x.name))).map((x) => `${x.name} ${of(old.get(x.name))} -> ${of(x)}`);
      return list.length > 0 && `${label}: ${list.join('; ')}`;
    }),
  ].filter(Boolean);
}

/** The texts of a page by part: the items of a list are one text, so a new order is no change. */
function texts(page) {
  const out = new Map();
  for (const [where, text] of prose(page)) if (text) { const part = where.replace(/ \d+$/, ''); out.set(part, [...(out.get(part) ?? []), text]); }
  out.set('expected', page.expected.map((e) => `${LIKELIHOOD[e.likelihood]}: ${e.text}`));
  out.set('calendar', page.calendar.map((c) => `${formatDate(c.date)}: ${c.text}`));
  return out;
}

/** @returns {{ facts: string[], texts: { part: string, gone: string[], added: string[] }[] }} */
export function comparePages(before, after) {
  const facts = [];
  const fact = (label, of) => { if (!same(of(before), of(after))) facts.push(`${label}: ${of(before)} -> ${of(after)}`); };
  fact('Leaders', leaders);
  fact('Next vote', (p) => vote(p.next));
  fact('System', (p) => p.system);
  fact('Chamber', (p) => (p.chamber ? `${p.chamber.name}, ${p.chamber.seats} seats` : 'none'));
  facts.push(...named('Parties', before.parties, after.parties, { Seats: (p) => p.seats ?? '?', Role: (p) => ROLES[p.role].toLowerCase() }));
  facts.push(...named('Armed groups', before.armed.groups, after.armed.groups, { 'Armed group': (g) => STANCES[g.stance].toLowerCase() }));
  const [old, now] = [texts(before), texts(after)];
  const parts = [...new Set([...now.keys(), ...old.keys()])].map((part) => ({ part, ...sentenceDiff((old.get(part) ?? []).join('\n'), (now.get(part) ?? []).join('\n')) }));
  return { facts, texts: parts.filter((t) => t.gone.length || t.added.length) };
}
