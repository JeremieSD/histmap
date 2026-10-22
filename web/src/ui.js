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

/**
 * Two-handle slider: `onChange` at each move, `onRelease` when a handle is let go.
 * Returns setRange(from, to) for the era shortcuts.
 */
export function bindSlider(from, to, onChange, onRelease) {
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
  a.addEventListener('change', onRelease);
  b.addEventListener('change', onRelease);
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

/** Era frame and cartouche (era-styles spec 5.4): `era` is an entry of ERAS, or null for no era look. */
export function setEra(era) {
  if (era) document.body.dataset.era = era.id;
  else delete document.body.dataset.era;
  $('cartouche').textContent = era?.title ?? '';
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
  if (listed) {
    // The list goes on the side of the wheel with more room.
    const list = document.createElement('div');
    list.className = 'wheel-list';
    const room = (wheel.parentElement?.clientWidth ?? window.innerWidth) - point.x;
    list.dataset.side = room > point.x ? 'right' : 'left';
    list.style.setProperty('--reach', `${reach}px`);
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
      list.append(row);
    });
    extra.push(list);
  }
  if (more > 0) {
    const note = document.createElement('span');
    note.className = 'wheel-more';
    note.textContent = `+${more} more — zoom in`;
    extra.push(note);
  }
  wheel.replaceChildren(backdrop, lines, hub, ...buttons, ...extra);
  wheel.hidden = false;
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
