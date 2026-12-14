// GET /data/<key>.pmtiles : serves every PMTiles file from R2 with HTTP range support (Pages static assets
// answer a Range request with 200 and the whole file). _routes.json sends only these paths here.
import { isR2Key } from '../_lib/r2-keys.js';

const RANGE_RE = /^bytes=(\d*)-(\d*)$/;

const baseHeaders = (object) => {
  const h = new Headers();
  if (typeof object.writeHttpMetadata === 'function') object.writeHttpMetadata(h);
  h.set('ETag', object.httpEtag);
  h.set('Accept-Ranges', 'bytes');
  h.set('Cache-Control', 'public, max-age=86400');
  return h;
};

// Returns { start, end } (inclusive), 'unsatisfiable', or null (no usable single range: serve whole).
function parseRange(header, size) {
  const m = RANGE_RE.exec((header ?? '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  if (m[1] === '') {
    const n = Number(m[2]);
    if (n === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Number(m[2]);
  if (m[2] !== '' && end < start) return null;
  if (start >= size) return 'unsatisfiable';
  return { start, end: Math.min(end, size - 1) };
}

// A failure of R2 or the Cache API: 500 with a short body, never a stack trace.
const storageError = () =>
  new Response(JSON.stringify({ error: 'storage error' }), {
    status: 500,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export async function onRequestGet(context) {
  try {
    return await serve(context);
  } catch {
    return storageError();
  }
}

async function serve({ request, env, params, waitUntil }) {
  const segments = Array.isArray(params.path) ? params.path : [params.path];
  if (!isR2Key(segments)) return new Response('Not found', { status: 404 });
  const key = segments.join('/');

  const rangeHeader = request.headers.get('Range');
  const ifRange = request.headers.get('If-Range');
  const useCache = typeof caches !== 'undefined' && !!rangeHeader && !ifRange;
  const origin = new URL(request.url).origin;

  // head, cache lookup, get; one retry if the object was replaced between head and get.
  for (let attempt = 0; attempt < 2; attempt++) {
    const head = await env.DATA.head(key);
    if (!head) return new Response('Not found', { status: 404 });
    const size = head.size;

    let range = rangeHeader ? parseRange(rangeHeader, size) : null;
    if (range && ifRange && ifRange !== head.httpEtag) range = null;
    if (range === 'unsatisfiable') {
      const h = new Headers({ 'Content-Range': `bytes */${size}` });
      return new Response(null, { status: 416, headers: h });
    }

    // Cache key carries the ETag, so a replaced object never meets stale ranges.
    const cache = useCache && range ? caches.default : null;
    const cacheKey = cache
      ? new Request(`${origin}/data/${key}?v=${encodeURIComponent(head.httpEtag)}&range=${range.start}-${range.end}`)
      : null;
    if (cache) {
      const hit = await cache.match(cacheKey);
      // The Cache API refuses 206, so ranges are stored as 200 and turned back into 206 here.
      if (hit) return hit.headers.get('Content-Range') ? new Response(hit.body, { status: 206, headers: hit.headers }) : hit;
    }

    // onlyIf takes the unquoted etag; R2 refuses the quoted httpEtag (TypeError).
    const opts = { onlyIf: { etagMatches: head.etag } };
    if (range) opts.range = { offset: range.start, length: range.end - range.start + 1 };
    const object = await env.DATA.get(key, opts);
    if (!object) return new Response('Not found', { status: 404 });
    if (!object.body) continue; // precondition failed: object replaced

    const headers = baseHeaders(object);
    let status = 200;
    if (range) {
      status = 206;
      headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
      headers.set('Content-Length', String(range.end - range.start + 1));
    } else {
      headers.set('Content-Length', String(size));
    }
    const response = new Response(object.body, { status, headers });
    if (cache && status === 206) {
      const put = cache.put(cacheKey, new Response(response.clone().body, { status: 200, headers })).catch(() => {});
      if (typeof waitUntil === 'function') waitUntil(put);
      else await put;
    }
    return response;
  }
  return new Response('Precondition failed', { status: 412 });
}
