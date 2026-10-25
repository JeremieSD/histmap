// Blank frames: on a year change and on two era changes, each animation frame counts the rendered features of
// the shown border layers (borders-end lines and borders-areas fills). A frame with 0 after the change is a
// blank frame; the rule is 0 blank frames. The shown layers are those above the background: a new snapshot
// loads in a source with the suffix ~n whose layers wait below the opaque background (src/border-swap.js).
// Usage: [CPU=4] [NET=20] node scripts/perf/blank.mjs <base url> [label] [runs]
import { cli, clickEra, events, launch, median, openApp, r1, resultName, save, setTo, throttle, waitSettled } from './lib.mjs';

const { base, label, runs } = cli();
const opts = throttle();

/** Starts a per-frame counter of the rendered border features (end lines, areas). */
const startPoll = (page) => page.evaluate(() => {
  const map = window.histmap.map;
  const P = (window.__blank = { frames: [] });
  const loop = () => {
    if (!window.__blank) return;
    const ids = (src) => {
      const order = map.getLayersOrder();
      const bottom = order.indexOf('background');
      return order.filter((l, i) => i > bottom && (map.getLayer(l)?.source ?? '').replace(/~\d+$/, '') === src && map.getLayoutProperty(l, 'visibility') !== 'none');
    };
    const n = (src) => { const l = ids(src); return l.length ? map.queryRenderedFeatures({ layers: l }).length : -1; };
    P.frames.push({ t: performance.now(), end: n('borders-end'), areas: n('borders-areas'), snap: window.histmap.borders?.end ?? null });
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
});
const stopPoll = (page) => page.evaluate(() => { const f = window.__blank.frames; window.__blank = null; return f; });

/** From the frames after t0: when each source went blank, for how long, and when it showed again. */
function blank(t0, frames, remakeAt) {
  const out = {};
  for (const k of ['end', 'areas']) {
    const f = frames.filter((x) => x.t >= t0);
    const i0 = f.findIndex((x) => x[k] === 0);
    if (i0 < 0) { out[k] = { blankFrames: 0, blankMs: 0, shownAt: null }; continue; }
    const i1 = f.findIndex((x, i) => i > i0 && x[k] > 0);
    out[k] = {
      blankFrom: r1(f[i0].t - t0), shownAt: i1 > 0 ? r1(f[i1].t - t0) : null,
      blankMs: i1 > 0 ? r1(f[i1].t - f[i0].t) : null, blankFrames: (i1 > 0 ? i1 : f.length) - i0,
    };
  }
  out.remakeAt = remakeAt;
  return out;
}

async function measure(page, change, waitExtra) {
  await startPoll(page);
  await page.waitForTimeout(200);
  const t0 = await change();
  await waitSettled(page, t0, { extra: waitExtra });
  const frames = await stopPoll(page);
  const { ev } = await events(page, t0);
  const added = ev.filter((e) => e.type === 'setData' && e.via === 'addSource' && /^borders-(end|areas)(~\d+)?$/.test(e.id) && e.n !== 0);
  const loaded = (id) => {
    const a = added.find((e) => e.id.replace(/~\d+$/, '') === id);
    const l = a && ev.find((e) => e.type === 'src-loaded' && e.id === a.id && e.t >= a.t0);
    return l ? r1(l.t - t0) : null;
  };
  const res = blank(t0, frames, added.length ? r1(Math.min(...added.map((e) => e.t0)) - t0) : null);
  res.loadedEnd = loaded('borders-end');
  res.loadedAreas = loaded('borders-areas');
  return res;
}

const CHANGES = ['range', 'era', 'eraMappa'];
const out = { base, label, opts, runs: [] };
for (let i = 0; i < runs; i++) {
  const { browser, page } = await launch(opts);
  await openApp(page, base);
  let t = await clickEra(page, 'early-modern');
  await waitSettled(page, t, { extra: 'window.histmap.borders !== null' });
  t = await setTo(page, 650);
  await waitSettled(page, t, { extra: 'window.histmap.borders?.end === 1600' });
  await page.waitForTimeout(800);
  const run = {};
  run.range = await measure(page, () => setTo(page, 675), 'window.histmap.borders?.end === 1650');
  await page.waitForTimeout(800);
  run.era = await measure(page, () => clickEra(page, '19th'), "window.histmap.borders !== null && window.histmap.era === 'imperial'");
  await page.waitForTimeout(800);
  run.eraMappa = await measure(page, () => clickEra(page, 'middle-ages'), "window.histmap.borders !== null && window.histmap.era === 'mappa'");
  console.log(`run ${i}`, CHANGES.map((k) => `${k} blank frames ${run[k].end.blankFrames}/${run[k].areas.blankFrames}`).join(', '));
  out.runs.push(run);
  await browser.close();
}
out.median = {};
for (const k of CHANGES) {
  out.median[k] = {};
  for (const s of ['end', 'areas']) {
    out.median[k][s] = {};
    for (const f of ['blankFrom', 'shownAt', 'blankMs', 'blankFrames']) out.median[k][s][f] = median(out.runs.map((r) => r[k][s][f]));
  }
  for (const f of ['remakeAt', 'loadedEnd', 'loadedAreas']) out.median[k][f] = median(out.runs.map((r) => r[k][f]));
}
save(resultName('blank', label), out);
console.log('median', JSON.stringify(out.median));
