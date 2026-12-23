// What must be done for the forecasts: npm run briefings:claims [-- --today 2027-07-01]
// 1. The claims whose day is over: look for the result. 2. The statements of the pages that have no claim yet.
// WRITING.md says how; `npm run briefings:forecasts` puts the two in public/briefings/forecasts.json.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isoDay } from '../../../src/countries/model.js';
import { COUNTRY_LIST } from '../countries.mjs';
import { dueClaims, newStatements } from './check.mjs';
import { readForecasts } from './store.mjs';

const at = process.argv.indexOf('--today');
const today = at < 0 ? isoDay() : process.argv[at + 1];
const pages = COUNTRY_LIST.map((c) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../public/briefings/pages/${c.id}.json`, import.meta.url)), 'utf8')));
const forecasts = readForecasts();
const due = dueClaims(forecasts, today);
const open = newStatements(forecasts, pages);
console.log(`# Forecasts on ${today}

## The day is over: right, wrong or unclear? (${due.length})
${due.map((f) => `- ${f.id} (${f.likelihood}, by ${f.by}): ${f.claim}\n  Look at: ${f.test}`).join('\n') || 'None.'}

## Statements without a claim (${open.reduce((n, x) => n + x.statements.length, 0)})
${open.map(({ page, statements, waiting }) => `- ${page.id}\n${statements.map((s) => `  - item ${s.n}, ${s.likelihood}: ${s.text}`).join('\n')}\n${waiting.map((f) => `  - waiting claim ${f.id} (by ${f.by}): ${f.claim}`).join('\n')}`).join('\n') || 'None.'}`);
