// The old states of list.txt, and the names of the border data that belong to each.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = /^(.+?)(?:@(-?\d+)\.\.(-?\d+))?(?:\[(-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\])?$/;

/** list.txt -> [{ id (null = no page), name, article, region, names: [{ name, from, to, box }] }] */
export function parseList(text) {
  const out = [];
  let region = null;
  text.split(/\r?\n/).forEach((line, i) => {
    if (line.startsWith('## ')) { region = line.slice(3).trim(); return; }
    if (!line.trim() || line.startsWith('#')) return;
    const cells = line.split('|').map((s) => s.trim());
    if (cells.length !== 4 || cells.some((c) => !c)) throw new Error(`list.txt, line ${i + 1}: not four cells`);
    const [id, name, article, list] = cells;
    if (id !== '~' && !/^[a-z][a-z-]*$/.test(id)) throw new Error(`list.txt, line ${i + 1}: the id ${id}`);
    const names = list.split(';').map((s) => {
      const m = NAME.exec(s.trim());
      if (!m) throw new Error(`list.txt, line ${i + 1}: the name ${s}`);
      return { name: m[1], from: m[2] === undefined ? null : Number(m[2]), to: m[3] === undefined ? null : Number(m[3]), box: m[4] === undefined ? null : m.slice(4, 8).map(Number) };
    });
    out.push({ id: id === '~' ? null : id, name, article, region: id === '~' ? null : region, names });
  });
  const ids = out.map((s) => s.id).filter(Boolean);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice) throw new Error(`list.txt: ${twice} is there twice`);
  return out;
}

export const STATES = parseList(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'list.txt'), 'utf8'));

/** Sorts the meanings of one name: a name with a place, then with years, then the name alone. */
export function inOrder(list) {
  const rank = ([, , from, , box]) => (box ? 0 : from !== null ? 1 : 2);
  return list.sort((a, b) => rank(a) - rank(b));
}

/** border name -> [[page or null, article or null, from, to, box], ...], the most exact first. */
export function namesOf(states = STATES) {
  const out = {};
  for (const s of states) for (const n of s.names) (out[n.name] ??= []).push([s.id && `state/${s.id}`, s.id ? null : s.article, n.from, n.to, n.box]);
  Object.values(out).forEach(inOrder);
  return out;
}
