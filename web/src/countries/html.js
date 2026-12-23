// HTML as text, with no DOM: the same views make the pages in the build (Node) and, when a page is out of date, in the
// browser. Each text goes through `esc`, so a text of a page is never HTML.
class Html { constructor(text) { this.text = text; } toString() { return this.text; } }

const CODES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => CODES[c]);
const VOID = new Set(['input', 'br', 'img', 'meta', 'link']);

/** Children: texts, numbers, elements and lists of them; null, undefined and false are left out. */
export const all = (...children) => new Html(children.flat(Infinity).map((c) => (c === null || c === undefined || c === false ? '' : c instanceof Html ? c.text : esc(c))).join(''));

/** An element: h('p', { class: 'x' }, 'text', child, ...). A property that is null, undefined or false is left out. */
export function h(tag, props = {}, ...children) {
  const attributes = Object.entries(props).filter(([, v]) => v !== null && v !== undefined && v !== false).map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${esc(v)}"`)).join('');
  return new Html(`<${tag}${attributes}>${VOID.has(tag) ? '' : `${all(...children)}</${tag}>`}`);
}
