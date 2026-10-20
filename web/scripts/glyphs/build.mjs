// Builds MapLibre SDF glyph PBFs for the era styles into public/fonts/<fontstack>/<range>.pbf (spec 3).
// Usage: node scripts/glyphs/build.mjs [--cache <dir>]
// Fonts: TTFs from google/fonts at a pinned commit (fonts.json), drawn with TinySDF in headless Chromium.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { PbfWriter } from 'pbf';

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, '../..');
const fonts = JSON.parse(readFileSync(join(here, 'fonts.json'), 'utf8'));
const OUT = join(web, 'public/fonts');
const ORIGIN = 'http://glyphs.invalid';

// The PBF ranges MapLibre asks for when border and place names use them: Latin-1, Latin Extended-A/B,
// IPA and modifier letters, combining marks and Greek, Latin Extended Additional (Vietnamese), punctuation.
// Each range file is written for every fontstack, also when the font has few or no glyphs in it.
const RANGE_STARTS = [0, 256, 512, 768, 7680, 8192];
// Control, unassigned, surrogate and private-use code points never get a glyph.
const NO_GLYPH = /^[\p{Cc}\p{Cn}\p{Cs}\p{Co}]$/u;

const cacheArg = process.argv.indexOf('--cache');
const cacheDir = cacheArg > 0 ? resolve(process.argv[cacheArg + 1]) : resolve(web, '../../histmap-glyphs-cache');

/** Code points of the font's cmap (formats 4 and 12), read from the TTF bytes. */
function cmapOf(buf) {
  const tables = buf.readUInt16BE(4);
  let cmap;
  for (let i = 0; i < tables; i++) if (buf.toString('latin1', 12 + 16 * i, 16 + 16 * i) === 'cmap') cmap = buf.readUInt32BE(20 + 16 * i);
  const out = new Set();
  for (let i = 0; i < buf.readUInt16BE(cmap + 2); i++) {
    const sub = cmap + buf.readUInt32BE(cmap + 8 + 8 * i);
    const format = buf.readUInt16BE(sub);
    if (format === 4) {
      const segX2 = buf.readUInt16BE(sub + 6);
      const ends = sub + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const offsets = deltas + segX2;
      for (let k = 0; k < segX2; k += 2) {
        const start = buf.readUInt16BE(starts + k);
        const delta = buf.readInt16BE(deltas + k);
        const offset = buf.readUInt16BE(offsets + k);
        for (let c = start; c <= buf.readUInt16BE(ends + k) && c < 0xffff; c++) {
          const raw = offset === 0 ? c : buf.readUInt16BE(offsets + k + offset + 2 * (c - start));
          if (raw !== 0 && ((raw + delta) & 0xffff) !== 0) out.add(c);
        }
      }
    } else if (format === 12) {
      for (let k = 0; k < buf.readUInt32BE(sub + 12); k++) {
        const group = sub + 16 + 12 * k;
        for (let c = buf.readUInt32BE(group); c <= buf.readUInt32BE(group + 4); c++) out.add(c);
      }
    }
  }
  return out;
}

/**
 * Code points of a range that the font can draw by itself: the char, or each part of its canonical
 * decomposition (base letter + combining marks, which the browser composes), is in the cmap.
 * This keeps a system fallback font out where both probe fallbacks of glyph.html would use it.
 */
