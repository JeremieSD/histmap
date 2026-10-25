// Shared helpers of the speed scripts: a Chromium page with the instrumentation (instrument.js), throttling,
// waits, medians and the results folder.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const INSTRUMENT = fs.readFileSync(path.join(DIR, 'instrument.js'), 'utf8');
// why: the results stay out of git; the batch gives each run its own folder
export const RESULTS = process.env.PERF_RESULTS ?? path.resolve(DIR, '../../perf-out/results');

export const ARGS = ['--use-angle=default', '--ignore-gpu-blocklist', '--enable-precise-memory-info'];

/** The throttling from the environment: CPU=4 is a 4x slower CPU, NET=20 is 20 Mbit/s with 40 ms latency. */
export const throttle = () => ({ cpuThrottle: Number(process.env.CPU ?? 1), netMbps: Number(process.env.NET ?? 0) });

/** The arguments of each script: <base url> [label] [runs]. */
export function cli(defaultRuns = 3) {
  const base = process.argv[2];
  if (!base) {
    console.error(`usage: [CPU=4] [NET=20] [TAG=x] node ${path.basename(process.argv[1])} <base url> [label] [runs]`);
    process.exit(1);
  }
  return { base, label: process.argv[3] ?? '', runs: Number(process.argv[4] ?? defaultRuns) };
}

/** File name of a result: script, label, TAG and the throttling, for example era-cpu4.json. */
export function resultName(script, label) {
  const { cpuThrottle, netMbps } = throttle();
  const parts = [script, label, process.env.TAG, cpuThrottle !== 1 && `cpu${cpuThrottle}`, netMbps && `net${netMbps}`];
  return `${parts.filter(Boolean).join('-')}.json`;
}

export async function launch({ dpr = 1, cpuThrottle = 1, netMbps = 0 } = {}) {
  const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ARGS });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: dpr });
  await context.addInitScript({ content: INSTRUMENT });
  const page = await context.newPage();
  const reqs = [];
  attachRequests(page, reqs);
  if (cpuThrottle > 1 || netMbps) {
    const cdp = await context.newCDPSession(page);
    if (cpuThrottle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
    if (netMbps) {
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: (netMbps * 1e6) / 8, uploadThroughput: 5e6 / 8 });
    }
  }
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  return { browser, context, page, reqs };
}

export function attachRequests(page, reqs) {
  page.on('requestfinished', async (req) => {
    const t = req.timing();
    let sizes = null;
    try { sizes = await req.sizes(); } catch {}
    const resp = await req.response().catch(() => null);
    reqs.push({
      url: req.url(), type: req.resourceType(), status: resp?.status(), range: req.headers().range ?? null,
      start: t.startTime, ttfb: t.responseStart, end: t.responseEnd,
      body: sizes?.responseBodySize ?? null, hdr: sizes?.responseHeadersSize ?? null,
    });
  });
  page.on('requestfailed', (req) => reqs.push({ url: req.url(), failed: req.failure()?.errorText }));
}

/** Opens the app and waits until it is ready, then 1 s more. */
export async function openApp(page, url) {
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.histmap?.ready === true, null, { timeout: 120000 });
  await page.waitForTimeout(1000);
}

/** Clicks an era button; gives the page time of the click. */
export const clickEra = (page, id) => page.evaluate((id) => {
  const t0 = performance.now();
  document.querySelector(`#eras button[data-era="${id}"]`).click();
  return t0;
}, id);

/** Moves the end handle of the time slider to a position (0-1000); gives the page time of the change. */
export const setTo = (page, pos) => page.evaluate((pos) => {
  const b = document.getElementById('to');
  const t0 = performance.now();
  b.value = String(pos);
  b.dispatchEvent(new Event('input', { bubbles: true }));
  b.dispatchEvent(new Event('change', { bubbles: true }));
  return t0;
}, pos);

/** Waits until the map is idle after the last map change (setStyle, setData, setFilter) after t0 and quiet for `quiet` ms. */
export async function waitSettled(page, t0, { quiet = 600, timeout = 60000, extra = 'true' } = {}) {
  await page.waitForFunction(({ t0, quiet, extra }) => {
    const ev = window.__perf.ev;
    let lastMut = -1, lastIdle = -1;
    for (let i = ev.length - 1; i >= 0; i--) {
      const e = ev[i];
      if (e.t < t0) break;
      if (lastIdle < 0 && e.type === 'idle') lastIdle = e.t;
      if (lastMut < 0 && (e.type === 'setStyle' || e.type === 'setData' || e.type === 'setFilter')) lastMut = e.t;
    }
    // eslint-disable-next-line no-eval
    return lastMut > 0 && lastIdle > lastMut && performance.now() - lastIdle > quiet && window.histmap.map.loaded() && eval(extra);
  }, { t0, quiet, extra }, { timeout, polling: 100 });
}

export async function events(page, t0, t1 = Infinity) {
  return page.evaluate(({ t0, t1 }) => ({
    ev: window.__perf.ev.filter((e) => e.t >= t0 && e.t <= t1),
    longtasks: window.__perf.longtasks.filter((e) => e.t >= t0 && e.t <= t1),
    loafs: window.__perf.loafs.filter((e) => e.t >= t0 && e.t <= t1),
  }), { t0, t1 });
}

export function median(xs) {
  const v = xs.filter((x) => x !== null && x !== undefined && !Number.isNaN(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** The median of each number field of a list of equal objects (nested objects too). */
export function medObj(objs) {
  const o = {};
  for (const k of Object.keys(objs[0])) {
    const vals = objs.map((x) => x?.[k]);
    if (typeof vals[0] === 'number' || vals[0] === null) o[k] = median(vals);
    else if (vals[0] && typeof vals[0] === 'object' && !Array.isArray(vals[0])) o[k] = medObj(vals);
    else o[k] = vals[0];
  }
  return o;
}

export const r1 = (x) => (x === null || x === undefined ? null : Math.round(x * 10) / 10);

export function frameStats(frames) {
  const d = [];
  for (let i = 1; i < frames.length; i++) d.push(frames[i] - frames[i - 1]);
  const s = [...d].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const span = frames[frames.length - 1] - frames[0];
  return {
    frames: d.length, fps: r1((d.length / span) * 1000), median: r1(q(0.5)), p95: r1(q(0.95)), max: r1(s[s.length - 1]),
    over20: d.filter((x) => x > 20).length, over50: d.filter((x) => x > 50).length, over100: d.filter((x) => x > 100).length,
    jankMs: r1(d.filter((x) => x > 16.7 * 1.5).reduce((a, x) => a + x - 16.7, 0)),
  };
}

export function ltStats(lts) {
  return { n: lts.length, sum: r1(lts.reduce((a, l) => a + l.dur, 0)), max: r1(Math.max(0, ...lts.map((l) => l.dur))) };
}

export function save(name, data) {
  fs.mkdirSync(RESULTS, { recursive: true });
  fs.writeFileSync(path.join(RESULTS, name), JSON.stringify(data, null, 1));
}
