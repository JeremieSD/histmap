// The rules of a country page. checkPage: the form of a page (also a unit test over all pages).
// checkAgainstDossier: every name and number of a draft must be in the source text that the writer had.
import { LIKELIHOOD, ROLES, STANCES, TOPICS, isDate, lastDay } from '../../src/countries/model.js';

export const TITLES = ['Politics', 'Economy', 'Society', 'Security', 'Foreign relations'];
const words = (s) => s.trim().split(/\s+/).length;

/** All pieces of prose of a page as [where, text]. */
export function prose(p) {
  return [
    ['summary', p.summary], ['system', p.system],
    ...p.situation.map((s) => [`situation ${s.title}`, s.text]),
    ...p.calendar.map((c, i) => [`calendar ${i + 1}`, c.text]),
    ...p.expected.map((e, i) => [`expected ${i + 1}`, e.text]),
    ['armed', p.armed.text],
    ...p.armed.groups.flatMap((g) => [[`${g.name}, now`, g.now], [`${g.name}, area`, g.area ?? ''], [`${g.name}, strength`, g.strength ?? ''], ...g.aims.map((a, i) => [`${g.name}, aim ${i + 1}`, a])]),
    ['longTerm summary', p.longTerm.summary],
    ...p.longTerm.parts.map((s) => [`longTerm ${s.title}`, s.text]),
    ...(p.partiesNote ? [['partiesNote', p.partiesNote.text]] : []),
    ...p.parties.flatMap((q) => q.aims.map((a, i) => [`${q.name}, aim ${i + 1}`, a])),
  ];
}

