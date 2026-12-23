// What a new version of the country pages changes, for the person who approves it: npm run briefings:changes [-- --base <commit>]
// Compares the pages of the countries and of the armed groups in this folder, and the forecasts, with those of origin/master
// (= the live site). Prints the facts that changed and writes briefings-work/changes.md, with each new (+) and old (-) sentence.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatDate } from '../../src/countries/model.js';
import { compareForecasts, compareGroups, comparePages } from './compare.mjs';

const web = fileURLToPath(new URL('../../', import.meta.url)).replaceAll('\\', '/');
const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'origin/master';
const git = (...a) => execFileSync('git', a, { cwd: web, encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] });

const names = git('diff', '--name-only', '--relative', base, '--', 'public/briefings/pages', 'public/briefings/groups').split('\n').filter((f) => f && !f.endsWith('/index.json'));
const liveVersion = (file) => { try { return JSON.parse(git('show', `${base}:./${file}`)); } catch { return null; } };
const short = [];
const full = [];
for (const file of names) {
  const now = existsSync(web + file) && JSON.parse(readFileSync(web + file, 'utf8'));
  const before = liveVersion(file);
  if (!now || !before) { short.push(`**${file}**: ${now ? 'new page' : 'page gone'}`); continue; }
  const { facts, texts } = (file.includes('/groups/') ? compareGroups : comparePages)(before, now);
  const count = (key) => texts.reduce((n, t) => n + t[key].length, 0);
  const head = `**${now.name}**: ${formatDate(before.asOf)} -> ${formatDate(now.asOf)}`;
  const lines = [...facts.map((f) => `- ${f}`), texts.length ? `- Texts: ${count('added')} new and ${count('gone')} old sentences (${texts.map((t) => t.part).join(', ')})` : '- Texts: no change'];
  short.push(`${head}\n${lines.join('\n')}`);
  full.push(`${head.replace(/^\*\*(.*?)\*\*:/, '# $1:')}\n\n${facts.length ? `${facts.map((f) => `- ${f}`).join('\n')}\n\n` : ''}${texts.map((t) => `## ${t.part}\n\n\`\`\`diff\n${[...t.gone.map((s) => `- ${s}`), ...t.added.map((s) => `+ ${s}`)].join('\n')}\n\`\`\``).join('\n\n')}`);
}
const FORECASTS = 'public/briefings/forecasts.json';
const claims = compareForecasts(liveVersion(FORECASTS) ?? { items: [] }, JSON.parse(readFileSync(web + FORECASTS, 'utf8')));
if (claims.length) {
  short.push(`**Forecasts**\n${claims.length > 40 ? `- ${claims.length} new claims and results` : claims.map((c) => `- ${c}`).join('\n')}`);
  full.push(`# Forecasts\n\n${claims.map((c) => `- ${c}`).join('\n')}`);
}
writeFileSync(`${web}briefings-work/changes.md`, `${full.join('\n\n')}\n`);
console.log(short.join('\n\n') || `no page differs from ${base}`);
if (short.length) console.log(`\n${names.length} pages. All sentences: ${web}briefings-work/changes.md`);
