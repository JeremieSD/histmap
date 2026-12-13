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
    expect(() => splitLarge(dist, data, { log: () => {} })).toThrow(/link.*borders/);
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

  it('200, a wrong total and a network error are each reported', async () => {
    const fetch = async (url) => {
      if (url.endsWith('a.pmtiles')) return new Response('whole', { status: 200 });
      if (url.endsWith('c.pmtiles')) return new Response('x', { status: 206, headers: { 'Content-Range': 'bytes 0-0/19' } });
      throw new Error('offline');
    };
    const r = await verifyRemote('https://x.pages.dev', [...Object.keys(sizes), 'd.pmtiles'],
      { ...sizes, 'd.pmtiles': 1 }, { fetch, log: () => {} });
    expect(r.bad.map((b) => b.key)).toEqual(['a.pmtiles', 'b/c.pmtiles', 'd.pmtiles']);
    expect(r.bad[0].reason).toMatch(/200/);
    expect(r.bad[1].reason).toMatch(/19.*20/);
    expect(r.bad[2].reason).toMatch(/offline/);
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
  const paths = () => ({ web: dir, dataDir: data, distDir: dist, outDir: out });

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
      expect(text).toMatch(/r2 bulk put histmap-data --remote/);
      expect(text).toMatch(/pages deploy dist --project-name histmap --branch main/);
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

  it('a failed remote check exits 1 and does not write the manifest', async () => {
    const run = (cmd) => (cmd === 'git' ? 'abc1234\n' : '');
    const fetch = async () => new Response('whole file', { status: 200 });
    const { lines, log } = quiet();
    expect(await main(['--yes'], { ...paths(), run, fetch, log })).toBe(1);
    expect(lines.join('\n')).toMatch(/histmap\.pages\.dev/);
    expect(existsSync(join(out, 'r2-manifest.json'))).toBe(false);
  });

  it('unknown argument: exit 2, nothing runs', async () => {
    const { log } = quiet();
    expect(await main(['--yse'], { ...paths(), run: noRun, fetch: noFetch, log })).toBe(2);
  });
});
