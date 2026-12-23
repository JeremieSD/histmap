// DOM controls and the info panel. No map code here.
import { CURRENT_YEAR, MIN_YEAR } from './config.js';
import { groupBySystem } from './systems.js';
import { SLIDER_MAX, eraPresets, eraTicks, normalizeRange, posOf, presetFor, yearAt } from './timescale.js';
import { formatYear, parseYear } from './years.js';

const $ = (id) => document.getElementById(id);

export function buildGlobeMenu(globes, current, onChange) {
  const select = $('globe');
  select.replaceChildren(...groupBySystem(globes).map((system) => {
    const group = document.createElement('optgroup');
    group.label = system.label;
    group.append(...system.globes.map((g) => new Option(g.name, g.slug, false, g.slug === current)));
    return group;
  }));
  select.addEventListener('change', () => onChange(select.value));
  return {
    setValue(slug) {
      select.value = slug;
    },
  };
}

export function buildGroupList(groups, selected, onChange) {
  const box = $('groups');
  const current = () => [...box.querySelectorAll('input[data-group]')].filter((i) => i.checked).map((i) => Number(i.dataset.group));
  const setSelected = (list, emit = false) => {
    const set = new Set(list);
    for (const input of box.querySelectorAll('input[data-group]')) {
      input.checked = set.has(Number(input.dataset.group));
    }
    if (emit) onChange(current());
  };
  const rows = groups.map((g) => {
    const row = document.createElement('div');
    row.className = 'group-row';
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.group = String(g.index);
    input.checked = selected.includes(g.index);
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = g.color;
    label.append(input, swatch, document.createTextNode(g.name));
    const only = document.createElement('button');
    only.type = 'button';
    only.className = 'group-only';
    only.textContent = 'only';
    only.setAttribute('aria-label', `Show only ${g.name}`);
    only.addEventListener('click', () => setSelected([g.index], true));
    row.append(label, only);
    return row;
  });
  box.replaceChildren(...rows);
  box.addEventListener('change', () => onChange(current()));
  $('groups-all')?.addEventListener('click', () => setSelected(groups.map((g) => g.index), true));
  $('groups-none')?.addEventListener('click', () => setSelected([], true));
  return { setSelected: (list) => setSelected(list, false) };
}

export function bindUndated(value, onChange) {
  const input = $('undated');
  input.checked = value;
  input.addEventListener('change', () => onChange(input.checked));
  $('planet-show-undated')?.addEventListener('click', () => {
    if (!input.checked) {
      input.checked = true;
      onChange(true);
    }
  });
  return {
    setValue(on) {
      input.checked = Boolean(on);
    },
  };
}

export function bindFuture(value, onChange) {
  const input = $('future');
  input.checked = Boolean(value);
  input.addEventListener('change', () => onChange(input.checked));
  return {
    setValue(on) {
      input.checked = Boolean(on);
    },
  };
}

/**
 * Two-handle slider: `onChange` at each move, `onRelease` when a handle is let go.
 * Returns setRange(from, to) for the era shortcuts.
 */
