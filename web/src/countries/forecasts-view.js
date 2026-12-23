// The page "Forecasts": what we said, when we look again, and how good it was. HTML text (html.js).
import { about, number, outLink, timed } from './format.js';
import { h } from './html.js';
import { LIKELIHOOD, OUTCOMES, formatDate, isoDay, lastDay } from './model.js';

/** { likely: { right, wrong, unclear, waiting }, possible: {...} } */
export function scoreOf(items) {
  const none = () => ({ right: 0, wrong: 0, unclear: 0, waiting: 0 });
  const score = { likely: none(), possible: none() };
  for (const { likelihood, result } of items) score[likelihood][result?.outcome ?? 'waiting'] += 1;
  return score;
}
/** The part that was right, of those with a clear result; null when there are too few to say something. */
export const rateOf = ({ right, wrong }) => (right + wrong >= 10 ? Math.round((right / (right + wrong)) * 100) : null);

const OPEN_MONTHS = 3; // months that are open in the waiting list

export function forecastsView({ forecasts, entries, links }, today = isoDay()) {
  const { items } = forecasts;
  const nameOf = new Map(entries.map((e) => [e.id, e.name]));
  const byDate = (a, b) => lastDay(a.by).localeCompare(lastDay(b.by)) || nameOf.get(a.country).localeCompare(nameOf.get(b.country));
  const tested = items.filter((f) => f.result).sort((a, b) => b.result.on.localeCompare(a.result.on) || byDate(a, b));
  const waiting = items.filter((f) => !f.result).sort(byDate);
  const due = waiting.filter((f) => lastDay(f.by) < today);
  const ahead = waiting.filter((f) => lastDay(f.by) >= today);
  const months = [...new Set(ahead.map((f) => lastDay(f.by).slice(0, 7)))];
  const score = scoreOf(items);
  const country = (f) => h('a', { href: links.country(f.country, 'outlook') }, nameOf.get(f.country));
  const row = (f) => h('li', { class: f.likelihood }, h('span', { class: 'who' }, country(f), h('span', { class: 'word' }, LIKELIHOOD[f.likelihood])), h('span', {}, f.claim, h('span', { class: 'test' }, ' ', f.test)));
  const first = ahead[0];
  return h(
    'article', { class: 'forecasts' },
    h('h1', {}, 'Forecasts'),
    h('p', { class: 'summary' }, 'The country pages say what is likely or possible next. Here is each of these statements as a sentence that will be right or wrong on a certain day, and what became of it.'),
    h('section', { 'aria-labelledby': 'score' },
      h('h2', { id: 'score' }, 'How good are they?'),
      tested.length === 0 && h('p', {}, `Nobody can say yet. We wrote the first ${number.format(items.length)} on ${formatDate(items.map((f) => f.said).sort()[0])}`, first && `, and the first date comes on ${formatDate(lastDay(first.by))}`, '. A forecast stays in this list with its first words, also when it was wrong.'),
      tested.length > 0 && h('p', {}, 'Good forecasts are not always right: most of the likely ones must come true, and some of the possible ones. A forecast stays in this list with its first words, also when it was wrong.'),
      h('div', { class: 'table' }, h('table', {},
        h('thead', {}, h('tr', {}, h('td', {}), ['Right', 'Wrong', 'Not clear', 'Still to come'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, Object.entries(score).map(([word, s]) => h('tr', {}, h('th', { scope: 'row' }, `We said “${word}”`), ['right', 'wrong', 'unclear', 'waiting'].map((k) => h('td', {}, number.format(s[k]), k === 'right' && rateOf(s) !== null && h('small', {}, ` ${rateOf(s)}%`))))))))),
    tested.length > 0 && h('section', { 'aria-labelledby': 'results' },
      h('h2', { id: 'results' }, 'Results'),
      h('ul', { class: 'claims' }, tested.map((f) => h('li', { class: f.result.outcome },
        h('span', { class: 'who' }, h('b', { class: 'outcome' }, OUTCOMES[f.result.outcome]), country(f), h('span', { class: 'word' }, LIKELIHOOD[f.likelihood])),
        h('span', {}, f.claim, h('span', { class: 'test' }, ' ', f.result.text, ' ', outLink(f.result.source.url, f.result.source.publisher ?? f.result.source.title), ` ${formatDate(f.result.on)}`)))))),
    h('section', { 'aria-labelledby': 'waiting' },
      h('h2', { id: 'waiting' }, 'Still to come'),
      due.length > 0 && [h('h3', {}, 'The date is over, the result comes soon'), h('ul', { class: 'claims' }, due.map(row))],
      months.map((m, i) => {
        const list = ahead.filter((f) => lastDay(f.by).startsWith(m));
        return h('details', { open: i < OPEN_MONTHS && list.length < 40 },
          h('summary', {}, `By the end of ${formatDate(m)}`, h('span', { class: 'count' }, ` ${number.format(list.length)}`), h('span', { class: 'over', ...timed({ after: lastDay(m) }, today) }, ' The date is over; the results come soon.')),
          h('ul', { class: 'claims' }, list.map(row)));
      })),
    about(),
  );
}
