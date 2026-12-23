// The page "Forecasts": what we said and how sure we were, when we look again, and how good it was. HTML text (html.js).
import { about, number, outLink, timed } from './format.js';
import { h } from './html.js';
import { OUTCOMES, formatDate, isoDay, lastDay } from './model.js';

/** Forecasts in groups by how sure we were. */
export const BANDS = [[1, 20], [21, 40], [41, 60], [61, 80], [81, 99]];
const FEW = 10; // fewer results say nothing

/** How good the forecasts are. Those that only say that a planned vote takes place do not count: they are too easy.
 *  @returns {{ bands: { low, high, right, wrong, unclear, waiting, said: number | null }[], tested: number, error: number | null,
 *    plans: { right, wrong, unclear, waiting } }} `said` = the mean percentage of the tested ones; `error` = the Brier score: the mean of
 *    (percentage − what happened)², 0 = perfect, 0.25 = always 50%. */
export function scoreOf(items) {
  const count = (list) => {
    const n = { right: 0, wrong: 0, unclear: 0, waiting: 0 };
    for (const { result } of list) n[result?.outcome ?? 'waiting'] += 1;
    return n;
  };
  const clear = (list) => list.filter((f) => ['right', 'wrong'].includes(f.result?.outcome));
  const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
  const real = items.filter((f) => !f.plan);
  const bands = BANDS.map(([low, high]) => {
    const list = real.filter((f) => f.p >= low && f.p <= high);
    return { low, high, ...count(list), said: mean(clear(list).map((f) => f.p)) };
  });
  const tested = clear(real);
  return { bands, tested: tested.length, error: tested.length >= FEW ? mean(tested.map((f) => (f.p / 100 - (f.result.outcome === 'right' ? 1 : 0)) ** 2)) : null, plans: count(items.filter((f) => f.plan)) };
}
/** The part that came true, in %; null when there are too few to say something. */
export const rateOf = ({ right, wrong }) => (right + wrong >= FEW ? Math.round((right / (right + wrong)) * 100) : null);

/** "86%" with a bar. */
export const chance = (p) => h('span', { class: 'chance', style: `--p: ${p}%` }, `${p}%`);

const OPEN_MONTHS = 3; // months that are open in the waiting list

function scoreView({ items, tested, score, first }) {
  const { bands, plans, error } = score;
  const planned = plans.right + plans.wrong + plans.unclear + plans.waiting;
  const results = tested.length > 0;
  return h('section', { 'aria-labelledby': 'score' },
    h('h2', { id: 'score' }, 'How good are they?'),
    h('p', {}, 'Each forecast has a percentage: how sure we are that it comes true. If our numbers are good, about 7 of 10 forecasts with 70% come true, and about 1 of 10 with 10%. So a forecast with a low number that does not come true is a good one.'),
    !results && h('p', {}, `Nobody can say yet how good we are. We wrote the first ${number.format(items.length)} on ${formatDate(items.map((f) => f.said).sort()[0])}`, first && `, and the first date comes on ${formatDate(lastDay(first.by))}`, '.'),
    error !== null && h('p', {}, 'Our score is ', h('b', {}, error.toFixed(2)), ` after ${number.format(score.tested)} results. 0 is perfect; somebody who always says 50% gets 0.25.`),
    h('div', { class: 'table' }, h('table', { class: 'bands' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'We said'), ['Came true', 'Did not', 'Not clear', 'Still to come'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, bands.map((b) => h('tr', {}, h('th', { scope: 'row' }, `${b.low}–${b.high}%`),
        h('td', {}, number.format(b.right), rateOf(b) !== null && h('small', {}, ` ${rateOf(b)}%, we said ${Math.round(b.said)}%`)),
        ['wrong', 'unclear', 'waiting'].map((k) => h('td', {}, number.format(b[k])))))))),
    h('p', { class: 'after' }, planned > 0 && `${number.format(planned)} more forecasts only say that a planned vote takes place on its day. They are easy, so they do not count here`,
      planned > 0 && plans.right + plans.wrong > 0 && `: ${number.format(plans.right)} came true and ${number.format(plans.wrong)} did not`, planned > 0 && '. ',
      'A forecast stays in this list with its first words and its first percentage, also when it was wrong.'));
}

export function forecastsView({ forecasts, entries, links }, today = isoDay()) {
  const { items } = forecasts;
  const nameOf = new Map(entries.map((e) => [e.id, e.name]));
  const byDate = (a, b) => lastDay(a.by).localeCompare(lastDay(b.by)) || nameOf.get(a.country).localeCompare(nameOf.get(b.country)) || b.p - a.p;
  const tested = items.filter((f) => f.result).sort((a, b) => b.result.on.localeCompare(a.result.on) || byDate(a, b));
  const waiting = items.filter((f) => !f.result).sort(byDate);
  const due = waiting.filter((f) => lastDay(f.by) < today);
  const ahead = waiting.filter((f) => lastDay(f.by) >= today);
  const months = [...new Set(ahead.map((f) => lastDay(f.by).slice(0, 7)))];
  const country = (f) => h('a', { href: links.country(f.country, 'outlook') }, nameOf.get(f.country));
  const row = (f) => h('li', {}, h('span', { class: 'who' }, country(f), chance(f.p)), h('span', {}, f.claim, f.why && h('span', { class: 'why' }, ' ', f.why), h('span', { class: 'test' }, ' We check: ', f.test)));
  // The open questions: the forecasts nearest to 50% that come first.
  const open = ahead.filter((f) => !f.plan && f.why && Math.abs(f.p - 50) <= 10 && lastDay(f.by) <= `${Number(today.slice(0, 4)) + 1}-12-31`).sort((a, b) => Math.abs(a.p - 50) - Math.abs(b.p - 50) || byDate(a, b)).slice(0, 8);
  return h(
    'article', { class: 'forecasts' },
    h('h1', {}, 'Forecasts'),
    h('p', { class: 'summary' }, `What happens next in ${new Set(items.map((f) => f.country)).size} countries: sentences that will be right or wrong on a certain day, how sure we are of each one, and what became of it.`),
    scoreView({ items, tested, score: scoreOf(items), first: ahead[0] }),
    tested.length > 0 && h('section', { 'aria-labelledby': 'results' },
      h('h2', { id: 'results' }, 'Results'),
      h('ul', { class: 'claims' }, tested.map((f) => h('li', { class: f.result.outcome },
        h('span', { class: 'who' }, h('b', { class: 'outcome' }, OUTCOMES[f.result.outcome]), country(f), chance(f.p)),
        h('span', {}, f.claim, h('span', { class: 'test' }, ' ', f.result.text, ' ', outLink(f.result.source.url, f.result.source.publisher ?? f.result.source.title), ` ${formatDate(f.result.on)}`)))))),
    open.length >= 4 && h('section', { 'aria-labelledby': 'open' },
      h('h2', { id: 'open' }, 'The hardest ones'),
      h('p', {}, 'Here we do not know: our number is near 50%.'),
      h('ul', { class: 'claims' }, open.map(row))),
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
