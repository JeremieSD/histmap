import { describe, it, expect } from 'vitest';
import { onRequestGet } from '../../functions/data/[[path]].js';
import { isR2Key } from '../../functions/_lib/r2-keys.js';

const BYTES = new Uint8Array(1000).map((_, i) => i % 251);
let ETAG = '"abc123"';

// Fake R2 bucket following the Workers API: get(key, { range, onlyIf }), head(key).
function fakeBucket(files) {
  const calls = { get: [], head: [] };
  const meta = (key) => {
    const data = files[key];
    return { key, size: data.length, etag: ETAG.replaceAll('"', ''), httpEtag: ETAG, writeHttpMetadata(h) { h.set('Content-Type', 'application/octet-stream'); } };
  };
  return {
    calls,
    async head(key) {
      calls.head.push(key);
      return key in files ? meta(key) : null;
    },
    async get(key, opts = {}) {
      calls.get.push([key, opts]);
      if (!(key in files)) return null;
      // Like R2 (miniflare): a quoted ETag in onlyIf is a TypeError; the match is on the unquoted etag.
      if (opts.onlyIf?.etagMatches?.startsWith('"')) throw new TypeError('Conditional ETag should not be wrapped in quotes');
      if (opts.onlyIf?.etagMatches && opts.onlyIf.etagMatches !== meta(key).etag) return meta(key);
      const data = files[key];
      let offset = 0;
      let length = data.length;
      if (opts.range) {
        if (opts.range.suffix !== undefined) {
          length = Math.min(opts.range.suffix, data.length);
          offset = data.length - length;
        } else {
          offset = opts.range.offset ?? 0;
          length = Math.min(opts.range.length ?? data.length - offset, data.length - offset);
        }
      }
      const slice = data.slice(offset, offset + length);
      return { ...meta(key), range: { offset, length }, body: new Response(slice).body };
    },
  };
}

const call = (path, headers = {}, files = { 'earth.pmtiles': BYTES }, extra = {}) => {
  const env = { DATA: fakeBucket(files) };
  const request = new Request('https://x.test/data/' + path, { headers });
  return onRequestGet({ request, env, params: { path: path.split('/') }, ...extra }).then((res) => ({ res, env }));
};
const bytes = async (res) => new Uint8Array(await res.arrayBuffer());

