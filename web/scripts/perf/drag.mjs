// Drag: a 2 s drag of the end handle of the time slider inside each era (the era stays the same). Gives the
// frame rate during the drag (budget: 120 fps at 1x) and the content ready time after the release.
// Usage: [CPU=4] [ERAS=blaeu,mappa] node scripts/perf/drag.mjs <base url> [label] [runs]
import { cli, clickEra, events, frameStats, launch, ltStats, medObj, openApp, r1, resultName, save, setTo, throttle, waitSettled } from './lib.mjs';

const { base, label, runs } = cli();
// [era button, era id, slider position from, to] (anchors: 150 = -500, 300 = 500, 600 = 1500, 750 = 1800, 850 = 1900, 1000 = 2026).
const DRAGS = [
  ['antiquity', 'ptolemaic', 160, 290],
  ['middle-ages', 'mappa', 320, 590],
  ['early-modern', 'blaeu', 610, 740],
  ['19th', 'imperial', 755, 845],
  ['20th', 'pictorial', 855, 965],
  ['today', 'today', 970, 1000],
].filter((d) => !process.env.ERAS || process.env.ERAS.split(',').includes(d[1]));

async function dragIn(page, [btn, era, p0, p1]) {
  const inEra = `window.histmap.borders !== null && window.histmap.era === '${era}'`;
  let t0 = await clickEra(page, btn);
  await waitSettled(page, t0, { extra: 'window.histmap.borders !== null' });
  t0 = await setTo(page, p0);
  await waitSettled(page, t0, { extra: inEra });
  await page.waitForTimeout(500);
  const r = await page.evaluate(({ p0, p1 }) => new Promise((res) => {
    const P = window.__perf;
    const b = document.getElementById('to');
    const t0 = performance.now();
    P.startFrames();
    let inputs = 0;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 2000);
      const pos = Math.round(p0 + (p1 - p0) * k);
      if (String(pos) !== b.value) { b.value = String(pos); b.dispatchEvent(new Event('input', { bubbles: true })); inputs++; }
      if (k < 1) requestAnimationFrame(step);
      else {
        const frames = P.stopFrames();
        const t1 = performance.now();
        b.dispatchEvent(new Event('change', { bubbles: true }));
        P.startFrames();
        res({ t0, t1, frames, inputs });
      }
    };
    requestAnimationFrame(step);
  }), { p0, p1 });
  await waitSettled(page, r.t1, { extra: inEra });
  const after = await page.evaluate(() => window.__perf.stopFrames());
  const during = await events(page, r.t0, r.t1);
  const rel = await events(page, r.t1);
  const lastLoaded = rel.ev.filter((e) => e.type === 'src-loaded').pop();
  const idleEv = rel.ev.filter((e) => e.type === 'idle').pop();
  const afterUntil = after.filter((t) => t <= (lastLoaded?.t ?? Infinity));
  return {
    inputs: r.inputs,
    during: { ...frameStats(r.frames), setFilter: during.ev.filter((e) => e.type === 'setFilter').length, setData: during.ev.filter((e) => e.type === 'setData').length, longtasks: ltStats(during.longtasks) },
    release: { contentReady: r1(lastLoaded ? lastLoaded.t - r.t1 : null), idle: r1(idleEv ? idleEv.t - r.t1 : null), ...(afterUntil.length > 2 ? frameStats(afterUntil) : {}), longtasks: ltStats(rel.longtasks) },
  };
}

const out = { base, label, runs: [] };
for (let i = 0; i < runs; i++) {
  const { browser, page } = await launch(throttle());
  await openApp(page, base);
  const run = {};
  for (const d of DRAGS) {
    const x = (run[d[1]] = await dragIn(page, d));
    console.log(`run ${i} ${d[1]} fps ${x.during.fps} p95 ${x.during.p95} max ${x.during.max} lt ${x.during.longtasks.n}/${x.during.longtasks.max} | release content ${x.release.contentReady} idle ${x.release.idle}`);
  }
  out.runs.push(run);
  await browser.close();
}
out.median = medObj(out.runs);
save(resultName('drag', label), out);
for (const [k, x] of Object.entries(out.median)) console.log('median', k, `fps ${x.during.fps} p95 ${x.during.p95} max ${x.during.max} over50 ${x.during.over50} | release content ${x.release.contentReady} idle ${x.release.idle}`);
