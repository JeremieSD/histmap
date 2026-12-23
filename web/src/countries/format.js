// Small pieces that several views use.
import { formatDate, inTime } from './model.js';
import { h } from './html.js';

export const number = new Intl.NumberFormat('en');
/** 1234567 -> "1.2 million". */
export const compact = (v) => {
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)} billion`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)} million`;
  return number.format(v);
};
export const minus = (v) => String(v).replace('-', '−');

export const outLink = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
export const refLinks = (refs) => h('span', { class: 'refs' }, refs.map((r) => h('a', { href: `#source-${r}`, 'aria-label': `Source ${r}` }, r)));
export const credit = (source, ...more) => h('p', { class: 'credit' }, 'Data: ', outLink(source.url, source.title), source.licence && `, ${source.licence}`, ...more);

/** Where a source comes from: a party programme or a report has a publisher; Wikipedia has versions. */
function origin(s) {
  if (s.publisher) return [s.publisher, s.date && formatDate(s.date)].filter(Boolean).join(', ');
  return `${s.url.includes('wikipedia.org') ? 'Wikipedia, version of' : 'read on'} ${formatDate(s.date)}`;
}
export const sourceList = (sources) => h('ol', {}, sources.map((s, i) => h('li', { id: `source-${i + 1}` }, outLink(s.url, s.title), ` ${origin(s)}`)));

export function about() {
  return h(
    'p', { class: 'about' },
    'An AI model (Claude) writes these pages from the sources that each page lists, and a script checks the names and numbers against them. '
    + 'The aims of a party are what the party says it wants, not a judgement of it. Check the sources before you rely on a detail. '
    + 'The text is based on English Wikipedia and on programmes, statistics, official pages and news reports from the countries. It is available under ',
    outLink('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'), '.',
  );
}

/** The same for the pages of old states. */
export function aboutOld() {
  return h(
    'p', { class: 'about' },
    'An AI model (Claude) writes these pages from articles of the English Wikipedia, and a script checks the names and numbers against them. Historians do not agree on many dates and borders of old states. '
    + 'Check the sources before you rely on a detail. The text is available under ', outLink('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'), '.',
  );
}

/** The properties of an element that is right only until a day, or only after a day. The page is made on one day and read
 *  on another: clock.js looks again in the browser. */
export const timed = ({ until, after }, today) => ({ 'data-until': until, 'data-after': after, hidden: !inTime({ until, after }, today) });