describe('R2 range server', () => {
  it('no Range: whole object, 200', async () => {
    const { res } = await call('earth.pmtiles');
    expect(res.status).toBe(200);
    expect(res.headers.get('Accept-Ranges')).toBe('bytes');
    expect(res.headers.get('Content-Length')).toBe('1000');
    expect(res.headers.get('ETag')).toBe(ETAG);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=86400');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull(); // same-origin app: no CORS header
    expect(await bytes(res)).toEqual(BYTES);
  });

  it('bytes=0-15: 16 bytes, 206', async () => {
    const { res } = await call('earth.pmtiles', { Range: 'bytes=0-15' });
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe('bytes 0-15/1000');
    expect(res.headers.get('Content-Length')).toBe('16');
    expect(res.headers.get('Accept-Ranges')).toBe('bytes');
    expect(res.headers.get('ETag')).toBe(ETAG);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull(); // same-origin app: no CORS header
    expect(await bytes(res)).toEqual(BYTES.slice(0, 16));
  });

  it('bytes=990-: open ended', async () => {
    const { res } = await call('earth.pmtiles', { Range: 'bytes=990-' });
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe('bytes 990-999/1000');
    expect(await bytes(res)).toEqual(BYTES.slice(990));
  });

  it('bytes=-500: last 500 bytes', async () => {
    const { res } = await call('earth.pmtiles', { Range: 'bytes=-500' });
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe('bytes 500-999/1000');
    expect(res.headers.get('Content-Length')).toBe('500');
    expect(await bytes(res)).toEqual(BYTES.slice(500));
  });

  it('end past the size is clamped', async () => {
    const { res } = await call('earth.pmtiles', { Range: 'bytes=900-5000' });
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe('bytes 900-999/1000');
    expect(await bytes(res)).toEqual(BYTES.slice(900));
  });

  it('suffix larger than the object gives the whole object as 206', async () => {
    const { res } = await call('earth.pmtiles', { Range: 'bytes=-5000' });
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe('bytes 0-999/1000');
  });

  it('start past the end: 416 without reading the body', async () => {
    for (const range of ['bytes=1000-1010', 'bytes=5000-', 'bytes=-0']) {
      const { res, env } = await call('earth.pmtiles', { Range: range });
      expect(res.status).toBe(416);
      expect(res.headers.get('Content-Range')).toBe('bytes */1000');
      expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
      expect(env.DATA.calls.get).toEqual([]);
    }
  });

  it('multiple ranges and garbage: whole object, 200', async () => {
    for (const range of ['bytes=0-1,5-6', 'garbage', 'bytes=9-3']) {
      const { res } = await call('earth.pmtiles', { Range: range });
      expect(res.status).toBe(200);
      expect(await bytes(res)).toEqual(BYTES);
    }
  });

  it('If-Range with the same ETag keeps the range; a different ETag gives 200 whole', async () => {
    const same = await call('earth.pmtiles', { Range: 'bytes=0-9', 'If-Range': ETAG });
    expect(same.res.status).toBe(206);
    const other = await call('earth.pmtiles', { Range: 'bytes=0-9', 'If-Range': '"old"' });
    expect(other.res.status).toBe(200);
    expect(other.res.headers.get('Content-Length')).toBe('1000');
    expect(await bytes(other.res)).toEqual(BYTES);
  });

  it('serves nested basemap paths', async () => {
    const { res } = await call('basemaps/moon.pmtiles', { Range: 'bytes=0-3' }, { 'basemaps/moon.pmtiles': BYTES });
    expect(res.status).toBe(206);
  });

  it('allowlist: any .pmtiles key of safe segments goes to R2', async () => {
    for (const key of ['-109.lines.pmtiles', 'borders/tiles/-109.lines.pmtiles', 'borders/tiles/2024.areas.pmtiles',
      'basemaps/moon.pmtiles', 'terrain/ne2.pmtiles', 'mars.pmtiles', 'a/b/c/d.pmtiles']) {
      expect(isR2Key(key.split('/'))).toBe(true);
      const { res } = await call(key, { Range: 'bytes=0-15' }, { [key]: BYTES });
      expect(res.status).toBe(206);
      expect(await bytes(res)).toEqual(BYTES.slice(0, 16));
    }
  });

  it('allowlist: other keys get 404 before R2 is read', async () => {
    const bad = ['../x.pmtiles', 'a/./b.pmtiles', 'a/../b.pmtiles', 'x.json', 'borders/index.json', 'a/b/c/d/e.pmtiles',
      'earth.pmtiles/extra', 'a//b.pmtiles', '', 'a b.pmtiles', 'a%2Fb.pmtiles', 'é.pmtiles', 'x.pmtiles.json', 'a\\b.pmtiles'];
    for (const key of bad) {
      expect(isR2Key(key.split('/'))).toBe(false);
      const env = { DATA: fakeBucket({ [key]: BYTES }) };
      const request = new Request('https://x.test/data/x');
      const res = await onRequestGet({ request, env, params: { path: key.split('/') } });
      expect(res.status).toBe(404);
      expect(env.DATA.calls.head).toEqual([]);
      expect(env.DATA.calls.get).toEqual([]);
    }
    expect(isR2Key(['a/b.pmtiles'])).toBe(false);
    expect(isR2Key(undefined)).toBe(false);
  });

  it('allowed key missing from the bucket: 404', async () => {
    const { res } = await call('borders/tiles/1.lines.pmtiles', { Range: 'bytes=0-15' });
    expect(res.status).toBe(404);
  });

  it('earth.pmtiles missing from the bucket: 404', async () => {
    const { res } = await call('earth.pmtiles', {}, {});
    expect(res.status).toBe(404);
  });
});

