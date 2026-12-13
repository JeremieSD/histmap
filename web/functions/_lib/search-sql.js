// SQL for place search on D1 (SQLite FTS5). Shared by the Pages Function and the tests.
import { normalizeQuery } from '../../src/search.js';

export { normalizeQuery };

/** FTS5 MATCH text from free text: quoted words, the last one as a prefix. Null when there is no word. */
export function ftsMatch(q) {
  const words = normalizeQuery(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length) return null;
  return words.map((w, k) => (k === words.length - 1 ? `"${w}"*` : `"${w}"`)).join(' ');
}

const COLUMNS =
  'i.qid, i.label AS name, COALESCE(i.title, i.label) AS title, i.lat, i.lon, i.s, i.e, i.g, i.i';

export const SEARCH_SQL = `SELECT ${COLUMNS} FROM items_fts f JOIN items i ON i.rid = f.rowid WHERE items_fts MATCH ?1 AND i.globe = ?2 ORDER BY f.rowid LIMIT ?3`;
export const EXACT_SQL = `SELECT ${COLUMNS} FROM items i WHERE i.globe = ?1 AND i.norm = ?2 ORDER BY i.rid LIMIT 5`;
export const ITEM_SQL =
  'SELECT i.qid, i.label AS name, COALESCE(i.title, i.label) AS title, i.lat, i.lon, i.s, i.e, i.g, i.globe FROM items i WHERE i.qid = ?1';

const GLOBE_RE = /^[a-z0-9-]{1,40}$/;

/** MATCH text for one globe: `globe : "slug" AND {label title} : (words)`. Null when the query has no word. */
export function searchMatch(q, globe) {
  if (typeof globe !== 'string' || !GLOBE_RE.test(globe)) throw new Error('bad globe');
  const words = ftsMatch(q);
  return words === null ? null : `globe : "${globe}" AND {label title} : (${words})`;
}

/** Exact name matches first, then FTS matches by importance; no duplicate qid; at most `limit` rows. */
export async function searchItems(db, { q, globe, limit = 20 }) {
  const match = searchMatch(q, globe);
  const max = Math.max(0, Math.floor(limit));
  const norm = normalizeQuery(q);
  const out = [];
  const seen = new Set();
  const add = (rows) => {
    for (const r of rows) {
      if (out.length >= max) return;
      if (seen.has(r.qid)) continue;
      seen.add(r.qid);
      out.push(r);
    }
  };
  if (norm) add((await db.prepare(EXACT_SQL).bind(globe, norm).all()).results);
  if (match !== null && out.length < max) {
    add((await db.prepare(SEARCH_SQL).bind(match, globe, max + 5).all()).results);
  }
  return out;
}
