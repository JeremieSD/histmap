import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  PAGES_MAX_FILE, R2_MAX_PUT, checkLimits, checkR2Sizes, main, r2Plan, splitLarge, verifyRemote,
} from '../../scripts/deploy/deploy.mjs';

let dir;
const put = (root, rel, text = 'x') => {
  const file = join(root, ...rel.split('/'));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
};
const R2 = ['earth.pmtiles', 'moon.pmtiles', 'basemaps/moon.pmtiles', 'terrain/ne2.pmtiles',
  'borders/tiles/-109.lines.pmtiles'];
const STATIC = ['globes.json', 'cities.json', 'borders/index.json', 'borders/-109.areas.json'];

let data;
let dist;
let out;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'histmap-deploy-'));
  data = join(dir, 'public', 'data');
  dist = join(dir, 'dist');
  out = join(dir, 'deploy-out');
  for (const f of [...R2, ...STATIC]) {
    put(data, f, `data ${f}`);
    put(dist, `data/${f}`, `data ${f}`);
  }
  put(dist, 'index.html', '<html>');
  put(dist, 'assets/app.js', 'js');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const quiet = () => {
  const lines = [];
  return { lines, log: (s) => lines.push(String(s)) };
};
const noRun = () => {
  throw new Error('child process in dry run');
};
const noFetch = () => {
  throw new Error('network in dry run');
};

describe('splitLarge', () => {
  it('removes exactly the R2 files from dist/data and keeps the rest', () => {
    const { removed } = splitLarge(dist, data, { log: () => {} });
    expect(removed).toEqual([...R2].sort());
    for (const f of R2) expect(existsSync(join(dist, 'data', ...f.split('/')))).toBe(false);
    for (const f of STATIC) expect(existsSync(join(dist, 'data', ...f.split('/')))).toBe(true);
    expect(existsSync(join(dist, 'index.html'))).toBe(true);
    // the source data is untouched
    for (const f of R2) expect(existsSync(join(data, ...f.split('/')))).toBe(true);
  });

  it('dry run lists the files and removes nothing', () => {
    const { removed } = splitLarge(dist, data, { dryRun: true, log: () => {} });
    expect(removed).toEqual([...R2].sort());
    for (const f of R2) expect(existsSync(join(dist, 'data', ...f.split('/')))).toBe(true);
  });

  it('refuses when dist/data (or a folder under it) is a link, and deletes nothing', () => {
    const real = join(dir, 'elsewhere');
    put(real, 'tiles/-109.lines.pmtiles');
    rmSync(join(dist, 'data', 'borders', 'tiles'), { recursive: true });
    symlinkSync(join(real, 'tiles'), join(dist, 'data', 'borders', 'tiles'), 'junction');
    expect(() => splitLarge(dist, data, { log: () => {} })).toThrow(/link.*borders.*Remove the link in dist\/data.*build again/);
    expect(existsSync(join(real, 'tiles', '-109.lines.pmtiles'))).toBe(true);
    expect(existsSync(join(dist, 'data', 'earth.pmtiles'))).toBe(true);

    rmSync(join(dist, 'data'), { recursive: true });
    symlinkSync(data, join(dist, 'data'), 'junction');
    expect(() => splitLarge(dist, data, { log: () => {} })).toThrow(/link/);
    expect(existsSync(join(data, 'earth.pmtiles'))).toBe(true);
  });
});

describe('checkLimits', () => {
  it('passes at 25 MiB and fails one byte above with the path', () => {
    const big = put(dist, 'data/big.bin');
    truncateSync(big, PAGES_MAX_FILE);
    expect(PAGES_MAX_FILE).toBe(26_214_400);
    const ok = checkLimits(dist, { log: () => {} });
    expect(ok.largest).toEqual({ path: 'data/big.bin', size: 26_214_400 });
    truncateSync(big, PAGES_MAX_FILE + 1);
    expect(() => checkLimits(dist, { log: () => {} })).toThrow(/data\/big\.bin.*26214401/);
  });

  it('skips the excluded R2 paths (dry run: not yet removed)', () => {
    truncateSync(join(dist, 'data', 'earth.pmtiles'), PAGES_MAX_FILE + 1);
    expect(() => checkLimits(dist, { log: () => {} })).toThrow(/earth\.pmtiles/);
    const r = checkLimits(dist, { exclude: R2.map((k) => `data/${k}`), log: () => {} });
    expect(r.files).toBe(STATIC.length + 2);
  });

  it('fails above 20,000 files', () => {
    expect(() => checkLimits(dist, { maxFiles: 10, log: () => {} })).toThrow(/11 files.*10/);
  });

  it('fails above 100 _routes.json rules', () => {
    const include = Array.from({ length: 101 }, (_, i) => `/data/g${i}.pmtiles`);
    expect(() => checkLimits(dist, { routes: { version: 1, include, exclude: [] }, log: () => {} }))
      .toThrow(/101 rules/);
    expect(checkLimits(dist, { routes: { version: 1, include: include.slice(1), exclude: [] }, log: () => {} }).rules)
      .toBe(100);
  });
});

