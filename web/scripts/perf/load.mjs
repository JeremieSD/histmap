// Load: the start of the app to histmap.ready, cold (new browser) and warm (reload), with the request bytes and
// times per category. The budget is the NET20 cold load: at most 1500 ms (the Plan I maximum was 1569 ms).
// Usage: [NET=20] [CPU=4] [HASH=#y=1500,1650] node scripts/perf/load.mjs <base url> [label] [runs]
import { cli, events, launch, ltStats, median, r1, resultName, save, throttle } from './lib.mjs';

const { base, label, runs } = cli();
const HASH = process.env.HASH ?? '';

function category(u) {
  if (u.includes('ne2.pmtiles')) return 'ne2.pmtiles (raster)';
  if (u.includes('elevation-tiles-prod')) return 'terrarium (AWS, internet)';
  if (u.includes('provinces-lines.json')) return 'provinces-lines.json';
  if (u.includes('provinces.json')) return 'provinces.json';
  if (u.includes('states.json') || u.includes('languages.json')) return 'states/languages json';
  if (u.includes('earth.pmtiles')) return 'earth.pmtiles (markers)';
  if (u.includes('/borders/tiles/')) return 'border tiles';
  if (u.includes('.pmtiles')) return 'other pmtiles';
  if (u.includes('/borders/index.json')) return 'borders index';
  if (u.includes('/borders/')) return 'borders snapshot';
  if (u.includes('cities.json')) return 'cities.json';
  if (u.includes('globes.json') || u.includes('groups.json')) return 'globes/groups json';
  if (u.includes('tiles.openfreemap.org/fonts')) return 'OFM glyphs';
  if (u.includes('tiles.openfreemap.org/planet') && !u.includes('.pbf')) return 'OFM tilejson';
  if (u.includes('openfreemap')) return 'OFM tiles';
  if (u.includes('/fonts/')) return 'local glyph pbf';
  if (/\.woff2?/.test(u)) return 'web fonts (woff)';
  if (/\.(js|mjs|ts)(\?|$)/.test(u) || u.includes('/@vite') || u.includes('/node_modules/') || u.includes('/src/')) return 'JS/CSS modules';
  if (/\.css/.test(u)) return 'JS/CSS modules';
  return 'other';
}

async function one(cold, reuse) {
  const L = reuse ?? (await launch(throttle()));
  const { page, reqs } = L;
  reqs.length = 0;
  const t = Date.now();
  if (cold || !reuse) await page.goto(base + HASH, { waitUntil: 'commit' });
  else await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => window.histmap?.ready === true, null, { timeout: 120000, polling: 50 });
  const wall = Date.now() - t;
  await page.waitForTimeout(1500);
  const { ev, longtasks } = await events(page, 0);
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    const p = performance.getEntriesByType('paint');
    return { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, fcp: p.find((x) => x.name === 'first-contentful-paint')?.startTime };
  });
  const ready = ev.find((e) => e.type === 'ready')?.t;
  const firstStyle = ev.filter((e) => e.type === 'setStyle')[0];
  const lastStyle = ev.filter((e) => e.type === 'setStyle').pop();
  const json = ev.filter((e) => e.type === 'json').map((e) => ({ url: e.url.split('/').slice(-2).join('/'), body: r1(e.body), parse: r1(e.parse), kb: Math.round(e.bytes / 1000), t0: r1(e.t0) }));
  const sd = ev.filter((e) => e.type === 'setData').map((e) => ({ id: e.id, n: e.n, dur: r1(e.dur), t0: r1(e.t0) }));
  const meta = ev.filter((e) => e.type === 'src-metadata').map((e) => ({ id: e.id, t: r1(e.t) }));
  const bs = ev.filter((e) => e.type === 'setData' && /^borders-/.test(e.id) && e.n !== 0);
  const bMeta = ev.filter((e) => e.type === 'src-metadata' && /^borders-/.test(e.id));
  const cats = {};
  const reqStart = Math.min(...reqs.filter((x) => x.start).map((x) => x.start));
  for (const q of reqs) {
    if (q.failed) { (cats.failed ??= []).push(q.url); continue; }
    const k = (cats[category(q.url)] ??= { n: 0, bytes: 0, firstStart: Infinity, lastEnd: 0, maxDur: 0 });
    k.n++;
    k.bytes += q.body ?? 0;
    const s = q.start - reqStart;
    k.firstStart = Math.min(k.firstStart, s);
    k.lastEnd = Math.max(k.lastEnd, s + q.end);
    k.maxDur = Math.max(k.maxDur, q.end);
  }
  for (const k of Object.values(cats)) if (k.n) { k.firstStart = Math.round(k.firstStart); k.lastEnd = Math.round(k.lastEnd); k.maxDur = Math.round(k.maxDur); k.kb = Math.round(k.bytes / 1024); }
  const slowest = reqs.filter((q) => !q.failed).sort((a, b) => b.end - a.end).slice(0, 12).map((q) => ({ u: q.url.replace(/^https?:\/\/[^/]+/, '').slice(0, 90), kb: Math.round((q.body ?? 0) / 1024), ms: Math.round(q.end), status: q.status, range: q.range }));
  const res = {
    cold, wall, ready: r1(ready), nav, firstSetStyle: r1(firstStyle?.t0), lastSetStyle: r1(lastStyle?.t0), styleLayers: lastStyle?.layers,
    bSetAt: bs.length ? r1(Math.max(...bs.map((e) => e.t0))) : null, bWorkerAt: bMeta.length ? r1(Math.max(...bMeta.map((e) => e.t))) : null,
    longtasks: ltStats(longtasks.filter((l) => l.t <= (ready ?? 1e9))), json, setData: sd, meta, cats, slowest, nreq: reqs.length,
  };
  return { res, L };
}

const out = { base, label, hash: HASH, cold: [], warm: [] };
for (let i = 0; i < runs; i++) {
  const { res, L } = await one(true, null);
  out.cold.push(res);
  const { res: w } = await one(false, L);
  out.warm.push(w);
  await L.browser.close();
  console.log(`run ${i}: cold ready ${res.ready} ms (wall ${res.wall}), warm ready ${w.ready} ms (wall ${w.wall})`);
}
const med = (k, list) => median(list.map((r) => (typeof k === 'function' ? k(r) : r[k])));
out.median = {
  coldReady: med('ready', out.cold), warmReady: med('ready', out.warm), coldReadyMax: Math.max(...out.cold.map((r) => r.ready ?? 0)),
  coldBSet: med('bSetAt', out.cold), warmBSet: med('bSetAt', out.warm), coldBWorker: med('bWorkerAt', out.cold), warmBWorker: med('bWorkerAt', out.warm),
  coldLastSetStyle: med('lastSetStyle', out.cold), warmLastSetStyle: med('lastSetStyle', out.warm),
  coldFcp: med((r) => r.nav.fcp, out.cold), warmFcp: med((r) => r.nav.fcp, out.warm),
  coldLongtaskSum: med((r) => r.longtasks.sum, out.cold), warmLongtaskSum: med((r) => r.longtasks.sum, out.warm),
};
save(resultName('load', label), out);
console.log(JSON.stringify(out.median));
console.log('cold requests', JSON.stringify(out.cold[0].cats));
