// Era changes: the six era buttons in order, twice (first visit, then revisit), the hops out of and into today,
// a year change inside today (2010 -> 2024) and inside Early modern (1600 -> 1650), each split into phases.
// The budget field is contentReady: the last source loaded after the click, in ms.
// Usage: [CPU=4] [NET=20] [PAUSE=3000] [PROFILE=1] [HASH=#y=..] [TAG=x] node scripts/perf/era.mjs <base url> [label] [runs]
import { cli, clickEra, events, launch, ltStats, medObj, openApp, r1, resultName, save, setTo, throttle, waitSettled } from './lib.mjs';

const { base, label, runs } = cli();
const opts = { dpr: Number(process.env.DPR ?? 1), ...throttle() };
const PROFILE = process.env.PROFILE === '1';
const HASH = process.env.HASH ?? '';
// why: a person looks at the map before the next click; the prefetch of the other eras runs in that time
const PAUSE = Number(process.env.PAUSE ?? 0);

const SEQ = ['antiquity', 'middle-ages', 'early-modern', '19th', '20th', 'today'];

/** Splits the events after t0 of one change into phases. */
function split(t0, ev, longtasks, loafs) {
  const first = (type, f = () => true) => ev.find((e) => e.type === type && f(e));
  const last = (type, f = () => true) => [...ev].reverse().find((e) => e.type === type && f(e));
  const deb = first('debounce-fire');
  const ss = first('setStyle');
  const settleStart = deb?.t ?? t0;
  const decodes = ev.filter((e) => e.type === 'decode');
  const gids = ev.filter((e) => e.type === 'getImageData');
  const draws = ev.filter((e) => e.type === 'drawImage');
  const bJson = ev.filter((e) => e.type === 'json' && e.url.includes('/borders/') && !e.url.includes('index'));
  const bFetch = ev.filter((e) => e.type === 'fetch' && e.url.includes('/borders/') && !e.url.includes('index'));
  const isB = (e) => /^borders-/.test(e.id);
  const bSets = ev.filter((e) => e.type === 'setData' && isB(e) && e.n !== 0);
  const sdEnd = bSets.length ? bSets.reduce((a, b) => (b.t0 > a.t0 ? b : a)) : undefined; // last non-empty border source
  const sdFirst = bSets.length ? bSets.reduce((a, b) => (b.t0 < a.t0 ? b : a)) : undefined;
  const metaEnd = sdEnd && [...ev].reverse().find((e) => e.type === 'src-metadata' && /^borders-/.test(e.id) && e.t >= sdFirst.t0);
  const loadedEnd = sdEnd && last('src-loaded', (e) => /^borders-/.test(e.id) && e.t >= sdFirst.t0);
  const sdDraw = last('setData', (e) => e.id === 'drawings');
  const sdCity = last('setData', (e) => e.id === 'cities');
  const metaCity = sdCity && first('src-metadata', (e) => e.id === 'cities' && e.t >= sdCity.t0);
  const loadedCity = sdCity && last('src-loaded', (e) => e.id === 'cities' && e.t >= sdCity.t0);
  const filters = ev.filter((e) => e.type === 'setFilter');
  const labelF = filters.filter((e) => e.id === 'items-labels');
  const lastFilter = filters[filters.length - 1];
  const itemsLoaded = lastFilter && last('src-loaded', (e) => e.id === 'items' && e.t >= lastFilter.t0);
  const idle = last('idle');
  const loadedAll = ev.filter((e) => e.type === 'src-loaded');
  const contentReady = loadedAll.length ? loadedAll[loadedAll.length - 1].t - t0 : null;
  const end = idle?.t ?? ev[ev.length - 1]?.t;
  const lts = longtasks.filter((l) => l.t >= t0 && l.t <= end);
  const topLoaf = loafs.filter((l) => l.t >= t0 && l.t <= end).sort((a, b) => b.dur - a.dur).slice(0, 4);
  return {
    total: r1(end - t0),
    contentReady: r1(contentReady),
    debounce: r1(deb ? deb.t - t0 : 0),
    compose: ss ? r1(ss.t0 - settleStart) : null,
    raster: { n: decodes.length, decodeSum: r1(decodes.reduce((a, e) => a + e.dur, 0)), drawSum: r1(draws.reduce((a, e) => a + e.dur, 0)), getImageDataSum: r1(gids.reduce((a, e) => a + e.dur, 0)), mpx: r1(gids.reduce((a, e) => a + e.px, 0) / 1e6) },
    setStyle: ss ? r1(ss.dur) : null,
    borderFetch: bFetch.length ? r1(Math.max(...bFetch.map((e) => e.t0 + e.dur)) - Math.min(...bFetch.map((e) => e.t0))) : 0,
    borderBodyParse: bJson.map((e) => ({ f: e.url.split('/').pop(), kb: Math.round(e.bytes / 1000), body: r1(e.body), parse: r1(e.parse) })),
    borderSetDataAt: sdEnd ? r1(sdEnd.t0 - t0) : null,
    borderBytes: bJson.reduce((a, e) => a + e.bytes, 0),
    borderSetDataSync: sdEnd ? r1(sdEnd.dur) : null,
    borderWorker: metaEnd ? r1(metaEnd.t - sdFirst.t0) : null,
    borderTilesLoaded: loadedEnd ? r1(loadedEnd.t - sdFirst.t0) : null,
    borderSets: bSets.length,
    borderFeatures: bSets.reduce((a, e) => a + (e.n ?? 0), 0),
    drawingsSetData: sdDraw ? r1(sdDraw.dur) : null,
    citiesSetDataSync: sdCity ? r1(sdCity.dur) : null,
    citiesWorker: metaCity ? r1(metaCity.t - sdCity.t0) : null,
    citiesTilesLoaded: loadedCity ? r1(loadedCity.t - sdCity.t0) : null,
    filters: { n: filters.length, labelN: labelF.length, labelLen: labelF.length ? labelF[labelF.length - 1].len : null, syncSum: r1(filters.reduce((a, e) => a + e.dur, 0)) },
    itemsReloaded: itemsLoaded ? r1(itemsLoaded.t - lastFilter.t0) : null,
    idleAfterLastBorderLoaded: loadedEnd && idle ? r1(idle.t - loadedEnd.t) : null,
    longtasks: ltStats(lts),
    topLoaf: topLoaf.map((l) => ({ at: r1(l.t - t0), dur: r1(l.dur), block: r1(l.block), scripts: l.scripts })),
  };
}