export function bindSlider(from, to, onChange, onRelease) {
  const a = $('from');
  const b = $('to');
  const fill = $('range-fill');
  a.max = b.max = String(SLIDER_MAX);
  const updateFill = () => {
    if (!fill) return;
    const p0 = Math.min(Number(a.value), Number(b.value));
    const p1 = Math.max(Number(a.value), Number(b.value));
    fill.style.left = `${(p0 / SLIDER_MAX) * 100}%`;
    fill.style.width = `${((p1 - p0) / SLIDER_MAX) * 100}%`;
    fill.hidden = p1 - p0 < 8;
  };
  const show = (lo, hi) => {
    $('from-label').textContent = formatYear(lo);
    $('to-label').textContent = formatYear(hi);
    // Screen readers hear the year of each handle, not the slider position.
    a.setAttribute('aria-valuetext', formatYear(yearAt(Number(a.value))));
    b.setAttribute('aria-valuetext', formatYear(yearAt(Number(b.value))));
    updateFill();
  };
  // why: the year of each handle is kept, not read back from its position: a position cannot hold each year, so a
  // drag of one handle would move the other (`presets_not_reachable` in proofs/Histmap/Dates.lean)
  let yearA = from;
  let yearB = to;
  let placedA;
  let placedB;
  const place = (lo, hi) => {
    yearA = lo;
    yearB = hi;
    a.value = String(posOf(lo));
    b.value = String(posOf(hi));
    placedA = a.value;
    placedB = b.value;
    show(lo, hi);
  };
  place(from, to);
  const onInput = () => {
    const movedA = a.value !== placedA;
    const movedB = b.value !== placedB;
    placedA = a.value;
    placedB = b.value;
    if (movedA) yearA = yearAt(Number(a.value));
    if (movedB) yearB = yearAt(Number(b.value));
    // why: handles on one position hold one year, so that the window is one year and not two neighbours
    if (a.value === b.value && movedA !== movedB) {
      if (movedA) yearA = yearB;
      else yearB = yearA;
    }
    const [lo, hi] = normalizeRange(yearA, yearB);
    show(lo, hi);
    onChange(lo, hi);
  };
  a.addEventListener('input', onInput);
  b.addEventListener('input', onInput);
  a.addEventListener('change', onRelease);
  b.addEventListener('change', onRelease);

  if (fill) {
    let drag = null;
    fill.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const track = fill.parentElement?.getBoundingClientRect();
      if (!track || track.width <= 0) return;
      const p0 = Math.min(Number(a.value), Number(b.value));
      const p1 = Math.max(Number(a.value), Number(b.value));
      drag = { x: e.clientX, p0, span: p1 - p0, width: track.width, moved: false };
      fill.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    fill.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const delta = Math.round(((e.clientX - drag.x) / drag.width) * SLIDER_MAX);
      const nextP0 = Math.max(0, Math.min(SLIDER_MAX - drag.span, drag.p0 + delta));
      const nextP1 = nextP0 + drag.span;
      const lo = yearAt(nextP0);
      const hi = yearAt(nextP1);
      if (lo === yearA && hi === yearB) return;
      drag.moved = true;
      place(lo, hi);
      onChange(lo, hi);
    });
    const endDrag = () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (moved) onRelease();
    };
    fill.addEventListener('pointerup', endDrag);
    fill.addEventListener('pointercancel', endDrag);
  }

  const bindInlineEdit = (labelEl, which) => {
    if (!labelEl) return;
    const startEdit = () => {
      if (labelEl.querySelector('input')) return;
      const [lo, hi] = normalizeRange(yearA, yearB);
      const current = which === 'from' ? lo : hi;
      const edit = document.createElement('input');
      edit.type = 'text';
      edit.className = 'year-edit';
      edit.value = formatYear(current);
      edit.setAttribute('aria-label', which === 'from' ? 'Edit start year' : 'Edit end year');
      let finished = false;
      const finish = (apply) => {
        if (finished) return;
        finished = true;
        const parsed = apply ? parseYear(edit.value, MIN_YEAR, CURRENT_YEAR) : null;
        if (parsed !== null) {
          const [curLo, curHi] = normalizeRange(yearA, yearB);
          const [nextLo, nextHi] = normalizeRange(which === 'from' ? parsed : curLo, which === 'to' ? parsed : curHi);
          place(nextLo, nextHi);
          onChange(nextLo, nextHi);
          onRelease();
        } else {
          const [curLo, curHi] = normalizeRange(yearA, yearB);
          show(curLo, curHi);
        }
      };
      edit.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          finish(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish(false);
        }
      });
      edit.addEventListener('blur', () => finish(true));
      labelEl.replaceChildren(edit);
      edit.focus();
      edit.select();
    };
    labelEl.addEventListener('click', startEdit);
    labelEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        startEdit();
      }
    });
  };
  bindInlineEdit($('from-label'), 'from');
  bindInlineEdit($('to-label'), 'to');

  return {
    setRange(lo, hi, silent = false) {
      place(lo, hi);
      if (!silent) onChange(lo, hi);
    },
  };
}

