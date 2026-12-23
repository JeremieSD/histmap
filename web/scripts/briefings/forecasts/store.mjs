// public/briefings/forecasts.json: one line for each claim, so that git shows what changed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const FILE = fileURLToPath(new URL('../../../public/briefings/forecasts.json', import.meta.url));

export const readForecasts = () => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { items: [], noTest: {} });

export function saveForecasts({ items, noTest }) {
  const sorted = [...items].sort((a, b) => a.country.localeCompare(b.country) || Number(/\d+$/.exec(a.id)[0]) - Number(/\d+$/.exec(b.id)[0]));
  writeFileSync(FILE, `{"items": [\n${sorted.map((f) => JSON.stringify(f)).join(',\n')}\n],\n"noTest": {\n${Object.entries(noTest).sort().map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}}\n`);
}
