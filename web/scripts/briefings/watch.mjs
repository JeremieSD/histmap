// Which pages are out of date? The pure part of due.mjs. A page is due when its vote is over, when the leaders or
// the dates of the next votes on Wikipedia are not those of the last look, or when it is the oldest one.
import { formatDate, lastDay } from '../../src/countries/model.js';
import { COUNTRY_LIST } from './countries.mjs';
import { mentions, short } from './names.mjs';
import { infobox, plain, stripNotes } from './wikitext.mjs';

/** Pages in one run: 197 pages in 26 weeks, and some of them two times. A page says that it is old after 180 days. */
export const MAX_RUN = 10;
/** A page gets its turn when it is older than this. */
export const TURN_AFTER_DAYS = 30;
/** The first results of a vote are in the articles after about two days. */
const RESULT_DAYS = 2;
const DAY = 86_400_000;
const daysFrom = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

// ---- What Wikipedia shows now

/** The rows of "List of next general elections": name -> raw wikitext. */
export function electionRows(text) {
  const rows = new Map();
  for (const part of stripNotes(text).split(/^\|-.*$/m)) {
    const [raw] = part.split(/^\|\}/m); // the last row of a table: without the text below it
    const m = /\{\{\s*(?:flag|flagcountry|flagu)\s*\|\s*([^|}]+)/i.exec(raw);
    if (m && !rows.has(m[1].trim())) rows.set(m[1].trim(), raw);
  }
  return rows;
}
export const rowOf = (c, rows) => rows.get(c.title) ?? rows.get(c.name) ?? rows.get(short(c)) ?? rows.get(c.inName);

/** The dates and the parties in power of a row, without the judgement of the elections (the last cell but one). */
export function voteLine(raw) {
  if (!raw) return null;
  const cells = raw.split(/\n\s*\|/).slice(1).map((c) => plain(c.replace(/^[^|[\]{}]*=[^|[\]{}]*\|/, '')).replace(/\n/g, '; ').trim());
  return [...cells.slice(1, -2), cells.at(-1)].map((c) => (/^(colspan=\d+)?\s*$/.test(c) ? '-' : c)).join(' | ');
}

/** The leaders in the infobox of the country: ["President: X", ...]. */
export function leadersOf(text) {
  const box = infobox(text);
  return Object.keys(box).filter((k) => /^leader_name\d+$/.test(k))
    .map((k) => `${plain(box[k.replace('name', 'title')] ?? '').replace(/\n/g, '; ')}: ${plain(box[k]).replace(/\n/g, '; ')}`);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The news page of a day: "2026-12-21" -> "Portal:Current events/2026 December 21". */
export const portalOf = (day) => { const [y, m, d] = day.split('-').map(Number); return `Portal:Current events/${y} ${MONTHS[m - 1]} ${d}`; };
/** The days from `from` to `to`, both included. */
export const daysOf = (from, to) => Array.from({ length: Math.max(0, daysFrom(from, to) + 1) }, (_, i) => new Date(Date.parse(from) + i * DAY).toISOString().slice(0, 10));

const NEWS = /^(Armed conflicts|International relations|Politics)/;
const LAW = /^Law/;
const POLITICAL = /president|minister|\bparty\b|parliament|politic|\bcoup\b|election|constitution|opposition/i;
/** A day of "Portal:Current events" as [{ day, about, text, ids }]: wars, diplomacy, politics, and what of the law is politics. */
export function newsOf(wikitext, day) {
  const out = [];
  let about = '';
  const above = [];
  for (const line of stripNotes(wikitext ?? '').split('\n')) {
    const head = /^'''\s*([^']+?)\s*('''|$)/.exec(line) ?? /^;\s*(.+)/.exec(line);
    if (head) { [, about] = head; above.length = 0; continue; }
    const item = /^(\*+)\s*(.*)$/.exec(line);
    if (!item) continue;
    const depth = item[1].length;
    above.length = depth - 1;
    above[depth - 1] = item[2];
    // A line with no link to a report is the heading of the lines below it.
    if (!/\[https?:/.test(item[2]) || !(NEWS.test(about) || (LAW.test(about) && POLITICAL.test(item[2])))) continue;
    const raw = above.filter(Boolean).join(' > ');
    // why: "[[Israel]]i" names the country too, "Israeli" in the plain text does not.
    const ids = COUNTRY_LIST.filter((c) => mentions(c, raw.replace(/\[https?:[^\]]*\]/g, ''))).map((c) => c.id);
    out.push({ day, about, text: plain(raw.replace(/\(?\[https?:[^\]]*\]\)?/g, '')).replace(/\s+/g, ' ').trim(), ids });
  }
  return out;
}

// ---- What to write again

/** The reasons why a page is wrong now. `seen` and `now` = { leaders, votes } at the last look and today. */
export function reasonsOf(page, seen, now, today) {
  const out = [];
  if (page.next && daysFrom(lastDay(page.next.date), today) >= RESULT_DAYS) out.push({ kind: 'vote', text: `the vote is over: ${page.next.what}, ${page.next.by ? 'by ' : ''}${formatDate(page.next.date)}` });
  if (!seen || !now) return out;
  const gone = seen.leaders.filter((l) => !now.leaders.includes(l));
  const added = now.leaders.filter((l) => !seen.leaders.includes(l));
  if (gone.length || added.length) out.push({ kind: 'leaders', text: `leaders: ${gone.join('; ') || '-'} -> ${added.join('; ') || '-'}` });
  if (seen.votes !== now.votes) out.push({ kind: 'dates', text: `election list: ${seen.votes} -> ${now.votes}` });
  return out;
}

const ORDER = ['vote', 'leaders', 'dates'];
/** @returns {{ now: object[], later: object[], turn: object[], soon: object[] }} the work of a run; `soon` = votes of the next ten days */
export function planRun(pages, seen, nowOf, today) {
  const rank = (x) => Math.min(...x.reasons.map((r) => ORDER.indexOf(r.kind)));
  const wrong = pages.map((page) => ({ page, reasons: reasonsOf(page, seen[page.id], nowOf[page.id], today) })).filter((x) => x.reasons.length)
    .sort((a, b) => rank(a) - rank(b) || a.page.asOf.localeCompare(b.page.asOf) || a.page.id.localeCompare(b.page.id));
  const ahead = (page) => (page.next && !page.next.by ? daysFrom(today, lastDay(page.next.date)) : Infinity);
  const wars = (page) => page.armed.groups.filter((g) => g.stance === 'fights').length;
  const turn = pages.filter((page) => !wrong.some((x) => x.page === page) && daysFrom(page.asOf, today) >= TURN_AFTER_DAYS
    // The vote makes a new page necessary soon.
    && ahead(page) > 30)
    .sort((a, b) => a.asOf.localeCompare(b.asOf) || wars(b) - wars(a) || a.id.localeCompare(b.id));
  return {
    now: wrong.slice(0, MAX_RUN), later: wrong.slice(MAX_RUN), turn: turn.slice(0, Math.max(0, MAX_RUN - wrong.length)),
    soon: pages.filter((p) => ahead(p) >= -RESULT_DAYS && ahead(p) <= 10 && !wrong.some((x) => x.page === p)),
  };
}

/** Events of the calendar, without the vote, that are over since the last look: the page does not show them any more. */
export const passedEvents = (page, since, today) => page.calendar.filter((c) => lastDay(c.date) >= since && lastDay(c.date) < today && c.date !== page.next?.date);
