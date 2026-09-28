// DOM controls and the info panel. No map code here.
import { SLIDER_MAX, eraTicks, normalizeRange, posOf, yearAt } from './timescale.js';
import { formatYear } from './years.js';

const $ = (id) => document.getElementById(id);

export function buildGlobeMenu(globes, current, onChange) {
  const select = $('globe');
  select.replaceChildren(...globes.map((g) => new Option(g.name, g.slug, false, g.slug === current)));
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

export function bindSlider(from, to, onChange) {
  const a = $('from');
  const b = $('to');
  a.max = b.max = String(SLIDER_MAX);
  a.value = String(posOf(from));
  b.value = String(posOf(to));
  const update = () => {
    const [lo, hi] = normalizeRange(yearAt(Number(a.value)), yearAt(Number(b.value)));
    $('from-label').textContent = formatYear(lo);
    $('to-label').textContent = formatYear(hi);
    return [lo, hi];
  };
  update();
  const onInput = () => {
    const [lo, hi] = update();
    onChange(lo, hi);
  };
  a.addEventListener('input', onInput);
  b.addEventListener('input', onInput);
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

export function openPanel(model) {
  $('info').hidden = false;
  $('info').dataset.qid = String(model.qid);
  $('info-heading').textContent = model.heading;
  $('info-dates').textContent = model.dates;
  $('info-group').textContent = model.group;
  $('info-extract').textContent = '';
  $('info-image').hidden = true;
  $('info-link').href = model.articleUrl;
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

export function bindPanelClose() {
  $('info-close').addEventListener('click', () => {
    $('info').hidden = true;
  });
}

export function buildEraTicks() {
  const box = $('ticks');
  box.replaceChildren(...eraTicks().map((t) => {
    const el = document.createElement('span');
    el.className = 'tick';
    el.style.left = `${(t.pos / SLIDER_MAX) * 100}%`;
    el.textContent = t.label;
    return el;
  }));
}