export function buildEraPresets(onPick) {
  $('eras').replaceChildren(...eraPresets().map((p) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = p.label;
    button.dataset.era = p.id;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => onPick(p.from, p.to));
    return button;
  }));
}

/** Shows which era shortcut (if any) matches the current range. */
export function markPreset(from, to) {
  const id = presetFor(from, to);
  for (const button of $('eras').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.era === id));
  }
}

export function bindPanelToggle() {
  const button = $('panel-toggle');
  const collapse = $('panel-collapse');
  const isMobile = () => window.matchMedia?.('(max-width: 640px)').matches;
  button.addEventListener('click', () => {
    if (isMobile()) {
      const open = $('filters').classList.toggle('open');
      button.setAttribute('aria-expanded', String(open));
    } else {
      document.body.classList.remove('filters-collapsed');
      button.setAttribute('aria-expanded', 'true');
    }
  });
  collapse?.addEventListener('click', () => {
    document.body.classList.add('filters-collapsed');
    button.setAttribute('aria-expanded', 'false');
    button.focus();
  });
}

export function setGlobeKind(isEarth, undatedOn = true) {
  document.body.dataset.globeKind = isEarth ? 'earth' : 'planet';
  const note = $('planet-time-note');
  if (note) note.hidden = isEarth;
  updatePlanetUndatedHint(isEarth, undatedOn);
}

export function updatePlanetUndatedHint(isEarth, undatedOn) {
  const hint = $('planet-undated-hint');
  if (hint) hint.hidden = isEarth || Boolean(undatedOn);
}

export function setSnapshotLabel(text) {
  const el = $('snapshot-label');
  if (!el) return;
  el.textContent = text ?? '';
  el.hidden = !text;
}

export function bindPlayToggle(onToggle) {
  const btn = $('play-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => onToggle());
}

export function setPlaying(on) {
  const btn = $('play-toggle');
  if (!btn) return;
  btn.textContent = on ? '⏸' : '▶';
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', on ? 'Pause timeline' : 'Play timeline');
  btn.title = on ? 'Pause timeline (Space)' : 'Play timeline (Space)';
}

export function bindShareLink(getUrl) {
  const btn = $('share-link');
  if (!btn) return;
  let timer = null;
  btn.addEventListener('click', async () => {
    const url = getUrl();
    try {
      await navigator.clipboard?.writeText(url);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts
    }
    btn.textContent = '✓';
    btn.dataset.copied = 'true';
    btn.title = 'Link copied';
    clearTimeout(timer);
    timer = setTimeout(() => {
      btn.textContent = '⧉';
      delete btn.dataset.copied;
      btn.title = 'Copy link to current view';
    }, 1600);
  });
}

export function bindShortcuts({ onPrevEra, onNextEra, onTogglePlay }) {
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const el = document.activeElement;
    const tag = el?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;
    if (e.key === '[') {
      e.preventDefault();
      onPrevEra();
    } else if (e.key === ']') {
      e.preventDefault();
      onNextEra();
    } else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY') {
      e.preventDefault();
      onTogglePlay();
    }
  });
}