describe('Cache API', () => {
  const store = new Map();
  const puts = [];
  const pending = [];
  const waitUntil = (p) => pending.push(p);
  const stub = {
    match: async (req) => store.get(req.url)?.clone(),
    put: async (req, res) => { puts.push(res.status); store.set(req.url, res.clone()); },
  };
  const run = async (path, headers, files) => {
    const out = await call(path, headers, files, { waitUntil });
    const data = await bytes(out.res.clone());
    await Promise.all(pending.splice(0));
    return { res: out.res, data, env: out.env };
  };

  it('hits on repeat, misses after the object changes, stores only 206', async () => {
    const original = ETAG;
    globalThis.caches = { default: stub };
    try {
      const h = { Range: 'bytes=10-19' };
      const first = await run('earth.pmtiles', h, { 'earth.pmtiles': BYTES });
      expect(first.res.status).toBe(206);
      expect(first.env.DATA.calls.get.length).toBe(1);
      const second = await run('earth.pmtiles', h, { 'earth.pmtiles': BYTES });
      expect(second.env.DATA.calls.get.length).toBe(0);
      expect(second.res.status).toBe(206);
      expect(second.res.headers.get('Content-Range')).toBe('bytes 10-19/1000');
      expect(second.res.headers.get('Content-Length')).toBe('10');
      expect(second.data).toEqual(first.data);

      ETAG = '"new"';
      const fresh = BYTES.map((b) => 255 - b);
      const third = await run('earth.pmtiles', h, { 'earth.pmtiles': fresh });
      expect(third.env.DATA.calls.get.length).toBe(1);
      expect(third.data).toEqual(fresh.slice(10, 20));

      const stored = puts.length;
      await run('earth.pmtiles', {}, { 'earth.pmtiles': fresh });
      await run('earth.pmtiles', { Range: 'bytes=5000-' }, { 'earth.pmtiles': fresh });
      await run('earth.pmtiles', { Range: 'bytes=0-3' }, {});
      expect(puts.length).toBe(stored);
      expect(puts.every((s) => s === 200)).toBe(true);
    } finally {
      delete globalThis.caches;
      ETAG = original;
    }
  });
});

describe('replaced object between head and get', () => {
  it('get() has onlyIf with the unquoted etag', async () => {
    const { res, env } = await call('earth.pmtiles', { Range: 'bytes=0-3' });
    expect(res.status).toBe(206);
    expect(env.DATA.calls.get[0][1].onlyIf).toEqual({ etagMatches: 'abc123' });
  });

  it('retries once, then 412', async () => {
    const files = { 'earth.pmtiles': BYTES };
    const bucket = fakeBucket(files);
    const realGet = bucket.get;
    bucket.get = async (k, o) => realGet(k, { ...o, onlyIf: { etagMatches: 'stale' } });
    const request = new Request('https://x.test/data/earth.pmtiles', { headers: { Range: 'bytes=0-3' } });
    const res = await onRequestGet({ request, env: { DATA: bucket }, params: { path: ['earth.pmtiles'] } });
    expect(res.status).toBe(412);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(bucket.calls.head.length).toBe(2);
  });
});

describe('R2 errors', () => {
  const failing = (where) => {
    const bucket = fakeBucket({ 'earth.pmtiles': BYTES });
    bucket[where] = async () => {
      throw new Error('R2 internal: secret stack detail');
    };
    return bucket;
  };
  for (const where of ['head', 'get']) {
    it(`a throw in ${where}() gives 500 with a short JSON body and no stack`, async () => {
      const request = new Request('https://x.test/data/earth.pmtiles', { headers: { Range: 'bytes=0-3' } });
      const res = await onRequestGet({ request, env: { DATA: failing(where) }, params: { path: ['earth.pmtiles'] } });
      expect(res.status).toBe(500);
      expect(res.headers.get('Content-Type')).toMatch(/^application\/json/);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      const text = await res.text();
      expect(JSON.parse(text)).toEqual({ error: 'storage error' });
      expect(text).not.toMatch(/secret|stack|at /);
    });
  }
});