describe('checkR2Sizes', () => {
  it('fails on a file above the wrangler upload limit, before any upload', () => {
    expect(R2_MAX_PUT).toBe(314_572_800);
    expect(() => checkR2Sizes({ 'earth.pmtiles': { size: R2_MAX_PUT } })).not.toThrow();
    expect(() => checkR2Sizes({ 'earth.pmtiles': { size: R2_MAX_PUT + 1 } })).toThrow(/earth\.pmtiles.*314572801/);
  });
});

describe('r2Plan', () => {
  it('new and changed files upload; same size and md5 skip', async () => {
    const first = await r2Plan(data, R2, {});
    expect(first.changed).toEqual(R2);
    const again = await r2Plan(data, R2, first.current);
    expect(again.changed).toEqual([]);
    put(data, 'moon.pmtiles', 'data moon.pmtiles');  // same size, other bytes
    writeFileSync(join(data, 'moon.pmtiles'), 'data m00n.pmtiles');
    const third = await r2Plan(data, R2, first.current);
    expect(third.changed).toEqual(['moon.pmtiles']);
    expect(third.current['moon.pmtiles'].size).toBe(17);
  });

  it('lists manifest keys that are gone from the data (not deleted)', async () => {
    const { current } = await r2Plan(data, R2, {});
    const r = await r2Plan(data, R2, { ...current, 'old.pmtiles': { size: 1, md5: 'x' } });
    expect(r.gone).toEqual(['old.pmtiles']);
  });
});