export function bindSearch({ onSearch, onPick, onOpen }) {
  const wrap = $('search-wrap');
  const toggle = $('search-toggle');
  const input = $('search-input');
  const results = $('search-results');
  if (!wrap || !toggle || !input || !results) return { refresh: () => {} };

  let currentResults = [];
  let active = -1;

  const hideResults = () => {
    results.hidden = true;
    results.replaceChildren();
    currentResults = [];
    active = -1;
  };

  const closeSearch = () => {
    hideResults();
    input.hidden = true;
    input.value = '';
    toggle.setAttribute('aria-expanded', 'false');
  };

  const openSearch = () => {
    input.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    onOpen?.();
    input.focus();
    input.select();
  };

  const highlight = (index) => {
    active = index;
    const items = results.querySelectorAll('.search-item');
    items.forEach((el, i) => el.classList.toggle('active', i === active));
    items[active]?.scrollIntoView?.({ block: 'nearest' });
  };

  const render = (items) => {
    currentResults = items;
    active = items.length ? 0 : -1;
    if (!input.value.trim() || input.value.trim().length < 2) {
      hideResults();
      return;
    }
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'search-empty';
      empty.textContent = 'No matching places';
      results.replaceChildren(empty);
      results.hidden = false;
      return;
    }
    results.replaceChildren(...items.map((item, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'option';
      btn.className = i === 0 ? 'search-item active' : 'search-item';
      const name = document.createElement('span');
      name.textContent = item.name;
      const meta = document.createElement('span');
      meta.className = 'search-item-meta';
      meta.textContent = item.subtitle;
      btn.append(name, meta);
      btn.addEventListener('click', () => {
        onPick(item);
        closeSearch();
      });
      return btn;
    }));
    results.hidden = false;
  };

  toggle.addEventListener('click', () => {
    if (input.hidden) openSearch();
    else closeSearch();
  });

  input.addEventListener('input', () => render(onSearch(input.value)));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
      toggle.focus();
    } else if (e.key === 'ArrowDown' && currentResults.length) {
      e.preventDefault();
      highlight((active + 1) % currentResults.length);
    } else if (e.key === 'ArrowUp' && currentResults.length) {
      e.preventDefault();
      highlight((active - 1 + currentResults.length) % currentResults.length);
    } else if (e.key === 'Enter' && active >= 0 && currentResults[active]) {
      e.preventDefault();
      onPick(currentResults[active]);
      closeSearch();
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (!wrap.contains(e.target)) {
      if (!input.value.trim()) closeSearch();
      else hideResults();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
    e.preventDefault();
    openSearch();
  });

  return {
    refresh() {
      if (!input.hidden && input.value.trim().length >= 2) render(onSearch(input.value));
    },
  };
}

export function showMessage(text) {
  const el = $('message');
  el.textContent = text;
  el.hidden = false;
}

/** Era frame (era-styles spec 5.4; no title cartouche since 2026-10-25): `era` is an entry of ERAS, or null for
 *  no era look. */
export function setEra(era) {
  if (era) document.body.dataset.era = era.id;
  else delete document.body.dataset.era;
}

export function clearMessage() {
  const el = $('message');
  el.textContent = '';
  el.hidden = true;
}

/** Hides the message only if it still shows `text` (no other message has replaced it). */
export function clearMessageIf(text) {
  if (!$('message').hidden && $('message').textContent === text) clearMessage();
}

let returnFocus = null;
let backHandler = null;

export function openPanel(model, { backLabel = null, onBack = null } = {}) {
  if ($('info').hidden) returnFocus = document.activeElement;
  $('info').hidden = false;
  $('info').dataset.qid = String(model.qid);
  $('info-heading').textContent = model.heading;
  $('info-dates').textContent = model.dates;
  $('info-group').textContent = model.group;
  const extract = $('info-extract');
  extract.textContent = 'Loading summary…';
  extract.classList.add('loading');
  extract.classList.remove('unavailable');
  const back = $('info-back');
  if (back) {
    backHandler = backLabel && onBack ? onBack : null;
    back.textContent = backLabel ? `← ${backLabel}` : '';
    back.hidden = !backHandler;
  }
  const img = $('info-image');
  img.hidden = true;
  img.removeAttribute('src'); // no flash of the previous item's image
  const page = $('info-page');
  if (page) {
    page.hidden = !model.page;
    page.href = model.page?.href ?? '';
    page.textContent = model.page?.text ?? '';
  }
  $('info-link').hidden = !model.articleUrl;
  $('info-link').href = model.articleUrl ?? '';
  $('info-heading').focus();
}

/** Closes the panel and gives the focus back. Returns false if it was already closed. */
export function closePanel() {
  if ($('info').hidden) return false;
  $('info').hidden = true;
  backHandler = null;
  returnFocus?.focus?.();
  returnFocus = null;
  return true;
}

