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

// Latin-1 (printable) and Latin Extended-A; the ranges are the PBF files MapLibre asks for.
const RANGES = [
  { name: '0-255', codePoints: [...span(32, 126), ...span(160, 255)] },
  { name: '256-511', codePoints: span(256, 383) },
];

const cacheArg = process.argv.indexOf('--cache');
const cacheDir = cacheArg > 0 ? resolve(process.argv[cacheArg + 1]) : resolve(web, '../../histmap-glyphs-cache');

function span(from, to) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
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
    const base64 = (await cached(url, sum)).toString('base64');
    const dir = join(OUT, stack);
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) if (f.endsWith('.pbf')) rmSync(join(dir, f));
    for (const range of RANGES) {
      const { glyphs, missing, clipped } = await page.evaluate(
        (arg) => window.drawGlyphs(arg),
        { base64, ...faceOf(stack), codePoints: range.codePoints },
      );
      writeFileSync(join(dir, `${range.name}.pbf`), encode(stack, range.name, glyphs));
      const notes = [missing.length && `${missing.length} not in font`, clipped.length && `clipped ${clipped.join(',')}`];
      console.log(`${stack}/${range.name}.pbf: ${glyphs.length} glyphs${notes.filter(Boolean).map((n) => `, ${n}`).join('')}`);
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
