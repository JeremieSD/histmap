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