/** Adds the summary if the panel still shows the same item. */
export function showSummary(qid, summary) {
  if ($('info').hidden || $('info').dataset.qid !== String(qid)) return;
  const extract = $('info-extract');
  extract.classList.remove('loading');
  if (!summary) {
    extract.classList.add('unavailable');
    extract.textContent = 'Summary unavailable.';
    return;
  }
  extract.classList.remove('unavailable');
  extract.textContent = summary.extract;
  if (summary.url) {
    $('info-link').href = summary.url;
    $('info-link').hidden = false;
  }
  const img = $('info-image');
  if (summary.thumbnail) {
    img.src = summary.thumbnail;
    img.hidden = false;
  }
}

export function bindPanelClose(onClose) {
  $('info-close').addEventListener('click', () => {
    if (closePanel()) onClose();
  });
  $('info-back')?.addEventListener('click', () => {
    const fn = backHandler;
    if (closePanel()) onClose();
    fn?.();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (closeWheel()) return;
    if (closePanel()) onClose();
  });
}

export function showHover(text, x, y) {
  const el = $('hover');
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.hidden = false;
}

export function hideHover() {
  $('hover').hidden = true;
}

export function setLoading(on) {
  $('loading').hidden = !on;
}

export function buildEraTicks() {
  const box = $('ticks');
  box.replaceChildren(...eraTicks().map((t) => {
    const el = document.createElement('span');
    el.className = t.minor ? 'tick minor' : 'tick';
    el.style.left = `${(t.pos / SLIDER_MAX) * 100}%`;
    el.textContent = t.label;
    return el;
  }));
}

const SVG = 'http://www.w3.org/2000/svg';

/** Side of its dot on which a wheel item writes its name: outwards from the click point. */
export function nameSide(at) {
  if (Math.abs(at.x) < 4) return at.y < 0 ? 'top' : 'bottom';
  return at.x > 0 ? 'right' : 'left';
}

/** A name with its dates; the dates show only while the item is under the pointer or has the focus. */
function nameText(it) {
  const name = document.createElement('span');
  name.className = 'wheel-name';
  name.textContent = it.name;
  if (it.dates) {
    const dates = document.createElement('span');
    dates.className = 'wheel-dates';
    dates.textContent = ` · ${it.dates}`;
    name.append(dates);
  }
  return name;
}

/**
 * Opens the spider wheel at a screen point. `items` are { name, dates, color } with `at` = { x, y, ring }
 * relative to the point. `onPick(index)` runs on click. With one ring each item writes its name next to
 * its dot; with two rings the names do not fit around the wheel, so a list beside the wheel gives them.
 */
