// The Countries tab without the DOM: dates, the age of a page, the seats of a chamber, the list filter.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The roles of a party towards the national government, in the order of the page. */
export const ROLES = {
  government: 'In government',
  support: 'Supports the government',
  opposition: 'In opposition',
  outside: 'Outside parliament',
};

/** What an armed group does towards the state now, in the order of the page. */
export const STANCES = {
  fights: 'Fighting the state',
  truce: 'In a truce or in talks',
  allied: 'On the side of the state',
  other: 'Other armed groups',
};

/** The parts of the long term, in the order of the page. */
export const TOPICS = ['Population', 'AI and work', 'Economy', 'Climate and energy', 'Society', 'Power and security'];

export const LIKELIHOOD = { likely: 'Likely', possible: 'Possible', open: 'Open question' };

/** How a forecast ended. */
export const OUTCOMES = { right: 'Came true', wrong: 'Did not', unclear: 'Not clear' };

/** A page older than this says so. */
export const OLD_AFTER_DAYS = 180;
const DAY = 86_400_000;

export const isDate = (text) => /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/.test(text ?? '');

/** "2027-04-18" -> "18 April 2027", "2027-04" -> "April 2027", "2027" -> "2027". */
export function formatDate(text) {
  const [y, m, d] = text.split('-').map(Number);
  return [d, m && MONTHS[m - 1], y].filter(Boolean).join(' ');
}

/** The last day that a date can mean: "2027" -> "2027-12-31", "2027-02" -> "2027-02-28". */
export function lastDay(text) {
  const [y, m, d] = text.split('-').map(Number);
  if (d) return text;
  return new Date(Date.UTC(y, m || 12, 0)).toISOString().slice(0, 10);
}

/** Day of today as "YYYY-MM-DD". */
export const isoDay = (date = new Date()) => date.toISOString().slice(0, 10);

/** Is this day in the time of a part: until a day (with it), after a day (without it)? */
export const inTime = ({ until, after }, today) => (!until || today <= until) && (!after || today > after);

/** What a reader must know about the age of a page, each with the day after which it is true: the next vote is over, or the
 *  page is old. Only one of them is true on a day. @returns {{ after: string, until?: string, text: string }[]} */
export function notices({ next, asOf }) {
  const old = isoDay(new Date(Date.parse(asOf) + OLD_AFTER_DAYS * DAY));
  const voted = next && lastDay(next.date);
  const list = [];
  if (!voted || voted > old) list.push({ after: old, until: voted ?? undefined, text: 'This page is more than six months old. Leaders, seats and plans can be out of date.' });
  if (voted) {
    list.push({
      after: voted,
      text: `The ${lowerFirst(next.what)} ${/elections$/.test(next.what) ? 'were' : 'was'} due ${next.by ? 'by' : 'in'} ${formatDate(next.date)}`.replace(/ in (\d+ \w+ \d+)$/, ' on $1')
        + ', after this page was written. The government and the parties below can be out of date.',
    });
  }
  return list;
}

// "Presidential election" -> "presidential election"; a name in capitals ("EU referendum") stays.
const lowerFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** The seats by role, from the government side to the opposition side; `other` = seats of parties that the page does
 *  not list, independents and empty seats. Null when the page gives no seats. */
export function chamberSegments(page) {
  const total = page.chamber?.seats;
  if (!total) return null;
  const sum = (role) => page.parties.filter((p) => p.role === role).reduce((n, p) => n + (p.seats ?? 0), 0);
  const seats = { government: sum('government'), support: sum('support'), opposition: sum('opposition') + sum('outside') };
  const listed = seats.government + seats.support + seats.opposition;
  if (!listed || listed > total) return null;
  return {
    total,
    majority: Math.floor(total / 2) + 1,
    segments: [
      { role: 'government', seats: seats.government },
      { role: 'support', seats: seats.support },
      { role: 'other', seats: total - listed },
      { role: 'opposition', seats: seats.opposition },
    ].filter((s) => s.seats > 0),
  };
}

/** The points of a line in a box of w x h: x by the year, y from `low` (bottom) to `high` (top). */
export function linePoints(years, values, { w, h, low, high }) {
  const [from, to] = [years[0], years.at(-1)];
  return years.map((year, i) => [((year - from) / (to - from)) * w, h - ((values[i] - low) / (high - low)) * h]);
}

/** The end of an axis from 0: the next of 1, 1.5, 2, 3, 4, 5, 6, 8, 10 (times a power of ten) that holds the value. */
export function axisEnd(value) {
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((n) => n * unit >= value - 1e-9) * unit;
}

/** Plain lower-case letters: "São Tomé" -> "sao tome". */
export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Entries of index.json that fit the query: by name first, then by the names of leaders and parties. */
export function findCountries(entries, query) {
  const q = fold(query).trim();
  if (!q) return entries.map((entry) => ({ entry, via: null }));
  const byName = entries.filter((e) => fold(e.name).split(/[ -]/).some((w, i, all) => all.slice(i).join(' ').startsWith(q)));
  const rest = q.length < 3 ? [] : entries.filter((e) => !byName.includes(e))
    .map((entry) => ({ entry, via: entry.find.find((t) => fold(t).includes(q)) })).filter((r) => r.via);
  return [...byName.map((entry) => ({ entry, via: null })), ...rest];
}

/** The next national votes of all countries, the soonest first; a date that is only a legal limit is not a plan. */
export function nextVotes(entries, today = isoDay(), days = 365) {
  const until = isoDay(new Date(Date.parse(today) + days * DAY));
  return entries.filter((e) => e.next && !e.next.by && e.next.date.length > 4 && lastDay(e.next.date) >= today && e.next.date <= until)
    .sort((a, b) => lastDay(a.next.date).localeCompare(lastDay(b.next.date)) || a.name.localeCompare(b.name));
}

/** A year of the border data (0 = 1 BCE) for a reader. */
export const yearName = (y) => (y < 1 ? `${1 - y} BCE` : String(y));

/** The history has its own sources, so that a new version of the page does not change it. The page shows one list:
 *  { sources, refsOf(refs of the history) -> their numbers in that list }. */
export function withHistory(page, history) {
  const sources = [...page.sources];
  const numbers = (history?.sources ?? []).map((s) => {
    const at = sources.findIndex((x) => x.url === s.url);
    return at < 0 ? sources.push(s) : at + 1;
  });
  return { sources, refsOf: (refs) => refs.map((r) => numbers[r - 1]).sort((a, b) => a - b) };
}