describe('verifyRemote', () => {
  const sizes = { 'a.pmtiles': 10, 'b/c.pmtiles': 20 };
  it('206 with the right total passes; one Range request per key', async () => {
    const seen = [];
    const fetch = async (url, init) => {
      seen.push([url, init.headers.Range]);
      const key = url.split('/data/')[1];
      return new Response('x', { status: 206, headers: { 'Content-Range': `bytes 0-0/${sizes[key]}` } });
    };
    const r = await verifyRemote('https://example.pages.dev/', Object.keys(sizes), sizes, { fetch, log: () => {} });
    expect(r.bad).toEqual([]);
    expect(seen.sort()).toEqual([
      ['https://example.pages.dev/data/a.pmtiles', 'bytes=0-0'],
      ['https://example.pages.dev/data/b/c.pmtiles', 'bytes=0-0'],
    ]);
  });

  it('a body whose cancel() fails does not fail the check', async () => {
    const fetch = async (url) => {
      const key = url.split('/data/')[1];
      const res = new Response('x', { status: 206, headers: { 'Content-Range': `bytes 0-0/${sizes[key]}` } });
      Object.defineProperty(res, 'body', { value: { cancel: () => Promise.reject(new TypeError('locked')) } });
      return res;
    };
    const r = await verifyRemote('https://example.pages.dev', Object.keys(sizes), sizes, { fetch, log: () => {}, sleep: async () => {} });
    expect(r.bad).toEqual([]);
    expect(r.ok.sort()).toEqual(Object.keys(sizes).sort());
  });

  it('200, a wrong total and a network error are each reported', async () => {
    const fetch = async (url) => {
      if (url.endsWith('a.pmtiles')) return new Response('whole', { status: 200 });
      if (url.endsWith('c.pmtiles')) return new Response('x', { status: 206, headers: { 'Content-Range': 'bytes 0-0/19' } });
      throw new Error('offline');
    };
    const r = await verifyRemote('https://x.pages.dev', [...Object.keys(sizes), 'd.pmtiles'],
      { ...sizes, 'd.pmtiles': 1 }, { fetch, log: () => {}, sleep: async () => {} });
    expect(r.bad.map((b) => b.key)).toEqual(['a.pmtiles', 'b/c.pmtiles', 'd.pmtiles']);
    expect(r.bad[0].reason).toMatch(/200/);
    expect(r.bad[1].reason).toMatch(/19.*20/);
    expect(r.bad[2].reason).toMatch(/offline.*after 3 tries/);
    expect(r.ok).toEqual([]);
  });

  const fast = { log: () => {}, sleep: async () => {} };
  const ok206 = () => new Response('x', { status: 206, headers: { 'Content-Range': 'bytes 0-0/10' } });

  it('a network error twice, then 206: passes after 3 tries with 1 s and 3 s waits; a time-out signal is sent', async () => {
    let n = 0;
    const waits = [];
    const fetch = async (url, init) => {
      expect(init.signal).toBeInstanceOf(AbortSignal);
      if (++n <= 2) throw new TypeError('fetch failed');
      return ok206();
    };
    const r = await verifyRemote('https://x.pages.dev', ['a.pmtiles'], { 'a.pmtiles': 10 },
      { fetch, log: () => {}, sleep: async (ms) => waits.push(ms) });
    expect(r).toEqual({ ok: ['a.pmtiles'], bad: [] });
    expect(n).toBe(3);
    expect(waits).toEqual([1000, 3000]);
  });

  it('always 503: fails after 3 tries; 404 is also tried again', async () => {
    for (const status of [503, 404]) {
      let n = 0;
      const fetch = async () => {
        n++;
        return new Response('', { status });
      };
      const r = await verifyRemote('https://x.pages.dev', ['a.pmtiles'], { 'a.pmtiles': 10 }, { fetch, ...fast });
      expect(n).toBe(3);
      expect(r.ok).toEqual([]);
      expect(r.bad[0].reason).toMatch(new RegExp(`status ${status}.*after 3 tries`));
    }
  });

  it('a time-out (AbortError) is tried again and reported as a time-out', async () => {
    let n = 0;
    const fetch = async () => {
      n++;
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    };
    const r = await verifyRemote('https://x.pages.dev', ['a.pmtiles'], { 'a.pmtiles': 10 }, { fetch, ...fast });
    expect(n).toBe(3);
    expect(r.bad[0].reason).toMatch(/time-out.*after 3 tries/);
    let m = 0;
    const abort = async () => {
      if (++m === 1) throw new DOMException('aborted', 'AbortError');
      return ok206();
    };
    expect((await verifyRemote('https://x.pages.dev', ['a.pmtiles'], { 'a.pmtiles': 10 }, { fetch: abort, ...fast })).ok)
      .toEqual(['a.pmtiles']);
  });

  it('200 and a wrong total fail at once, with no second try', async () => {
    for (const res of [() => new Response('whole', { status: 200 }),
      () => new Response('x', { status: 206, headers: { 'Content-Range': 'bytes 0-0/9' } })]) {
      let n = 0;
      const fetch = async () => {
        n++;
        return res();
      };
      const r = await verifyRemote('https://x.pages.dev', ['a.pmtiles'], { 'a.pmtiles': 10 }, { fetch, ...fast });
      expect(n).toBe(1);
      expect(r.bad.length).toBe(1);
    }
  });

  it('never more than 8 requests at once', async () => {
    const keys = Array.from({ length: 40 }, (_, i) => `k${i}.pmtiles`);
    let now = 0;
    let max = 0;
    const fetch = async () => {
      now++;
      max = Math.max(max, now);
      await new Promise((r) => setTimeout(r, 2));
      now--;
      return new Response('x', { status: 206, headers: { 'Content-Range': 'bytes 0-0/5' } });
    };
    const r = await verifyRemote('https://x.pages.dev', keys, Object.fromEntries(keys.map((k) => [k, 5])), { fetch, log: () => {} });
    expect(r.bad).toEqual([]);
    expect(max).toBe(8);
  });
});