export function openWheel(point, items, more, onPick) {
  const wheel = $('wheel');
  wheel.style.left = `${point.x}px`;
  wheel.style.top = `${point.y}px`;
  const lines = document.createElementNS(SVG, 'svg');
  lines.setAttribute('class', 'wheel-lines');
  lines.setAttribute('aria-hidden', 'true');
  const reach = Math.max(...items.map((it) => Math.hypot(it.at.x, it.at.y))) + 20;
  wheel.style.setProperty('--reach', `${reach}px`);
  lines.setAttribute('viewBox', `${-reach} ${-reach} ${2 * reach} ${2 * reach}`);
  lines.style.width = lines.style.height = `${2 * reach}px`;
  const listed = items.some((it) => it.at.ring > 0);
  const label = (it) => (it.dates ? `${it.name} · ${it.dates}` : it.name);
  const pick = (k) => (e) => {
    e.stopPropagation();
    onPick(k);
  };
  const buttons = items.map((it, k) => {
    const line = document.createElementNS(SVG, 'line');
    line.setAttribute('x1', '0');
    line.setAttribute('y1', '0');
    line.setAttribute('x2', String(it.at.x));
    line.setAttribute('y2', String(it.at.y));
    lines.append(line);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wheel-item';
    b.setAttribute('aria-label', label(it));
    b.style.setProperty('--dx', `${it.at.x}px`);
    b.style.setProperty('--dy', `${it.at.y}px`);
    b.style.background = it.color;
    if (!listed) {
      const name = nameText(it);
      name.dataset.side = nameSide(it.at);
      b.append(name);
    }
    b.addEventListener('click', pick(k));
    return b;
  });
  // A dark disc behind the wheel hides the markers and labels of the map under it.
  const backdrop = document.createElement('span');
  backdrop.className = 'wheel-backdrop';
  backdrop.style.width = backdrop.style.height = `${2 * reach}px`;
  const hub = document.createElement('span');
  hub.className = 'wheel-hub';
  const extra = [];
  const rows = [];
  let listEl = null;
  let listSide = null;
  if (listed) {
    // The list goes on the side of the wheel with more room, clamped clear of top-right controls and the time bar.
    const list = document.createElement('div');
    list.className = 'wheel-list';
    const vw = wheel.parentElement?.clientWidth || window.innerWidth || 1000;
    const room = vw - point.x;
    listSide = room > point.x ? 'right' : 'left';
    list.dataset.side = listSide;
    list.style.setProperty('--reach', `${reach}px`);
    const availX = listSide === 'right' ? vw - (point.x + reach + 24) : point.x - reach - 24;
    if (availX > 120) list.style.maxWidth = `${Math.floor(availX)}px`;
    items.forEach((it, k) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'wheel-row';
      row.setAttribute('aria-label', label(it));
      const dot = document.createElement('span');
      dot.className = 'wheel-dot';
      dot.style.background = it.color;
      row.append(dot, nameText(it));
      row.addEventListener('click', pick(k));
      // The row and its dot on the wheel light up together.
      for (const el of [row, buttons[k]]) {
        el.addEventListener('mouseenter', () => { row.classList.add('hot'); buttons[k].classList.add('hot'); });
        el.addEventListener('mouseleave', () => { row.classList.remove('hot'); buttons[k].classList.remove('hot'); });
      }
      rows.push(row);
      list.append(row);
    });
    listEl = list;
    extra.push(list);
  }
  const navTargets = rows.length ? rows : buttons;
  wheel.onkeydown = (e) => {
    if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) return;
    const idx = navTargets.indexOf(document.activeElement);
    if (idx < 0 && !buttons.includes(document.activeElement)) return;
    e.preventDefault();
    const cur = idx >= 0 ? idx : buttons.indexOf(document.activeElement);
    const step = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1;
    navTargets[(cur + step + navTargets.length) % navTargets.length]?.focus();
  };
  if (more > 0) {
    const note = document.createElement('span');
    note.className = 'wheel-more';
    note.textContent = `+${more} more — zoom in`;
    extra.push(note);
  }
  wheel.replaceChildren(backdrop, lines, hub, ...buttons, ...extra);
  wheel.hidden = false;
  if (listEl) {
    const vw = wheel.parentElement?.clientWidth || window.innerWidth || 1000;
    const vh = wheel.parentElement?.clientHeight || window.innerHeight || 800;
    const rect = listEl.getBoundingClientRect();
    const half = (rect.height || Math.min(items.length * 24 + 8, vh * 0.65)) / 2;
    const minTop = listSide === 'right' && (rect.right > vw - 60 || point.x + reach + 240 > vw - 60) ? 120 : 64;
    const maxBottom = vh - 165;
    let dy = 0;
    if (point.y - half < minTop) dy = minTop - (point.y - half);
    else if (point.y + half > maxBottom) dy = maxBottom - (point.y + half);
    listEl.style.setProperty('--list-y', `${Math.round(dy)}px`);
  }
  // Next frame: the items move from the centre to their places (CSS transition).
  requestAnimationFrame(() => wheel.classList.add('open'));
  buttons[0]?.focus();
}

export function closeWheel() {
  const wheel = $('wheel');
  if (wheel.hidden) return false;
  wheel.hidden = true;
  wheel.classList.remove('open');
  wheel.replaceChildren();
  return true;
}

export function isWheelOpen() {
  return !$('wheel').hidden;
}
