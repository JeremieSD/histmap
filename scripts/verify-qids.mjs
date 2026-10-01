// Checks that each QID in builder/groups.toml and builder/globes.toml has the expected
// English label on Wikidata. Exit code 1 if a QID is wrong.
import { readFileSync } from 'node:fs';

const UA = 'histmap-builder/0.1 (verify-qids script)';

function groupExpectations(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^roots\s*=\s*\[(.*)\]\s*(?:#\s*(.*))?$/);
    if (!m) continue;
    const ids = [...m[1].matchAll(/"(Q\d+)"/g)].map((x) => x[1]);
    if (ids.length === 0) continue;
    const labels = (m[2] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (labels.length !== ids.length) {
      throw new Error(`groups.toml: ${ids.length} QIDs but ${labels.length} labels in: ${line}`);
    }
    ids.forEach((id, i) => out.push({ file: 'groups.toml', id, expected: labels[i] }));
  }
  return out;
}

function globeExpectations(text) {
  const out = [];
  for (const block of text.split('[[globe]]').slice(1)) {
    const get = (k) => block.match(new RegExp(`^${k}\\s*=\\s*"([^"]*)"`, 'm'))?.[1];
    out.push({ file: 'globes.toml', id: get('qid'), expected: get('wikidata_label') ?? get('name') });
  }
  return out;
}

async function labels(ids) {
  const result = {};
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50).join('|');
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch}&props=labels&languages=en|mul&format=json`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const json = await res.json();
    for (const [id, e] of Object.entries(json.entities)) result[id] = e.labels?.en?.value ?? e.labels?.mul?.value ?? null;
  }
  return result;
}

const expectations = [
  ...groupExpectations(readFileSync('builder/groups.toml', 'utf8')),
  ...globeExpectations(readFileSync('builder/globes.toml', 'utf8')),
];
const actual = await labels([...new Set(expectations.map((e) => e.id))]);
let bad = 0;
for (const e of expectations) {
  const got = actual[e.id];
  const ok = got != null && got.toLowerCase() === e.expected.toLowerCase();
  if (!ok) bad++;
  console.log(`${ok ? 'OK      ' : 'MISMATCH'} ${e.file.padEnd(12)} ${e.id.padEnd(9)} expected "${e.expected}", Wikidata "${got}"`);
}
console.log(`${expectations.length} checked, ${bad} mismatch(es)`);
process.exit(bad === 0 ? 0 : 1);