async function profileStart(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  return cdp;
}
async function profileStop(cdp) {
  const { profile } = await cdp.send('Profiler.stop');
  const dt = {};
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  for (let i = 0; i < profile.samples.length; i++) {
    const n = byId.get(profile.samples[i]);
    const k = `${n.callFrame.functionName || '(anon)'} @ ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`;
    dt[k] = (dt[k] ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000;
  }
  return Object.entries(dt).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => [k, r1(v)]);
}

/** One change: waits for the map to settle with `extra` true, then splits the events into phases. */
async function change(page, act, extra) {
  const t0 = await act();
  await waitSettled(page, t0, { extra });
  const { ev, longtasks, loafs } = await events(page, t0);
  return split(t0, ev, longtasks, loafs);
}
const shown = 'window.histmap.borders !== null';
const endYear = (y) => `window.histmap.borders?.end === ${y}`;

const out = { base, label, opts, runs: [] };
for (let i = 0; i < runs; i++) {
  const { browser, page } = await launch(opts);
  await openApp(page, base + HASH);
  const run = { first: {}, revisit: {}, hop: {}, trange: {}, range: {}, profiles: {} };
  for (const pass of ['first', 'revisit']) {
    for (const id of SEQ) {
      const cdp = PROFILE && i === 0 && pass === 'first' && (id === 'early-modern' || id === 'middle-ages') ? await profileStart(page) : null;
      if (PAUSE) await page.waitForTimeout(PAUSE);
      run[pass][id] = await change(page, () => clickEra(page, id), shown);
      if (cdp) run.profiles[id] = await profileStop(cdp);
      console.log(`run ${i} ${pass} ${id}: content ${run[pass][id].contentReady} / total ${run[pass][id].total} ms`);
    }
  }
  // Out of today and back (the revisit pass ends in today).
  for (const [k, id] of [['today->20th', '20th'], ['20th->today', 'today'], ['today->antiquity', 'antiquity'], ['antiquity->today', 'today']]) {
    if (PAUSE) await page.waitForTimeout(PAUSE);
    run.hop[k] = await change(page, () => clickEra(page, id), shown);
    console.log(`run ${i} ${k}: content ${run.hop[k].contentReady} / total ${run.hop[k].total} ms`);
  }
  // A year change inside today: to = 2010 (position 981), then 2024 (998), then back to 2010.
  await change(page, () => setTo(page, 981), endYear(2010));
  await page.waitForTimeout(500);
  run.trange['2010->2024'] = await change(page, () => setTo(page, 998), endYear(2024));
  await page.waitForTimeout(500);
  run.trange['2024->2010 (cached file)'] = await change(page, () => setTo(page, 981), endYear(2010));
  console.log(`run ${i} today range: ${run.trange['2010->2024'].contentReady} / ${run.trange['2024->2010 (cached file)'].contentReady} ms`);
  // The budget's year change, inside Early modern: to = 1600 (position 650), then 1650 (675), then back to 1600.
  await change(page, () => clickEra(page, 'early-modern'), shown);
  await change(page, () => setTo(page, 650), endYear(1600));
  await page.waitForTimeout(500);
  const cdp = PROFILE && i === 0 ? await profileStart(page) : null;
  run.range['1600->1650'] = await change(page, () => setTo(page, 675), endYear(1650));
  if (cdp) run.profiles.range = await profileStop(cdp);
  await page.waitForTimeout(500);
  run.range['1650->1600 (cached file)'] = await change(page, () => setTo(page, 650), endYear(1600));
  console.log(`run ${i} range: ${run.range['1600->1650'].contentReady} / ${run.range['1650->1600 (cached file)'].contentReady} ms`);
  out.runs.push(run);
  await browser.close();
}

out.median = {};
for (const g of ['first', 'revisit', 'hop', 'trange', 'range']) {
  out.median[g] = {};
  for (const k of Object.keys(out.runs[0][g])) out.median[g][k] = medObj(out.runs.map((r) => r[g][k]));
}
save(resultName('era', label), out);
const brief = (s) => ({
  ready: s.contentReady, total: s.total, deb: s.debounce, compose: s.compose, rasterN: s.raster.n, setStyle: s.setStyle, bSetAt: s.borderSetDataAt,
  bWorker: s.borderWorker, bTiles: s.borderTilesLoaded, citW: s.citiesWorker, filt: s.filters.n, items: s.itemsReloaded, lt: `${s.longtasks.n}/${s.longtasks.sum}/${s.longtasks.max}`,
});
for (const g of ['first', 'revisit', 'range', 'hop', 'trange']) for (const k of Object.keys(out.median[g])) console.log(g, k, JSON.stringify(brief(out.median[g][k])));
