// A long history in little room: the sentences that tell a turning point stay.
import { sentences } from '../text.mjs';
import { plain, sections } from '../wikitext.mjs';

/** Words of a sentence that tells a turning point. */
const TURN = /independen|sovereign|treat(y|ies)|revolution|\bcoup|constitution|annex|coloni|protectorate|found(ed|ing)|abolish|slave|unif|union\b|united|partition|occup|inva(d|s)|conque|referendum|republic|kingdom|empire|civil war|genocide|massacre|famine|deport|settle|migrat|convert|christian|islam|buddhis|join|member|nato\b|communis|democra|election|oil\b|border|surrender|ceded|liberat|apartheid|martial law|overthr|uprising|rebellion/gi;
/** A text in `room` characters: when it is longer, the sentences that say least about turning points go first. */
export function fit(text, room) {
  if (text.length <= room) return text;
  const lines = text.split('\n').map((line) => sentences(line).map((t, i) => ({
    // The first sentence of a paragraph says what it is about.
    t, keep: true, score: new Set((t.match(TURN) ?? []).map((w) => w.toLowerCase())).size + (/\b\d{3,4}\b|\d(st|nd|rd|th)[- ]century/.test(t) ? 2 : 0) + (i ? 0 : 1),
  })));
  let size = text.length;
  for (const x of lines.flat().sort((p, q) => p.score - q.score || q.t.length - p.t.length)) {
    if (size <= room) break;
    x.keep = false;
    size -= x.t.length;
  }
  return lines.map((l) => l.map((x) => (x.keep ? x.t : '\u0001')).join(' ').replace(/(\u0001 ?)+/g, '[…] ').trim()).filter((l) => l && l !== '[…]').join('\n');
}

/** The history section with its parts, each with the same room, so that no period is lost. */
export function historyText(p, room, wanted) {
  const all = sections(p.text);
  const top = all.filter((s) => s.level === 2 && wanted.test(s.title));
  const parts = top.flatMap((s) => {
    const from = all.indexOf(s);
    const end = all.findIndex((n, i) => i > from && n.level <= 2);
    const inside = all.slice(from + 1, end < 0 ? undefined : end).filter((n) => n.level === 3);
    const first = plain(s.text.split(/^===/m)[0]);
    return [{ title: s.title, text: first }, ...inside.map((n) => ({ title: n.title, text: plain(n.text.replace(/^={4}\s*(.*?)\s*={4}\s*$/gm, '$1:')) }))];
  }).filter((x) => x.text.length > 40);
  // The room that a short part leaves goes to the longer ones.
  let left = room;
  const sorted = [...parts].sort((a, b) => a.text.length - b.text.length);
  sorted.forEach((x, i) => { x.cut = Math.min(x.text.length, Math.floor(left / (sorted.length - i))); left -= x.cut; });
  return parts.map((x) => `[${x.title}]\n${fit(x.text, x.cut)}`).join('\n');
}
