// Pleiades (https://pleiades.stoa.org, CC BY 3.0): ancient place names with their periods, from the
// pinned CSV files of the isawnyu/pleiades.datasets repository (commit and checksums in files.json).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const COMMIT = '66309de6f9810ecd7c15bdec35ee8c122704cfde'; // 2026-10-19
const RAW = `https://raw.githubusercontent.com/isawnyu/pleiades.datasets/${COMMIT}`;
/** Cache file name → pinned URL. */
export const SOURCES = {
  'pleiades-names.csv': `${RAW}/data/gis/names.csv`,
  'pleiades-places.csv': `${RAW}/data/gis/places.csv`,
  'LICENSE-pleiades': `${RAW}/LICENSE`,
};
// A name that lists alternatives or carries markup is not one usable name.
const NOT_ONE_NAME = /[/;,<>?()[\]]/;

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Downloads the pinned Pleiades files into `cacheDir` when they are missing or their checksum is wrong. */
export async function ensurePleiades(cacheDir, fetch = globalThis.fetch) {
  const pinned = JSON.parse(readFileSync(join(here, 'files.json'), 'utf8'));
  mkdirSync(cacheDir, { recursive: true });
  for (const [file, url] of Object.entries(SOURCES)) {
    const path = join(cacheDir, file);
    if (existsSync(path) && sha256(readFileSync(path)) === pinned[file]) continue;
    console.log(`download ${file}`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (sha256(buf) !== pinned[file]) throw new Error(`${file}: checksum does not match files.json`);
    writeFileSync(`${path}.part`, buf);
    renameSync(`${path}.part`, path);
  }
}

/** RFC 4180 CSV (quoted fields may hold commas, quotes and line breaks) → objects keyed by the header. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (s[i + 1] === '"') field += s[i++];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, k) => [h, r[k] ?? ''])));
}

/** Pleiades historical year (negative = BC, no year 0) → astronomical year; empty or not a number → null. */
function year(v) {
  const y = v.trim() === '' ? NaN : Number(v);
  if (!Number.isFinite(y)) return null;
  return y < 0 ? y + 1 : y;
}

/**
 * Map Pleiades place ID → `{ title, lon, lat, names: [{ name, lang, from, to }] }` from the CSV files
 * in `dir`. Names: geographic names whose association is certain or less certain and whose
 * transcription is complete, in their first romanized form; `from`/`to` are the astronomical years of
 * the name's attested periods (null = open). Places without coordinates or without names are left out.
 */
export function loadPleiades(dir) {
  const places = new Map();
  for (const p of parseCsv(readFileSync(join(dir, 'pleiades-places.csv'), 'utf8'))) {
    if (p.representative_latitude === '' || p.representative_longitude === '') continue;
    places.set(p.id, {
      title: p.title,
      lon: Number(p.representative_longitude),
      lat: Number(p.representative_latitude),
      names: [],
    });
  }
  for (const n of parseCsv(readFileSync(join(dir, 'pleiades-names.csv'), 'utf8'))) {
    const place = places.get(n.place_id);
    const name = n.romanized_form_1.trim();
    if (!place || !name || NOT_ONE_NAME.test(name)) continue;
    if (n.name_type !== 'geographic' || n.transcription_completeness !== 'complete') continue;
    if (n.association_certainty !== 'certain' && n.association_certainty !== 'less-certain') continue;
    place.names.push({ name, lang: n.language_tag, from: year(n.year_after_which), to: year(n.year_before_which) });
  }
  for (const [id, place] of places) if (!place.names.length) places.delete(id);
  return places;
}
