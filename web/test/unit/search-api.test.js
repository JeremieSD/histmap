import { describe, expect, it, vi } from 'vitest';
import { createSearchApi } from '../../src/search-api.js';
import { parseSearchIndex } from '../../src/search.js';

const ROWS = [
  { qid: 42, name: 'Tycho', title: 'Tycho (crater)', lat: -43.3, lon: -11.2, s: 1651, e: null, g: 3, i: 20 },
  { qid: 7, name: 'Apollo', title: 'Apollo', lat: 1, lon: 2, s: null, e: null, g: 0, i: 5 },
];

const ok = (body) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));

/** A fetch that never answers but rejects when its signal aborts (as the real fetch does). */
const hanging = () => vi.fn((url, { signal } = {}) => new Promise((_, reject) => {
  signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
}));

describe('createSearchApi().search', () => {
  it('maps rows to search.json tuples (title null when it equals the name)', async () => {
    const fetchFn = vi.fn(() => ok(ROWS));
    const api = createSearchApi({ base: '/api', version: 'abc', fetchFn });
    const rows = await api.search('tyc', 'moon');
    expect(rows).toEqual([
      [42, 'Tycho', 'Tycho (crater)', -43.3, -11.2, 1651, null, 3, 20],
      [7, 'Apollo', null, 1, 2, null, null, 0, 5],
    ]);
    expect(parseSearchIndex(rows)[1].title).toBe('Apollo');
  });

  it('sends q, globe, limit and v=<version>', async () => {
    const fetchFn = vi.fn(() => ok([]));
    const api = createSearchApi({ base: '/api/', version: 'v7', fetchFn });
    await api.search('Saint Denis', 'earth');
    const url = new URL(fetchFn.mock.calls[0][0], 'http://x/');
    expect(url.pathname).toBe('/api/search');
    expect(url.searchParams.get('q')).toBe('Saint Denis');
    expect(url.searchParams.get('globe')).toBe('earth');
    expect(url.searchParams.get('limit')).toBe('25');
    expect(url.searchParams.get('v')).toBe('v7');
  });

  it('a new call aborts the previous one (first promise gives null)', async () => {
    const slow = hanging();
    let n = 0;
    const fetchFn = vi.fn((url, init) => (n++ === 0 ? slow(url, init) : ok(ROWS)));
    const api = createSearchApi({ base: '/api', fetchFn, timeoutMs: 10_000 });
    const first = api.search('ty', 'moon');
    const second = api.search('tyc', 'moon');
    expect(await first).toBeNull();
    expect(await second).toHaveLength(2);
    expect(slow.mock.calls[0][1].signal.aborted).toBe(true);
  });

  it('a time out gives null', async () => {
    const api = createSearchApi({ base: '/api', fetchFn: hanging(), timeoutMs: 20 });
    expect(await api.search('tyc', 'moon')).toBeNull();
  });

  it('HTTP 500 gives null', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('{"error":"internal"}', { status: 500 })));
    const api = createSearchApi({ base: '/api', fetchFn });
    expect(await api.search('tyc', 'moon')).toBeNull();
  });

  it('a network error or a body that is not a list gives null', async () => {
    const api1 = createSearchApi({ base: '/api', fetchFn: vi.fn(() => Promise.reject(new TypeError('offline'))) });
    expect(await api1.search('tyc', 'moon')).toBeNull();
    const api2 = createSearchApi({ base: '/api', fetchFn: vi.fn(() => ok({ error: 'x' })) });
    expect(await api2.search('tyc', 'moon')).toBeNull();
  });

  it('no base gives null without a fetch', async () => {
    const fetchFn = vi.fn(() => ok(ROWS));
    const api = createSearchApi({ base: '', fetchFn });
    expect(await api.search('tyc', 'moon')).toBeNull();
    expect(await api.item(42)).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('createSearchApi().item', () => {
  const ROW = { qid: 42, name: 'Tycho', title: 'Tycho (crater)', lat: -43.3, lon: -11.2, s: 1651, e: null, g: 3, globe: 'moon' };

  it('gets one item by number or Q-number', async () => {
    const fetchFn = vi.fn(() => ok(ROW));
    const api = createSearchApi({ base: '/api', version: 'v7', fetchFn });
    expect(await api.item(42)).toEqual(ROW);
    expect(await api.item('Q42')).toEqual(ROW);
    for (const [url] of fetchFn.mock.calls) {
      const u = new URL(url, 'http://x/');
      expect(u.pathname).toBe('/api/item/Q42');
      expect(u.searchParams.get('v')).toBe('v7');
    }
  });

  it('404, 500, a bad qid or a time out give null', async () => {
    const notFound = createSearchApi({ base: '/api', fetchFn: vi.fn(() => Promise.resolve(new Response('{"error":"not found"}', { status: 404 }))) });
    expect(await notFound.item(1)).toBeNull();
    const fetchFn = vi.fn(() => ok(ROW));
    const api = createSearchApi({ base: '/api', fetchFn });
    expect(await api.item('Qx')).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
    const slow = createSearchApi({ base: '/api', fetchFn: hanging(), itemTimeoutMs: 20 });
    expect(await slow.item(42)).toBeNull();
  });

  it('waits 5000 ms by default (search waits 1500 ms)', async () => {
    vi.useFakeTimers();
    try {
      const fetchFn = hanging();
      const api = createSearchApi({ base: '/api', fetchFn });
      const item = api.item(42);
      const search = api.search('tyc', 'moon');
      const [itemSignal, searchSignal] = fetchFn.mock.calls.map((c) => c[1].signal);
      await vi.advanceTimersByTimeAsync(1499);
      expect(searchSignal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(searchSignal.aborted).toBe(true);
      expect(await search).toBeNull();
      await vi.advanceTimersByTimeAsync(4999 - 1500);
      expect(itemSignal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(itemSignal.aborted).toBe(true);
      expect(await item).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