function drawable(start, cmap) {
  const ids = Array.from({ length: 256 }, (_, i) => start + i);
  return ids.filter((id) => {
    const char = String.fromCodePoint(id);
    if (NO_GLYPH.test(char)) return false;
    return cmap.has(id) || [...char.normalize('NFD')].every((c) => cmap.has(c.codePointAt(0)));
  });
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Contents of a pinned URL, from the cache or downloaded; checks the sha256 when one is given. */
async function cached(url, sum) {
  const path = join(cacheDir, decodeURIComponent(url.split('/').slice(-2).join('-')));
  if (existsSync(path) && (!sum || sha256(readFileSync(path)) === sum)) return readFileSync(path);
  console.log(`download ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sum && sha256(buf) !== sum) throw new Error(`${url}: checksum does not match fonts.json`);
  writeFileSync(`${path}.part`, buf);
  renameSync(`${path}.part`, path);
  return buf;
}

/** CSS weight and style named in a fontstack, as MapLibre reads them ("Oswald SemiBold" -> 600 normal). */
function faceOf(stack) {
  const weights = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700 };
  const word = Object.keys(weights).find((w) => new RegExp(`\\b${w}\\b`).test(stack));
  return { weight: weights[word] ?? 400, style: /\bItalic\b/.test(stack) ? 'italic' : 'normal' };
}

/** Encodes one fontstack range as a MapLibre glyphs PBF. */
function encode(stack, range, glyphs) {
  const pbf = new PbfWriter();
  pbf.writeMessage(1, (_, p) => {
    p.writeStringField(1, stack);
    p.writeStringField(2, range);
    for (const g of glyphs) {
      p.writeMessage(3, (_, q) => {
        q.writeVarintField(1, g.id);
        if (g.bitmap) q.writeBytesField(2, Uint8Array.from(g.bitmap));
        q.writeVarintField(3, g.width);
        q.writeVarintField(4, g.height);
        q.writeSVarintField(5, g.left);
        q.writeSVarintField(6, g.top);
        q.writeVarintField(7, g.advance);
      }, null);
    }
  }, null);
  return pbf.finish();
}

mkdirSync(cacheDir, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const files = {
    '/glyph.html': { path: join(here, 'glyph.html'), contentType: 'text/html' },
    '/tiny-sdf.js': { path: join(web, 'node_modules/@mapbox/tiny-sdf/index.js'), contentType: 'text/javascript' },
  };
  await page.route(`${ORIGIN}/**`, (route) => {
    const file = files[new URL(route.request().url()).pathname];
    return file ? route.fulfill({ path: file.path, contentType: file.contentType }) : route.fulfill({ status: 404 });
  });
  await page.goto(`${ORIGIN}/glyph.html`);
  await page.waitForFunction(() => window.ready === true);

  const licences = new Map();
  for (const [stack, { url, sha256: sum }] of Object.entries(fonts)) {
    const ttf = await cached(url, sum);
    const base64 = ttf.toString('base64');
    const cmap = cmapOf(ttf);
    const dir = join(OUT, stack);
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) if (f.endsWith('.pbf')) rmSync(join(dir, f));
    for (const start of RANGE_STARTS) {
      const range = `${start}-${start + 255}`;
      const { glyphs, missing, clipped } = await page.evaluate(
        (arg) => window.drawGlyphs(arg),
        { base64, ...faceOf(stack), codePoints: drawable(start, cmap) },
      );
      writeFileSync(join(dir, `${range}.pbf`), encode(stack, range, glyphs));
      const notes = [missing.length && `${missing.length} failed the probe`, clipped.length && `clipped ${clipped.join(',')}`];
      console.log(`${stack}/${range}.pbf: ${glyphs.length} glyphs${notes.filter(Boolean).map((n) => `, ${n}`).join('')}`);
    }
    const ofl = url.replace(/[^/]+$/, 'OFL.txt');
    if (!licences.has(ofl)) licences.set(ofl, { stacks: [], text: (await cached(ofl)).toString('utf8').replace(/\r\n/g, '\n') });
    licences.get(ofl).stacks.push(stack);
  }

  const parts = [...licences.entries()].map(([url, { stacks, text }]) => `== ${stacks.join(', ')} (${url})\n\n${text.trim()}\n`);
  writeFileSync(
    join(OUT, 'OFL.txt'),
    [
      'The glyph files in this folder are made from these fonts, under the SIL Open Font License 1.1.',
      'Made by web/scripts/glyphs/build.mjs (SDF glyphs drawn with TinySDF).',
      '',
      ...parts,
    ].join('\n'),
  );
} finally {
  await browser.close();
}