/** @returns {string[]} the problems; none = a good page */
export function checkPage(p, sourceCount = p.sources?.length ?? 0) {
  const bad = [];
  const need = (ok, text) => { if (!ok) bad.push(text); };
  const text = (v, where, min, max) => {
    if (typeof v !== 'string' || !v.trim()) { bad.push(`${where}: no text`); return; }
    const n = words(v);
    if (n < min || n > max) bad.push(`${where}: ${n} words, the limit is ${min} to ${max}`);
    if (/\bsources?\b (say|give|list|do|show|call|name|describe|report|note|cite|differ|agree|for|about|link|present|state|project|place|put|mention)|\b(the|no|one|two|these|newe[rs]t?|older|chamber|parliament|other) sources?\b|listed (as |in |its |ideolog)|(chamber|party|election|Assembly|Sejm|parliament|own)('s)? (article|page|table)\b|\bthis page\b/i.test(v)) bad.push(`${where}: speaks about our sources; the reader does not know them ("${v.slice(0, 60)}...")`);
    if (/\[\d+\]|https?:|\*\*|SOURCE \d|dossier/i.test(v)) bad.push(`${where}: has a reference mark, a link, Markdown or the word "dossier"`);
  };
  const refs = (list, where) => {
    if (!Array.isArray(list) || !list.length) { bad.push(`${where}: no refs`); return; }
    for (const r of list) if (!Number.isInteger(r) || r < 1 || r > sourceCount) bad.push(`${where}: ref ${r} is not a source`);
  };

  for (const key of ['situation', 'calendar', 'expected', 'parties', 'leaders']) if (!Array.isArray(p[key])) return [`${key}: not a list`];
  if (!Array.isArray(p.armed?.groups)) return ['armed: { text, refs, groups } is necessary, also when there is no group'];
  if (!Array.isArray(p.longTerm?.parts)) return ['longTerm: { summary, parts } is necessary'];
  need(/^\d{4}-\d\d-\d\d$/.test(p.asOf ?? ''), 'asOf: not a date');
  text(p.summary, 'summary', 12, 50);
  text(p.system, 'system', 1, 14);

  need(p.leaders.length >= 1 && p.leaders.length <= 3, 'leaders: 1 to 3');
  for (const l of p.leaders) need(l.role && l.name, 'leaders: role and name are necessary');

  need(p.situation.length >= 2 && p.situation.length <= 4, 'situation: 2 to 4 parts');
  need(p.situation[0]?.title === 'Politics', 'situation: the first part is Politics');
  need(new Set(p.situation.map((s) => s.title)).size === p.situation.length, 'situation: a title is there two times');
  for (const s of p.situation) {
    need(TITLES.includes(s.title), `situation: title "${s.title}" is not in ${TITLES.join(', ')}`);
    text(s.text, `situation ${s.title}`, 25, 140);
    refs(s.refs, `situation ${s.title}`);
  }

  if (p.next) {
    need(isDate(p.next.date), `next: "${p.next.date}" is not a date`);
    need(typeof p.next.what === 'string' && p.next.what.length < 70, 'next: what is missing or too long');
    if (isDate(p.next.date) && p.asOf) need(lastDay(p.next.date) >= p.asOf, 'next: the date is before the page');
  } else need(p.next === null, 'next: use null when no vote is due');
  need(p.calendar.length <= 6, 'calendar: 6 at most');
  p.calendar.forEach((c, i) => {
    if (!isDate(c.date)) bad.push(`calendar ${i + 1}: "${c.date}" is not a date`);
    else if (lastDay(c.date) < p.asOf) bad.push(`calendar ${i + 1}: ${c.date} is before the page`);
    text(c.text, `calendar ${i + 1}`, 2, 40);
    refs(c.refs, `calendar ${i + 1}`);
  });
  const days = p.calendar.map((c) => c.date).filter(isDate).map(lastDay);
  need(days.every((d, i) => !i || days[i - 1] <= d), 'calendar: not in the order of time');
  need(p.expected.length >= 2 && p.expected.length <= 5, 'expected: 2 to 5 items');
  p.expected.forEach((e, i) => {
    need(Object.hasOwn(LIKELIHOOD, e.likelihood), `expected ${i + 1}: likelihood "${e.likelihood}"`);
    text(e.text, `expected ${i + 1}`, 10, 60);
    refs(e.refs, `expected ${i + 1}`);
  });

  text(p.armed.text, 'armed', 8, 120);
  refs(p.armed.refs, 'armed');
  need(p.armed.groups.length <= 14, 'armed: 14 groups at most');
  for (const g of p.armed.groups) {
    const where = `armed, ${g.name}`;
    need(g.name, 'armed: a group has no name');
    need(Object.hasOwn(STANCES, g.stance), `${where}: stance "${g.stance}"`);
    text(g.kind, `${where}, kind`, 1, 9);
    if (g.area !== null) text(g.area, `${where}, area`, 1, 22);
    if (g.strength !== null) text(g.strength, `${where}, strength`, 1, 16);
    text(g.now, `${where}, now`, 6, 50);
    need(Array.isArray(g.aims) && g.aims.length <= 3, `${where}: 3 aims at most (an empty list when none is known)`);
    (g.aims ?? []).forEach((a, i) => text(a, `${where}, aim ${i + 1}`, 2, 30));
    refs(g.refs, where);
  }
  need(new Set(p.armed.groups.map((g) => g.name)).size === p.armed.groups.length, 'armed: a group is there two times');

  const { summary, parts } = p.longTerm;
  text(summary, 'longTerm summary', 12, 50);
  need(parts.length >= 3 && parts.length <= 6, 'longTerm: 3 to 6 parts');
  for (const title of ['Population', 'AI and work', 'Climate and energy']) need(parts.some((s) => s.title === title), `longTerm: the part "${title}" is missing`);
  need(parts.every((s, i) => TOPICS.includes(s.title) && (!i || TOPICS.indexOf(parts[i - 1].title) < TOPICS.indexOf(s.title))), `longTerm: the titles are, in this order: ${TOPICS.join(', ')}`);
  for (const s of parts) {
    text(s.text, `longTerm ${s.title}`, 30, 140);
    refs(s.refs, `longTerm ${s.title}`);
  }

  if (p.chamber) need(p.chamber.name && Number.isInteger(p.chamber.seats) && p.chamber.seats > 0, 'chamber: name and seats are necessary');
  else need(p.chamber === null, 'chamber: use null when there is no parliament');
  if (p.partiesNote) {
    text(p.partiesNote.text, 'partiesNote', 8, 90);
    refs(p.partiesNote.refs, 'partiesNote');
  }
  need(p.parties.length || p.partiesNote, 'parties: none, and no partiesNote that says why');
  need(p.parties.length <= 14, 'parties: 14 at most');
  let seats = 0;
  for (const q of p.parties) {
    need(q.name, 'parties: a party has no name');
    need(Object.hasOwn(ROLES, q.role), `${q.name}: role "${q.role}"`);
    need(q.seats === null || (Number.isInteger(q.seats) && q.seats >= 0), `${q.name}: seats is a number or null`);
    if (q.position !== null) text(q.position, `${q.name}, position`, 1, 9);
    need(Array.isArray(q.aims) && q.aims.length <= 4, `${q.name}: 4 aims at most (an empty list when none is known)`);
    (q.aims ?? []).forEach((a, i) => text(a, `${q.name}, aim ${i + 1}`, 2, 30));
    refs(q.refs, q.name);
    seats += q.seats ?? 0;
  }
  if (p.chamber && seats > p.chamber.seats) bad.push(`parties: ${seats} seats, but the chamber has ${p.chamber.seats}`);
  if (!p.chamber && seats > 0) bad.push('parties: seats, but no chamber');
  const names = p.parties.map((q) => q.name);
  need(new Set(names).size === names.length, 'parties: a party is there two times');
  return bad;
}

/** One source of programmes/<id>.json: { title, publisher, url, date, text }. */
export function checkProgramme(s) {
  const bad = [];
  for (const key of ['title', 'publisher', 'url', 'text']) if (typeof s[key] !== 'string' || !s[key].trim()) bad.push(`${key} is missing`);
  if (!/^https?:\/\/[^\s]+$/.test(s.url ?? '')) bad.push('url is not a web address');
  if (s.date !== null && !isDate(s.date)) bad.push('date is YYYY, YYYY-MM, YYYY-MM-DD or null');
  if ((s.text ?? '').length > 1500) bad.push('text is longer than 1500 characters');
  return bad;
}

const simple = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘ʻʼ`]/g, "'").replace(/[‐‑–—−]/g, '-').toLowerCase();
const digits = (s) => s.replace(/(\d)[,\u00a0 ](?=\d{3}\b)/g, '$1');
const NUMBER = /\d+(?:\.\d+)?/g;

/** Names and numbers of a draft that the source text does not have. */
export function checkAgainstDossier(p, dossier) {
  const bad = [];
  const source = simple(dossier);
  const has = (name) => source.includes(simple(name));
  for (const l of p.leaders) {
    if (!has(l.name)) bad.push(`leader "${l.name}" is not in the sources`);
    if (l.party && !has(l.party)) bad.push(`party of the leader "${l.party}" is not in the sources`);
  }
  for (const q of p.parties) {
    if (!has(q.name)) bad.push(`party "${q.name}" is not in the sources`);
    if (q.short && !has(q.short)) bad.push(`short name "${q.short}" is not in the sources`);
  }
  for (const g of p.armed.groups) {
    if (!has(g.name)) bad.push(`armed group "${g.name}" is not in the sources`);
    if (g.short && !has(g.short)) bad.push(`short name "${g.short}" is not in the sources`);
  }
  const known = new Set(digits(dossier).match(NUMBER) ?? []);
  // A rounded value is good: 48,985 -> 49,000, 0.17 -> 0.2, 68,997,455 -> 69 million.
  const values = [...known].map(Number);
  const near = (n) => values.some((v) => {
    for (const unit of [1, 1e3, 1e6, 1e9]) if (v && Math.abs(n * unit - v) <= Math.abs(v) * 0.03) return true;
    return Math.abs(v - n) < 0.051;
  });
  const test = (where, t) => {
    for (const n of digits(t).match(NUMBER) ?? []) if (Number(n) > 12 && !known.has(n) && !near(Number(n))) bad.push(`${where}: the number ${n} is not in the sources`);
  };
  for (const [where, t] of prose(p)) test(where, t);
  for (const q of p.parties) if (q.seats > 12) test(`${q.name}, seats`, String(q.seats));
  if (p.chamber) test('chamber', String(p.chamber.seats));
  for (const c of [...p.calendar, ...(p.next ? [p.next] : [])]) test(`date ${c.date}`, c.date.slice(0, 4));
  return bad;
}
