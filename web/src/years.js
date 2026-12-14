// Year labels. Years are astronomical: 0 = 1 BCE, -489 = 490 BCE.

export function formatYear(y) {
  if (y <= 0) return `${1 - y} BCE`;
  if (y < 1000) return `${y} CE`;
  return String(y);
}

export function formatDates(s, e) {
  if (s === undefined || s === null) return 'Undated';
  if (e === undefined || e === null) return `${formatYear(s)} – present`;
  if (e === s) return formatYear(s);
  return `${formatYear(s)} – ${formatYear(e)}`;
}

/**
 * Parses a human-entered year ("44 BCE", "500 CE", "1453", "-43") into an astronomical year
 * (0 = 1 BCE), clamped to [min, max]. Returns null if the string cannot be parsed.
 */
export function parseYear(text, min = -2999, max = new Date().getFullYear()) {
  const s = String(text ?? '').trim();
  if (!s) return null;
  const bce = /^(\d+)\s*(?:bce|bc)$/i.exec(s);
  let y;
  if (bce) {
    const n = Number(bce[1]);
    if (!Number.isInteger(n) || n < 1) return null;
    y = 1 - n;
  } else {
    const ce = /^(-?\d+)\s*(?:ce|ad)?$/i.exec(s);
    if (!ce) return null;
    y = Number(ce[1]);
    if (!Number.isInteger(y)) return null;
  }
  return Math.min(max, Math.max(min, y));
}
