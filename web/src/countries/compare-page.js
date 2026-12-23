// The page "Compare" in the browser: the controls, the map and the table work on one state, and the address keeps it.
import { METRICS, classOf, compareRows, queryOf, readQuery } from './compare.js';
import { captionView, legendView, mapLabel, sideView, tableView, tipView } from './compare-view.js';
import { outlines } from './world-map.js';

const $ = (id) => document.getElementById(id);
const GLIDE = 350; // ms, the way of the map to another region
const FULL = 'Four countries fit side by side. Remove one first.';

/** `load(path)` = a file of public/briefings/. */
export async function startCompare(load, links) {
  const [index, figures, long, world] = await Promise.all(['index.json', 'figures.json', 'long-term.json', 'world.json'].map(load));
  const data = { figures, long };
  const rows = compareRows({ index, figures, long });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const state = readQuery(location.search, rows, Object.keys(world.views));
  const pages = {};
  const map = document.querySelector('svg.world');
  const shapes = [...map.querySelectorAll('[data-id]')];

  function colour() {
    for (const el of shapes) el.setAttribute('class', `${el.classList.contains('dot') ? 'dot ' : ''}${classOf(state.by, byId.get(el.dataset.id)?.values[state.by], long.now)}`);
    map.setAttribute('aria-label', mapLabel(state.by, rows));
    $('legend').innerHTML = legendView(state.by, long.now);
    $('caption').innerHTML = captionView(state.by, rows, data);
    $('by').value = state.by;
  }
  const table = () => { $('rows').innerHTML = tableView(state, rows, long.now, links); };
  const side = () => { $('side').innerHTML = sideView(state, rows, data, pages, links); };
  function pick() {
    map.querySelector('.chosen').innerHTML = outlines(world, state.slots.map((id, i) => id && [id, `slot${i + 1}`]).filter(Boolean)).join('');
    side();
    for (const id of state.slots.filter((x) => x && pages[x] === undefined)) {
      pages[id] = null; // it loads
      load(`pages/${id}.json`).then((page) => { pages[id] = page; if (state.slots.includes(id)) side(); }, () => { delete pages[id]; });
    }
  }
  let gliding;
  function zoom(glide = true) {
    $('region').value = state.region;
    const to = world.views[state.region] ?? [0, 0, world.w, world.h];
    const from = map.getAttribute('viewBox').split(' ').map(Number);
    const begin = performance.now();
    const quick = !glide || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = (now) => {
      const t = quick ? 1 : Math.min(1, Math.max(0, (now - begin) / GLIDE));
      const part = 1 - (1 - t) ** 3;
      map.setAttribute('viewBox', to.map((v, i) => Number((from[i] + (v - from[i]) * part).toFixed(1))).join(' '));
      if (t < 1) gliding = requestAnimationFrame(step);
    };
    cancelAnimationFrame(gliding);
    step(begin);
  }
  const remember = () => history.replaceState(null, '', links.compare(queryOf(state)));

  // The tip follows the pointer and stays in the map.
  const box = $('tip');
  function tip(html, e) {
    box.innerHTML = html;
    box.hidden = false;
    const r = map.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    box.style.left = `${Math.max(0, Math.min(x + 14, r.width - box.offsetWidth))}px`;
    box.style.top = `${y > box.offsetHeight + 20 ? y - box.offsetHeight - 12 : y + 22}px`;
  }

  /** Puts a country side by side or takes it away; false when no place is free. */
  function choose(id) {
    const at = state.slots.indexOf(id);
    const free = state.slots.indexOf(null);
    if (at < 0 && free < 0) return false;
    state.slots[at < 0 ? free : at] = at < 0 ? id : null;
    pick(); table(); remember();
    return true;
  }
  function sortBy(by) {
    state.up = by === state.by ? !state.up : METRICS[by].soon === true; // the next votes begin with the soonest
    state.by = by;
    colour(); table(); remember();
  }

  const idAt = (e) => { const id = e.target.closest('[data-id]')?.dataset.id; return byId.has(id) ? id : null; };
  map.addEventListener('pointermove', (e) => { if (idAt(e)) tip(tipView(rows, state.by, idAt(e)), e); else box.hidden = true; });
  map.addEventListener('pointerleave', () => { box.hidden = true; });
  map.addEventListener('click', (e) => { const id = idAt(e); if (id) tip(choose(id) ? tipView(rows, state.by, id) : FULL, e); });

  $('by').addEventListener('change', (e) => { if (e.target.value !== state.by) sortBy(e.target.value); });
  $('region').addEventListener('change', (e) => { state.region = e.target.value; zoom(); table(); remember(); });
  document.querySelector('.controls').addEventListener('submit', (e) => e.preventDefault());
  $('rows').addEventListener('click', (e) => {
    const by = e.target.closest('button[data-by]')?.dataset.by;
    if (by) { sortBy(by); $('rows').querySelector(`[data-by="${by}"]`).focus(); }
  });
  $('rows').addEventListener('change', (e) => {
    const id = e.target.dataset.pick;
    // The new side by side must not move the row away from the pointer.
    const before = e.target.getBoundingClientRect().top;
    if (!id || !choose(id)) return;
    const own = $('rows').querySelector(`[data-pick="${id}"]`);
    own.focus({ preventScroll: true });
    window.scrollBy(0, own.getBoundingClientRect().top - before);
  });
  $('side').addEventListener('click', (e) => { const id = e.target.closest('[data-drop]')?.dataset.drop; if (id) { choose(id); $('add').focus({ preventScroll: true }); } });
  $('side').addEventListener('input', (e) => {
    const name = e.target.value.trim().toLowerCase();
    const row = rows.find((r) => r.name.toLowerCase() === name);
    if (row && !state.slots.includes(row.id)) { choose(row.id); $('add')?.focus({ preventScroll: true }); }
  });

  // The page has the start state; the address can have another one.
  const now = queryOf(state);
  if (now.by) colour();
  if (now.region) zoom(false);
  if (now.with.length) pick();
  if (now.by || now.region || now.order || now.with.length) table();
  document.body.dataset.ready = 'yes';
}
