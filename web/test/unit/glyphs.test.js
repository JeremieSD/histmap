import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PbfReader } from 'pbf';
import { describe, expect, it } from 'vitest';

const FONTS = join(import.meta.dirname, '../../public/fonts');
const REFERENCE = join(import.meta.dirname, '../fixtures/ofm-noto-sans-italic-0-255.pbf');
const FONTSTACKS = [
  'EB Garamond Regular',
  'EB Garamond Italic',
  'Cormorant Garamond SemiBold',
  'Cinzel Regular',
  'UnifrakturMaguntia Regular',
  'Oswald SemiBold',
  'Noto Sans Italic',
];
const GLYPH_FIELDS = [undefined, 'id', 'bitmap', 'width', 'height', 'left', 'top', 'advance'];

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
  it('has both ranges for every fontstack, with the Latin-1 glyphs', () => {
    for (const stack of FONTSTACKS) {
      for (const range of ['0-255', '256-511']) expect(existsSync(join(FONTS, stack, `${range}.pbf`)), `${stack} ${range}`).toBe(true);
      const low = decode(join(FONTS, stack, '0-255.pbf'));
      expect(low.name).toBe(stack);
      expect(low.range).toBe('0-255');
      expect(low.glyphs.size, stack).toBeGreaterThanOrEqual(180);
      expect(decode(join(FONTS, stack, '256-511.pbf')).range).toBe('256-511');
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