describe('main', () => {
  const paths = () => ({ web: dir, dataDir: data, distDir: dist, outDir: out, sleep: async () => {} });

  it('dry run (default and --dry-run): no child process, no network, nothing changed, 4 steps in order', async () => {
    for (const argv of [[], ['--dry-run'], ['--dry-run', '--yes']]) {
      const { lines, log } = quiet();
      const code = await main(argv, { ...paths(), run: noRun, fetch: noFetch, log });
      expect(code).toBe(0);
      const text = lines.join('\n');
      const at = ['build', 'splitLarge', 'uploadChanged', 'deployPages'].map((s) => text.indexOf(`== ${s}`));
      expect(at.every((i) => i >= 0)).toBe(true);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
      expect(text).toMatch(/vite.* build --mode data/);
      expect(text).toMatch(/\$ node \S*wrangler\.js r2 bulk put histmap-data --remote --filename deploy-out\/r2-upload\.json/);
      expect(text).toMatch(/\$ node \S*wrangler\.js pages deploy dist --project-name histmap --branch main/);
      expect(text).toMatch(/DRY RUN/);
      for (const f of R2) expect(existsSync(join(dist, 'data', ...f.split('/')))).toBe(true);
      expect(existsSync(join(dist, '_routes.json'))).toBe(false);
      expect(existsSync(out)).toBe(false);
    }
  });

  it('--yes runs build, upload, deploy in order, verifies, then writes the manifest', async () => {
    const calls = [];
    const run = (cmd, args, opts = {}) => {
      calls.push([cmd, ...args].join(' '));
      if (cmd === 'git') return 'abc1234\n';
      if (args.includes('bulk')) {
        const list = JSON.parse(readFileSync(args[args.indexOf('--filename') + 1], 'utf8'));
        expect(list.map((e) => e.key)).toEqual([...R2].sort());
        for (const e of list) expect(existsSync(e.file)).toBe(true);
      }
      if (args.includes('build')) expect(opts.env).toMatchObject({ VITE_SEARCH_API: '/api', VITE_DATA_VERSION: 'abc1234' });
      return '';
    };
    const sizes = Object.fromEntries(R2.map((k) => [k, `data ${k}`.length]));
    const fetch = async (url) => {
      const key = url.split('/data/')[1];
      return new Response('x', { status: 206, headers: { 'Content-Range': `bytes 0-0/${sizes[key]}` } });
    };
    const { log } = quiet();
    expect(await main(['--yes', '--site', 'https://t.pages.dev'], { ...paths(), run, fetch, log })).toBe(0);
    expect(calls.map((c) => c.split(' ').find((w) => ['rev-parse', 'build', 'bulk', 'deploy'].includes(w))))
      .toEqual(['rev-parse', 'build', 'bulk', 'deploy']);
    for (const f of R2) expect(existsSync(join(dist, 'data', ...f.split('/')))).toBe(false);
    expect(JSON.parse(readFileSync(join(dist, '_routes.json'), 'utf8')).include).toContain('/data/earth.pmtiles');
    const manifest = JSON.parse(readFileSync(join(out, 'r2-manifest.json'), 'utf8'));
    expect(Object.keys(manifest).sort()).toEqual([...R2].sort());

    // Second run: nothing changed, so no bulk put.
    for (const f of R2) put(dist, `data/${f}`, `data ${f}`);
    calls.length = 0;
    expect(await main(['--yes', '--site', 'https://t.pages.dev'], { ...paths(), run, fetch, log })).toBe(0);
    expect(calls.some((c) => c.includes(' bulk '))).toBe(false);
  });

  const sizeOf = (k) => `data ${k}`.length;
  const good = (url) => {
    const key = url.split('/data/')[1];
    return new Response('x', { status: 206, headers: { 'Content-Range': `bytes 0-0/${sizeOf(key)}` } });
  };

  it('every file fails the check: exit 1, says Pages is live, binding hint, empty manifest', async () => {
    const run = (cmd) => (cmd === 'git' ? 'abc1234\n' : '');
    const fetch = async () => new Response('whole file', { status: 200 });
    const { lines, log } = quiet();
    expect(await main(['--yes'], { ...paths(), run, fetch, log })).toBe(1);
    const text = lines.join('\n');
    expect(text).toMatch(/histmap-1nn\.pages\.dev/);
    expect(text).toMatch(/Pages is already deployed; the site is live and these R2 files failed the check: .*earth\.pmtiles.*\(5 files\)\. Fix and run again now\./);
    expect(text).toMatch(/DATA \(R2\) or DB \(D1\) binding/);
    expect(text).toMatch(/database_id.*bucket_name.*web\/wrangler\.toml/);
    expect(text).not.toMatch(/Settings, Bindings/);
    expect(JSON.parse(readFileSync(join(out, 'r2-manifest.json'), 'utf8'))).toEqual({});
  });

  it('some files fail: the manifest keeps the verified keys; the next run uploads only the failed ones', async () => {
    const bulk = [];
    const run = (cmd, args) => {
      if (cmd === 'git') return 'abc1234\n';
      if (args.includes('bulk')) bulk.push(JSON.parse(readFileSync(args[args.indexOf('--filename') + 1], 'utf8')).map((e) => e.key));
      return '';
    };
    const fetch = async (url) => (url.endsWith('/data/moon.pmtiles') ? new Response('whole', { status: 200 }) : good(url));
    const { lines, log } = quiet();
    expect(await main(['--yes'], { ...paths(), run, fetch, log })).toBe(1);
    expect(lines.join('\n')).toMatch(/failed the check: moon\.pmtiles \(1 files\)/);
    expect(lines.join('\n')).not.toMatch(/binding/);
    const manifest = JSON.parse(readFileSync(join(out, 'r2-manifest.json'), 'utf8'));
    expect(Object.keys(manifest).sort()).toEqual(R2.filter((k) => k !== 'moon.pmtiles').sort());

    for (const f of R2) put(dist, `data/${f}`, `data ${f}`);
    expect(await main(['--yes'], { ...paths(), run, fetch: good, log })).toBe(0);
    expect(bulk).toEqual([[...R2].sort(), ['moon.pmtiles']]);
    expect(Object.keys(JSON.parse(readFileSync(join(out, 'r2-manifest.json'), 'utf8'))).sort()).toEqual([...R2].sort());
  });

  it('an all-fail run keeps the manifest entries of untouched keys; the next run uploads only the failed ones', async () => {
    const bulk = [];
    const run = (cmd, args) => {
      if (cmd === 'git') return 'abc1234\n';
      if (args.includes('bulk')) bulk.push(JSON.parse(readFileSync(args[args.indexOf('--filename') + 1], 'utf8')).map((e) => e.key));
      return '';
    };
    const { log } = quiet();
    const sizeNow = (k) => readFileSync(join(data, ...k.split('/'))).length;
    const goodNow = (url) => {
      const key = url.split('/data/')[1];
      return new Response('x', { status: 206, headers: { 'Content-Range': `bytes 0-0/${sizeNow(key)}` } });
    };
    expect(await main(['--yes'], { ...paths(), run, fetch: goodNow, log })).toBe(0);
    const first = JSON.parse(readFileSync(join(out, 'r2-manifest.json'), 'utf8'));
    expect(Object.keys(first).sort()).toEqual([...R2].sort());

    // Two files change; every check fails (say a missing binding).
    const changed = ['earth.pmtiles', 'terrain/ne2.pmtiles'];
    for (const f of changed) put(data, f, `new data ${f}`);
    for (const f of R2) put(dist, `data/${f}`, `data ${f}`);
    expect(await main(['--yes'], { ...paths(), run, fetch: async () => new Response('x', { status: 500 }), log })).toBe(1);
    const second = JSON.parse(readFileSync(join(out, 'r2-manifest.json'), 'utf8'));
    const untouched = R2.filter((k) => !changed.includes(k));
    expect(Object.keys(second).sort()).toEqual([...untouched].sort());
    for (const k of untouched) expect(second[k]).toEqual(first[k]);

    for (const f of R2) put(dist, `data/${f}`, `data ${f}`);
    expect(await main(['--yes'], { ...paths(), run, fetch: goodNow, log })).toBe(0);
    expect(bulk).toEqual([[...R2].sort(), [...changed].sort(), [...changed].sort()]);
    expect(Object.keys(JSON.parse(readFileSync(join(out, 'r2-manifest.json'), 'utf8'))).sort()).toEqual([...R2].sort());
  });

  it('waits 10 s after the Pages deploy before the first check', async () => {
    const events = [];
    const run = (cmd, args) => {
      if (cmd === 'git') return 'abc1234\n';
      if (args.includes('pages')) events.push('deploy');
      return '';
    };
    const fetch = async (url) => {
      events.push('fetch');
      return good(url);
    };
    const sleep = async (ms) => events.push(`sleep ${ms}`);
    const { lines, log } = quiet();
    expect(await main(['--yes'], { ...paths(), run, fetch, log, sleep })).toBe(0);
    expect(events.slice(0, 3)).toEqual(['deploy', 'sleep 10000', 'fetch']);
    expect(events.filter((e) => e.startsWith('sleep'))).toEqual(['sleep 10000']);
    expect(lines.join('\n')).toMatch(/waiting 10 s/);
  });

  it('pages deploy fails after the upload: exit 1, no manifest, says the files are not verified', async () => {
    const run = (cmd, args) => {
      if (cmd === 'git') return 'abc1234\n';
      if (args.includes('pages')) throw new Error('pages deploy failed (exit 1)');
      return '';
    };
    const { lines, log } = quiet();
    expect(await main(['--yes'], { ...paths(), run, fetch: noFetch, log })).toBe(1);
    expect(lines.join('\n')).toMatch(/R2 upload ran, but Pages was not deployed.*manifest is not written/);
    expect(existsSync(join(out, 'r2-manifest.json'))).toBe(false);
  });

  it('unknown argument: exit 2, nothing runs', async () => {
    const { log } = quiet();
    expect(await main(['--yse'], { ...paths(), run: noRun, fetch: noFetch, log })).toBe(2);
  });
});
