// GET /api/item/<qid> : one item by Wikidata number (digits, or Q + digits).
import { ITEM_SQL } from '../../_lib/search-sql.js';

const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' };
const json = (body, status = 200, headers = HEADERS) => new Response(JSON.stringify(body), { status, headers });
const fail = (status, error) => json({ error }, status, { 'Content-Type': 'application/json' });

export async function onRequestGet({ env, params }) {
  try {
    const m = /^Q?(\d{1,12})$/.exec(String(params?.qid ?? ''));
    if (!m) return fail(400, 'bad qid');
    const row = await env.DB.prepare(ITEM_SQL).bind(Number(m[1])).first();
    if (!row) return fail(404, 'not found');
    return json(row);
  } catch (err) {
    console.error('item failed:', err && err.message);
    return fail(500, 'internal');
  }
}
