// Wikitext -> plain text for the dossiers: no references, no pictures, tables as rows with " | ".

/** Index after the `close` that matches the `open` at `from`; -1 when there is none. */
function endOf(text, from, open, close) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    if (text.startsWith(open, i)) { depth += 1; i += open.length - 1; } else if (text.startsWith(close, i)) {
      depth -= 1;
      i += close.length - 1;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/** Splits at the top-level `|` (not in links or templates). */
export function splitArgs(body) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth += 1; i += 1; } else if (two === '}}' || two === ']]') { depth -= 1; i += 1; } else if (body[i] === '|' && depth === 0) {
      out.push(body.slice(start, i));
      start = i + 1;
    }
  }
  out.push(body.slice(start));
  return out;
}

const DROP = /^(efn|refn|r|sfn|cite|color ?box|legend|party color|image|coat of arms|main|see also|further|short description|use |update|citation needed|cn|when|who|clarify|increase|decrease|steady|gain|hold|coord|portal|reflist|audio|ipa|anchor|clear|multiple image|flagicon|flagdeco|unreferenced|outdated|more citations|expand|sidebar|politics of|infobox|cite|as of\??$|n\/a)/i;
const LIST = /^(ubl|ubil|unbulleted list|plainlist|plain list|flatlist|hlist|bulleted list|collapsible list|tree list)$/i;
const FIRST = /^(flag|flagu|flagcountry|nowrap|nobold|small|smaller|big|abbr|dts|formatnum|nts|nobr|noitalic|tooltip|nobreak|sort|vanchor|as of|aut|sc|smallcaps|party name with colou?r|party shortname linked|party link|abbrlink|resize|no wrap|okay|yes|no|partial|free|eliminated|flaglist)$/i;
const SECOND = /^(lang|langx|native name|nihongo|hs|sort|color|font color|party stripe|bg|ill|interlanguage link)$/i;

function template(body) {
  const args = splitArgs(body).map((a) => a.trim());
  const name = args[0].replace(/_/g, ' ').trim();
  const rest = args.slice(1);
  const plain = rest.filter((a) => !/^[\w -]+=/.test(a));
  if (/^election results/i.test(name)) return `\n[results] ${rest.filter((a) => a && !/^(row|source|image|total_sources)/.test(a) && !/=\s*$/.test(a)).join('; ')}\n`;
  if (/^composition bar/i.test(name)) return `${plain[0]}/${plain[1]}`;
  if (/^(start|end|birth|death|film)?[- ]?date/i.test(name)) return plain.filter((a) => /^\d+$/.test(a)).slice(0, 3).join('-');
  if (/^(ill|interlanguage link)$/i.test(name)) return plain[0] ?? '';
  if (/^(convert|cvt)$/i.test(name)) return plain.slice(0, 2).join(' ');
  if (LIST.test(name)) return plain.map((a) => a.replace(/^\*\s*/gm, '').trim()).filter(Boolean).join('; ');
  if (SECOND.test(name)) return plain[1] ?? plain[0] ?? '';
  if (FIRST.test(name)) return plain[0] ?? '';
  if (DROP.test(name)) return '';
  return '';
}

/** Resolves the templates, the innermost first. */
function templates(text) {
  let out = text;
  for (let round = 0; round < 12; round++) {
    let changed = false;
    out = out.replace(/\{\{((?:(?!\{\{|\}\})[\s\S])*)\}\}/g, (_, body) => { changed = true; return template(body); });
    if (!changed) break;
  }
  return out;
}

function tables(text) {
  return text.split('\n').map((line) => {
    if (/^\s*(\{\||\|\}|\|\+)/.test(line)) return '';
    if (/^\s*\|-/.test(line)) return '\u0001';
    if (/^\s*[|!]/.test(line)) {
      const cells = line.trim().slice(1).split(/\|\||!!/).map((c) => c.replace(/^[^|[\]]*=[^|[\]]*\|(?!\|)/, '').trim()).filter(Boolean);
      return cells.length ? `\u0002${cells.join(' | ')}` : '';
    }
    return line;
  }).join('\n').replace(/\n+\u0002/g, ' | ').replace(/\u0001[ |]*/g, '\n').replace(/\n +/g, '\n').replace(/(^|\n) ?\| /g, '$1');
}

const FILE_LINK = /^\[\[\s*(file|image|category):/i;
function noFiles(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    if (text.startsWith('[[', i) && FILE_LINK.test(text.slice(i, i + 20))) {
      const end = endOf(text, i, '[[', ']]');
      if (end > 0) { i = end - 1; continue; }
    }
    out += text[i];
  }
  return out;
}

export function stripNotes(text) {
  return text.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>/]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
}

export function plain(wikitext) {
  let t = noFiles(stripNotes(wikitext));
  t = tables(templates(t));
  return t.replace(/\[\[[^[\]|]*\|([^[\]]*)\]\]/g, '$1')
    .replace(/\[\[([^[\]]*)\]\]/g, '$1')
    .replace(/\[https?:\S+ ([^\]]*)\]/g, '$1')
    .replace(/\[https?:\S+\]/g, '')
    .replace(/'{2,}/g, '')
    .replace(/<br\s*\/?>/gi, '; ')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&nbsp;/g, ' ').replace(/&ndash;/g, '–').replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** The parameters of the first infobox: name -> raw wikitext. Empty when there is none. */
export function infobox(wikitext) {
  const text = stripNotes(wikitext);
  const at = text.search(/\{\{\s*infobox/i);
  if (at < 0) return {};
  const end = endOf(text, at, '{{', '}}');
  if (end < 0) return {};
  const [kind, ...args] = splitArgs(text.slice(at + 2, end - 2));
  const out = { _kind: kind.trim().toLowerCase() };
  for (const a of args) {
    const eq = a.indexOf('=');
    if (eq > 0 && a.slice(eq + 1).trim()) out[a.slice(0, eq).trim().toLowerCase()] = a.slice(eq + 1).trim();
  }
  return out;
}

/** Text before the first heading, without the infobox. */
export const lead = (wikitext) => plain(stripNotes(wikitext).split(/^==[^=]/m)[0]);

/** Sections of level 2 and 3 as { level, title, text (raw, with its subsections) }. */
export function sections(wikitext) {
  const text = stripNotes(wikitext);
  const heads = [...text.matchAll(/^(={2,4})\s*(.*?)\s*\1\s*$/gm)].map((m) => ({ level: m[1].length, title: plain(m[2]), at: m.index, from: m.index + m[0].length }));
  return heads.map((h, i) => {
    const next = heads.slice(i + 1).find((n) => n.level <= h.level);
    return { level: h.level, title: h.title, text: text.slice(h.from, next ? next.at : undefined) };
  });
}

/** Link targets of a raw text, in order, with no repeats. */
export function links(wikitext) {
  const out = [...wikitext.matchAll(/\[\[([^[\]|#]+)(?:#[^[\]|]*)?(?:\|[^[\]]*)?\]\]/g)].map((m) => m[1].trim().replace(/_/g, ' '))
    .filter((t) => t && !/^(file|image|category|wikt|template|:)/i.test(t));
  return [...new Set(out)];
}

/** The first `n` characters, to the end of a word. */
export const cut = (text, n) => (text.length <= n ? text : `${text.slice(0, n).replace(/\s+\S*$/, '')} […]`);
