// The refs of a page (1, 2, ... = its own `sources`) and of a draft (3 = SOURCE 3 of the dossier, "l3" = SOURCE L3
// of the dossier of the armed groups and the long term, "p1" = programmes/<id>.json).

/** The page with `change` done to each item that has refs, in the order of the page. */
export const eachItem = (page, change) => ({
  ...page,
  situation: page.situation?.map(change),
  armed: page.armed && { ...change(page.armed), groups: page.armed.groups?.map(change) },
  expected: page.expected?.map(change), calendar: page.calendar?.map(change),
  longTerm: page.longTerm && { ...page.longTerm, parts: page.longTerm.parts?.map(change) },
  partiesNote: page.partiesNote ? change(page.partiesNote) : null, parties: page.parties?.map(change),
});

/** "l2" and "p2" -> their number in the list of all sources; `start` = how many sources are before each kind. */
export const plainRefs = (draft, start) => eachItem(draft, (item) => (Array.isArray(item?.refs)
  ? { ...item, refs: item.refs.map((r) => { const m = /^([lp])(\d+)$/.exec(r); return m ? start[m[1]] + Number(m[2]) : r; }) } : item));

/** An article is the same source in each version; all other sources are their address. */
const keyOf = ({ url, title }) => (/oldid=/.test(url) ? title : url);

/** Keeps the used sources, and gives them the numbers 1, 2, ... in the order of the page. */
export function withSources(draft, all) {
  const order = [];
  // One article can be in the two dossiers: the reader sees it one time.
  const number = (r) => {
    const at = order.findIndex((o) => keyOf(all[o - 1]) === keyOf(all[r - 1]));
    return at < 0 ? order.push(r) : at + 1;
  };
  const page = eachItem(draft, (item) => ({ ...item, refs: [...new Set(item.refs.map(number))].sort((a, b) => a - b) }));
  page.sources = order.map((r) => {
    const { title, url, date, publisher } = all[r - 1];
    return { title, url, date, ...(publisher && { publisher }) };
  });
  return page;
}

/** The ref of a source that the new dossiers do not have: "gone: <title>". */
export const GONE = 'gone: ';

/** source -> all its refs in the new dossiers (one article can be there two or three times), those of the dossier `first` first. */
export function refFinder({ own, long, more }) {
  const kinds = { '': own, l: long, p: more };
  return (source, first = '') => {
    const found = [first, ...Object.keys(kinds).filter((k) => k !== first)].flatMap((sign) => kinds[sign]
      .flatMap((s, i) => (keyOf(s) === keyOf(source) ? [sign ? `${sign}${i + 1}` : i + 1] : [])));
    return found.length ? found : [`${GONE}${source.title}`];
  };
}

/** A page of the site -> a draft with the refs of the new dossiers: the other way round than withSources. */
export function draftOf(page, newSources, asOf) {
  const find = refFinder(newSources);
  const { id, name, sources, ...rest } = page;
  const moved = eachItem(rest, (item) => ({ ...item, refs: [...new Set(item.refs.flatMap((r) => find(sources[r - 1])))] }));
  return { ...moved, asOf };
}

/** The proofs of the armed part with the refs of the new dossiers. `has(ref, quote)` = is the quote in that source? */
export function moveProofs(proofs, oldSources, newSources, has) {
  const find = refFinder(newSources);
  const kinds = { '': oldSources.own, l: oldSources.long, p: oldSources.more };
  return proofs.map((p) => {
    const [, sign, n] = /^([lp]?)(\d+)$/.exec(p.ref ?? '') ?? [];
    if (n === undefined) return p;
    const refs = find(kinds[sign][n - 1], sign);
    return { ...p, ref: refs.find((r) => p.quote && has(r, p.quote)) ?? refs[0] };
  });
}
