// DOM controls and the info panel. No map code here.
import { groupBySystem } from './systems.js';
import { SLIDER_MAX, eraPresets, eraTicks, normalizeRange, posOf, presetFor, yearAt } from './timescale.js';
import { formatYear } from './years.js';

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
}

export function buildGroupList(groups, selected, onChange) {
  const box = $('groups');
  const rows = groups.map((g) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.group = String(g.index);
    input.checked = selected.includes(g.index);
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = g.color;
    label.append(input, swatch, document.createTextNode(g.name));
    return label;
  });
  box.replaceChildren(...rows);
  box.addEventListener('change', () => {
    const list = [...box.querySelectorAll('input[data-group]')].filter((i) => i.checked).map((i) => Number(i.dataset.group));
    onChange(list);
  });
}

export function bindUndated(value, onChange) {
  const input = $('undated');
  input.checked = value;
  input.addEventListener('change', () => onChange(input.checked));
}

/** Two-handle slider. Returns setRange(from, to) for the era shortcuts. */
export function bindSlider(from, to, onChange) {
  const a = $('from');
  const b = $('to');
  a.max = b.max = String(SLIDER_MAX);
  const show = (lo, hi) => {
    $('from-label').textContent = formatYear(lo);
    $('to-label').textContent = formatYear(hi);
    // Screen readers hear the year of each handle, not the slider position.
    a.setAttribute('aria-valuetext', formatYear(yearAt(Number(a.value))));
    b.setAttribute('aria-valuetext', formatYear(yearAt(Number(b.value))));
  };
  const place = (lo, hi) => {
    a.value = String(posOf(lo));
    b.value = String(posOf(hi));
    show(lo, hi);
  };
  place(from, to);
  const onInput = () => {
    const [lo, hi] = normalizeRange(yearAt(Number(a.value)), yearAt(Number(b.value)));
    show(lo, hi);
    onChange(lo, hi);
  };
  a.addEventListener('input', onInput);
  b.addEventListener('input', onInput);
  return {
    setRange(lo, hi) {
      place(lo, hi);
      onChange(lo, hi);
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
  button.addEventListener('click', () => {
    const open = $('filters').classList.toggle('open');
    button.setAttribute('aria-expanded', String(open));
  });
}

export function showMessage(text) {
  const el = $('message');
  el.textContent = text;
  el.hidden = false;
}

export function clearMessage() {
  const el = $('message');
  el.textContent = '';
  el.hidden = true;
}

let returnFocus = null;

export function openPanel(model) {
  if ($('info').hidden) returnFocus = document.activeElement;
  $('info').hidden = false;
  $('info').dataset.qid = String(model.qid);
  $('info-heading').textContent = model.heading;
  $('info-dates').textContent = model.dates;
  $('info-group').textContent = model.group;
  $('info-extract').textContent = '';
  const img = $('info-image');
  img.hidden = true;
  img.removeAttribute('src'); // no flash of the previous item's image
  $('info-link').href = model.articleUrl;
  $('info-heading').focus();
}

/** Closes the panel and gives the focus back. Returns false if it was already closed. */
export function closePanel() {
  if ($('info').hidden) return false;
  $('info').hidden = true;
  returnFocus?.focus?.();
  returnFocus = null;
  return true;
}

/** Adds the summary if the panel still shows the same item. */
export function showSummary(qid, summary) {
  if (!summary || $('info').hidden || $('info').dataset.qid !== String(qid)) return;
  $('info-extract').textContent = summary.extract;
  $('info-link').href = summary.url;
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
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && closePanel()) onClose();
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
