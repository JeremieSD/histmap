// The forecasts of the site and their results: public/briefings/forecasts.json.
//   { items: [{ id, country, said, likelihood, of: [key of the statement], claim, by, test, result }], noTest: { key: why } }
// A claim stays for ever, also when the page has another text later: only so the results say how good the forecasts are.
import { createHash } from 'node:crypto';
import { isDate, lastDay } from '../../../src/countries/model.js';

export const OUTCOMES = ['right', 'wrong', 'unclear'];
export const LAST_YEAR = 5; // years after the statement: a later date is no test
const words = (s) => s.trim().split(/\s+/).length;

/** The key of a statement: its country and its words. A new text of the page is a new statement. */
export const keyOf = (country, text) => createHash('sha1').update(`${country}\n${text}`).digest('hex').slice(0, 10);

/** The statements of a page that need a test. */
export const statementsOf = (page) => page.expected.map((e, i) => ({ ...e, n: i + 1, key: keyOf(page.id, e.text) })).filter((e) => e.likelihood !== 'open');

/** One claim { claim, by, test } said on a day. @returns {string[]} the problems */
export function checkClaim({ claim, by, test }, said) {
  const bad = [];
  const text = (v, where, min, max) => {
    if (typeof v !== 'string' || !v.trim()) { bad.push(`${where}: no text`); return; }
    if (words(v) < min || words(v) > max) bad.push(`${where}: ${words(v)} words, the limit is ${min} to ${max}`);
    if (/\bthis page\b|\bsources? (say|give)|dossier|https?:/i.test(v)) bad.push(`${where}: speaks about this page or our sources`);
  };
  text(claim, 'claim', 7, 32);
  text(test, 'test', 3, 16);
  if (/\b(likely|probably|possibly|might|may|could|should|is expected)\b/.test(claim ?? '')) bad.push('claim: "likely", "may" or "could" cannot be tested; say what happens');
  if (!isDate(by)) bad.push(`by: "${by}" is not a date`);
  else {
    if (lastDay(by) <= said) bad.push(`by: ${by} is not after the statement`);
    if (Number(by.slice(0, 4)) > Number(said.slice(0, 4)) + LAST_YEAR) bad.push(`by: ${by} is too far away`);
  }
  return bad;
}

/** The result of a claim: { outcome, on, text, source: { title, publisher, url, date } }. */
export function checkResult({ outcome, on, text, source }, said) {
  const bad = [];
  if (!OUTCOMES.includes(outcome)) bad.push(`outcome "${outcome}" is not ${OUTCOMES.join(', ')}`);
  if (!/^\d{4}-\d\d-\d\d$/.test(on ?? '') || on <= said) bad.push('on: the day of the test, after the statement');
  if (typeof text !== 'string' || words(text) < 4 || words(text) > 45) bad.push('text: what happened, 4 to 45 words');
  if (!source?.title || !/^https?:\/\/\S+$/.test(source?.url ?? '')) bad.push('source: title and url are necessary');
  return bad;
}

/** The claims whose day is over and that have no result. */
export const dueClaims = ({ items }, today) => items.filter((f) => !f.result && lastDay(f.by) < today).sort((a, b) => lastDay(a.by).localeCompare(lastDay(b.by)));

/** The statements of the pages without a claim: [{ page, statements, waiting: the claims of the country that can still fit }]. */
export function newStatements({ items, noTest }, pages) {
  const known = new Set([...items.flatMap((f) => f.of), ...Object.keys(noTest)]);
  return pages.map((page) => ({ page, statements: statementsOf(page).filter((s) => !known.has(s.key)), waiting: items.filter((f) => f.country === page.id && !f.result) })).filter((x) => x.statements.length);
}

/** Puts results [{ id, outcome, on, text, source }] in the list. @returns {string[]} the problems */
export function addResults(forecasts, results) {
  const bad = [];
  for (const { id, ...result } of results) {
    const f = forecasts.items.find((x) => x.id === id);
    const wrong = !f ? ['no such claim'] : f.result ? ['it has a result'] : checkResult(result, f.said);
    if (wrong.length) bad.push(...wrong.map((w) => `${id}: ${w}`));
    else f.result = result;
  }
  return bad;
}

/** The whole file against the pages. */
export function checkForecasts({ items, noTest }, pages) {
  const bad = [];
  const byCountry = new Map(pages.map((p) => [p.id, p]));
  const seen = new Set();
  for (const f of items) {
    if (seen.has(f.id)) bad.push(`${f.id}: two times`);
    seen.add(f.id);
    if (!byCountry.has(f.country)) bad.push(`${f.id}: no country "${f.country}"`);
    if (!['likely', 'possible'].includes(f.likelihood)) bad.push(`${f.id}: likelihood "${f.likelihood}"`);
    if (!Array.isArray(f.of) || !f.of.length) bad.push(`${f.id}: no statement`);
    bad.push(...checkClaim(f, f.said).map((b) => `${f.id}: ${b}`));
    if (f.result) bad.push(...checkResult(f.result, f.said).map((b) => `${f.id}: ${b}`));
  }
  const tested = new Set([...items.flatMap((f) => f.of), ...Object.keys(noTest)]);
  for (const p of pages) for (const s of statementsOf(p)) if (!tested.has(s.key)) bad.push(`${p.id}: statement ${s.n} of "expected" has no claim`);
  return bad;
}
