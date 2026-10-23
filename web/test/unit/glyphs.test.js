import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PbfReader } from 'pbf';
import { describe, expect, it } from 'vitest';
// why: the ranges that the prefetch loads (style-assets.js) are the range files here
import { GLYPH_RANGES as RANGES } from '../../src/style-assets.js';

const FONTS = join(import.meta.dirname, '../../public/fonts');
const SAMPLE_BORDERS = join(import.meta.dirname, '../../public/sample/borders');
const REFERENCE = join(import.meta.dirname, '../fixtures/ofm-noto-sans-italic-0-255.pbf');
// why: every fontstack folder in public/fonts, so a new stack is checked against GLYPH_RANGES too
const FONTSTACKS = readdirSync(FONTS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const GLYPH_FIELDS = [undefined, 'id', 'bitmap', 'width', 'height', 'left', 'top', 'advance'];

/** True when the code point belongs to the range file "a-b". */
function inRange(id, range) {
  const [a, b] = range.split('-').map(Number);
  return id >= a && id <= b;
}

/** Decodes a MapLibre glyph PBF into { name, range, glyphs: Map<id, glyph> }. */
function decode(file) {
  const out = { glyphs: new Map() };
  const readGlyph = (tag, g, pbf) => {
    const key = GLYPH_FIELDS[tag];
    if (key === 'bitmap') g.bitmap = pbf.readBytes();
    else if (key === 'left' || key === 'top') g[key] = pbf.readSVarint();
    else if (key) g[key] = pbf.readVarint();
  };
  const readStack = (tag, _, pbf) => {
    if (tag === 1) out.name = pbf.readString();
    else if (tag === 2) out.range = pbf.readString();
    else if (tag === 3) {
      const g = pbf.readMessage(readGlyph, {});
      out.glyphs.set(g.id, g);
    }
  };
  new PbfReader(readFileSync(file)).readFields((tag, _, pbf) => tag === 1 && pbf.readMessage(readStack, null), null);
  return out;
}

describe('glyph PBFs', () => {
  it('has every range file for every fontstack, with the Latin-1 glyphs', () => {
    expect(FONTSTACKS.length).toBeGreaterThanOrEqual(7); // why: the folders were found
    for (const stack of FONTSTACKS) {
      for (const range of RANGES) {
        const file = join(FONTS, stack, `${range}.pbf`);
        expect(existsSync(file), `${stack} ${range}`).toBe(true);
        const pbf = decode(file);
        expect(pbf.name).toBe(stack);
        expect(pbf.range).toBe(range);
        expect([...pbf.glyphs.keys()].filter((id) => !inRange(id, range)), `${stack} ${range}`).toEqual([]);
      }
      expect(decode(join(FONTS, stack, '0-255.pbf')).glyphs.size, stack).toBeGreaterThanOrEqual(180);
      // why: the prefetch asks for each range of GLYPH_RANGES, so no more and no fewer files
      const files = readdirSync(join(FONTS, stack)).filter((f) => f.endsWith('.pbf')).map((f) => f.slice(0, -4));
      expect(files.sort(), stack).toEqual([...RANGES].sort());
    }
  });

  it('has a glyph for each character of the sample border names', () => {
    const chars = new Set();
    for (const file of readdirSync(SAMPLE_BORDERS).filter((f) => /\.(lines|areas)\.json$/.test(f))) {
      const { features } = JSON.parse(readFileSync(join(SAMPLE_BORDERS, file), 'utf8'));
      for (const f of features) for (const c of f.properties.name ?? '') chars.add(c.codePointAt(0));
    }
    expect(chars.size).toBeGreaterThan(40);
    for (const stack of ['Noto Sans Italic', 'EB Garamond Regular']) {
      const ids = new Set(RANGES.flatMap((range) => [...decode(join(FONTS, stack, `${range}.pbf`)).glyphs.keys()]));
      const missing = [...chars].filter((id) => !ids.has(id)).map((id) => String.fromCodePoint(id));
      expect(missing, stack).toEqual([]);
    }
  });

  it('has an SDF bitmap with a 3 px buffer for each drawn glyph', () => {
    for (const g of decode(join(FONTS, 'EB Garamond Regular', '0-255.pbf')).glyphs.values()) {
      if (g.width === 0) expect(g.bitmap).toBeUndefined();
      else expect(g.bitmap.length).toBe((g.width + 6) * (g.height + 6));
    }
  });

  it('matches the OpenFreeMap Noto Sans Italic metrics', () => {
    const ours = decode(join(FONTS, 'Noto Sans Italic', '0-255.pbf')).glyphs;
    const ref = decode(REFERENCE).glyphs;
    for (const char of ['A', 'g', 'T', 'é']) {
      const a = ours.get(char.codePointAt(0));
      const b = ref.get(char.codePointAt(0));
      expect(Math.abs(a.advance - b.advance), `${char} advance`).toBeLessThanOrEqual(1);
      expect(Math.abs(a.left - b.left), `${char} left`).toBeLessThanOrEqual(1);
      expect(Math.abs(a.top - b.top), `${char} top`).toBeLessThanOrEqual(2);
      expect(Math.abs(a.width - b.width), `${char} width`).toBeLessThanOrEqual(2);
      expect(Math.abs(a.height - b.height), `${char} height`).toBeLessThanOrEqual(2);
    }
  });
});
