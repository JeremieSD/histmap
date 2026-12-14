// GET /api/search?q=&globe=&limit= : place search on D1.
import { normalizeQuery, searchItems } from '../_lib/search-sql.js';

const GLOBE_RE = /^[a-z0-9-]{1,40}$/;
const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' };

const json = (body, status = 200, headers = HEADERS) => new Response(JSON.stringify(body), { status, headers });
const fail = (status, error) => json({ error }, status, { 'Content-Type': 'application/json' });

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const q = url.searchParams.get('q') ?? '';
    const globe = url.searchParams.get('globe');
    const limitRaw = url.searchParams.get('limit');
    if (globe === null || !GLOBE_RE.test(globe)) return fail(400, 'bad globe');
    let limit = 10;
    if (limitRaw !== null) {
      if (!/^\d{1,3}$/.test(limitRaw)) return fail(400, 'bad limit');
      limit = Number(limitRaw);
      if (limit < 1 || limit > 25) return fail(400, 'bad limit');
    }
    if (q.length > 100) return fail(400, 'q too long');
    if ([...normalizeQuery(q)].length < 2) return json([]);
    return json(await searchItems(env.DB, { q, globe, limit }));
  } catch (err) {
    console.error('search failed:', err && err.message);
    return fail(500, 'internal');
  }
}
