// Init script of the speed scripts, injected before the page loads: logs map, fetch, image and long-task
// events to window.__perf (ev, longtasks, loafs) and records animation frames on request.
(() => {
  const P = (window.__perf = { ev: [], frames: null, longtasks: [], loafs: [] });
  const now = () => performance.now();
  const log = (type, extra) => P.ev.push({ t: now(), type, ...extra });
  P.log = log;

  // fetch: start, headers, body parse.
  const ofetch = window.fetch;
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : input.url ?? String(input);
    const t0 = now();
    const res = await ofetch.call(this, input, init);
    log('fetch', { url, t0, dur: now() - t0, status: res.status });
    return res;
  };
  const ojson = Response.prototype.json;
  Response.prototype.json = async function () {
    const t0 = now();
    const text = await this.text();
    const t1 = now();
    const v = JSON.parse(text);
    log('json', { url: this.url, t0, body: t1 - t0, parse: now() - t1, bytes: text.length });
    return v;
  };

  // Image decode and getImageData (era image rasterising).
  const odecode = HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode = async function () {
    const t0 = now();
    try { return await odecode.call(this); } finally { log('decode', { t0, dur: now() - t0 }); }
  };
  const ogid = CanvasRenderingContext2D.prototype.getImageData;
  CanvasRenderingContext2D.prototype.getImageData = function (...a) {
    const t0 = now();
    const r = ogid.apply(this, a);
    log('getImageData', { t0, dur: now() - t0, px: a[2] * a[3] });
    return r;
  };
  const odraw = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (...a) {
    const t0 = now();
    const r = odraw.apply(this, a);
    log('drawImage', { t0, dur: now() - t0 });
    return r;
  };

  // The 250 ms debounce of settleSoon.
  const ost = window.setTimeout;
  window.setTimeout = function (fn, ms, ...rest) {
    if (ms === 250 && typeof fn === 'function') {
      const f = fn;
      fn = function (...x) { log('debounce-fire'); return f.apply(this, x); };
    }
    return ost.call(this, fn, ms, ...rest);
  };

  const wrapSync = (obj, name, type, info) => {
    const o = obj[name];
    obj[name] = function (...a) {
      const t0 = now();
      const r = o.apply(this, a);
      log(type, { t0, dur: now() - t0, ...(info ? info.apply(this, a) : {}) });
      return r;
    };
  };

  function patchMap(map) {
    wrapSync(map, 'setStyle', 'setStyle', (s, o) => ({ diff: o?.diff, layers: s?.layers?.length }));
    wrapSync(map, 'setFilter', 'setFilter', (id, f) => ({ id, len: JSON.stringify(f ?? null).length }));
    wrapSync(map, 'setGlobalStateProperty', 'setGlobal', (k) => ({ key: k }));
    wrapSync(map, 'addImage', 'addImage', (id) => ({ id }));
    const ogs = map.getSource;
    map.getSource = function (id) {
      const s = ogs.call(this, id);
      if (s && typeof s.setData === 'function' && !s.__w) {
        s.__w = true;
        const osd = s.setData;
        s.setData = function (data, ...rest) {
          const t0 = now();
          const r = osd.call(this, data, ...rest);
          log('setData', { id, t0, dur: now() - t0, n: data?.features?.length });
          return r;
        };
      }
      if (s && !s.__wt) {
        s.__wt = true;
        for (const m of ['setUrl', 'setTiles']) {
          if (typeof s[m] !== 'function') continue;
          const o = s[m];
          s[m] = function (v, ...rest) {
            const t0 = now();
            const r = o.call(this, v, ...rest);
            log('setData', { id, t0, dur: now() - t0, via: m });
            return r;
          };
        }
      }
      return s;
    };
    // A border source is added again (id borders-start, borders-end, borders-areas, with a suffix ~n while it
    // loads) on each snapshot change. It is logged as 'setData', so the settle and phase logic of the scripts
    // works for GeoJSON and tile sources alike; n = 0 marks an empty source.
    const oas = map.addSource;
    map.addSource = function (id, spec, ...rest) {
      const t0 = now();
      const r = oas.call(this, id, spec, ...rest);
      if (/^borders-/.test(id)) {
        const u = spec?.tiles?.[0] ?? spec?.url ?? '';
        log('setData', { id, t0, dur: now() - t0, via: 'addSource', n: /histmap-empty/.test(u) ? 0 : undefined, url: u.split('/').slice(-4).join('/') });
      }
      return r;
    };
    map.on('data', (e) => {
      if (e.dataType === 'source' && e.sourceDataType === 'metadata') log('src-metadata', { id: e.sourceId });
    });
    map.on('sourcedata', (e) => {
      if (e.isSourceLoaded && e.sourceId) log('src-loaded', { id: e.sourceId });
    });
    map.on('idle', () => log('idle'));
    map.on('styledata', () => log('styledata'));
    let renders = 0;
    map.on('render', () => { renders++; });
    P.renders = () => renders;
  }
  let H;
  Object.defineProperty(window, 'histmap', {
    configurable: true,
    get() { return H; },
    set(v) {
      H = v;
      let r = v.ready;
      Object.defineProperty(v, 'ready', { configurable: true, enumerable: true, get() { return r; }, set(x) { if (x && !r) log('ready'); r = x; } });
      try { patchMap(v.map); } catch (e) { log('patch-error', { msg: String(e) }); } },
  });

  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) P.longtasks.push({ t: e.startTime, dur: e.duration }); })
      .observe({ type: 'longtask', buffered: true });
  } catch {}
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        P.loafs.push({
          t: e.startTime, dur: e.duration, block: e.blockingDuration,
          scripts: (e.scripts ?? []).slice(0, 4).map((s) => ({ f: s.sourceFunctionName, u: (s.sourceURL || '').split('/').pop(), d: Math.round(s.duration), inv: s.invoker })),
        });
      }
    }).observe({ type: 'long-animation-frame', buffered: true });
  } catch {}

  // Frame recorder: start/stop collects rAF timestamps.
  P.startFrames = () => {
    P.frames = [];
    const loop = (t) => { if (!P.frames) return; P.frames.push(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  };
  P.stopFrames = () => { const f = P.frames; P.frames = null; return f; };
})();
