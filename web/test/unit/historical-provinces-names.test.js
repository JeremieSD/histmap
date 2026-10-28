import { describe, expect, it } from 'vitest'
import { createPropertyExpression, featureFilter, latest } from '@maplibre/maplibre-gl-style-spec'
import { LINE_HEIGHT, nameBox, nameSize, textBox } from '../../scripts/historical-provinces/names.mjs'
import { buildEraStyle } from '../../src/era-styles/build.js'
import { ERA_DEFS } from '../../src/era-styles/index.js'
import { PROVINCE_LETTERINGS, PROVINCE_NAME_MAX_WIDTH, PROVINCE_SIZE } from '../../src/provinces.js'

const CTX = { glyphs: 'http://x/{fontstack}/{range}.pbf', dataBase: 'http://x/data/' }
const namesLayer = (era) => buildEraStyle(ERA_DEFS[era], CTX).layers.find((l) => l.id === 'historical-province-names')
const { ptolemaic: PTOLEMAIC, mappa: MAPPA } = PROVINCE_LETTERINGS
/** Both sides of a box are near the given values (floating point sums of advances are not exact). */
const near = (box, width, height) => {
  expect(box.width).toBeCloseTo(width, 9)
  expect(box.height).toBeCloseTo(height, 9)
}

describe('nameSize', () => {
  it('is PROVINCE_SIZE, the text size of the names layers, as MapLibre evaluates it', () => {
    const style = createPropertyExpression(PROVINCE_SIZE, 'text-size', latest.layout_symbol['text-size'])
    expect(style.result).toBe('success')
    for (const zoom of [3, 4, 4.5, 5, 5.5, 6, 7.25, 8, 9, 12]) {
      for (const area of [0, 1999, 20000, 60000, 100000, 499999, 1500000, 4000000]) {
        const want = style.value.evaluate({ zoom }, { type: 1, properties: { area } })
        expect(nameSize(zoom, area), `zoom ${zoom}, ${area} km2`).toBeCloseTo(want, 9)
      }
    }
    // by hand: 11.5 px for 20,000 km2 at zoom 5; 0.9 times 11 px at zoom 4 and below; 1.4 times 15.5 px from zoom 8
    expect(nameSize(5, 20000)).toBeCloseTo(11.5, 9)
    expect(nameSize(3, 0)).toBeCloseTo(9.9, 9)
    expect(nameSize(9, 4000000)).toBeCloseTo(21.7, 9)
  })
})

describe('textBox', () => {
  // letters of 0.5 em, a space of 0.25 em, a letter spacing of 0.1 em: a letter takes 0.6 em, a space 0.35 em
  const advances = new Map([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => [c, 0.5]))
  advances.set(' ', 0.25)
  const box = (text) => textBox(text, { advances, spacing: 0.1, maxWidth: 7, lineHeight: 1.2 })

  it('lays out a short text on one line: the advances and the spacing between the letters', () => {
    near(box('ABCD'), 4 * 0.6 - 0.1, 1.2)
  })

  it('breaks a text wider than the limit at a space, into lines of about the same width', () => {
    // 16 letters and a space are 9.95 em: two lines of 8 letters (4.7 em); a line does not keep its space
    near(box('ABCDEFGH IJKLMNOP'), 8 * 0.6 - 0.1, 2.4)
    // 24 letters and 5 spaces are 16.15 em: three lines of two words (5.05 em), not a full first line
    near(box('ABCD EFGH IJKL MNOP QRST UVWX'), 8 * 0.6 + 0.35 - 0.1, 3.6)
  })

  it('keeps a word that is wider than the limit on one line', () => {
    near(box('ABCDEFGHIJKLMNOP'), 16 * 0.6 - 0.1, 1.2)
  })
})

describe('nameBox', () => {
  // The glyph files of the app, in 24ths of an em. Cinzel Regular: A 17, L 13, P 14, H 20; M 22, E 14, S 11, O 20,
  // T 15, I 8; Y 16, R 16. EB Garamond Italic: S 11, y 10, r 9, i 7, a 12, P 14, m 19, space 5.
  // With the spacing of the Ptolemaic capitals (0.18 em): ALPHA is 81 / 24 + 4 x 0.18 = 4.095 em, MESOPOTAMIA
  // 180 / 24 + 10 x 0.18 = 9.3 em.
  it('is the box of the name in its lettering, at the size of the next zoom and the scale of this one', () => {
    // zoom 5: 512 x 2^5 px round the world, so 360 / 16384 degrees a px; the size of zoom 6 for 20,000 km2 is
    // 11.5 x (1 + 0.4 / 3) = 13.0333 px: 4.095 em are 53.37 px or 1.1727 degrees, one line of 1.2 em 0.3437 degrees
    const box = nameBox('Alpha', 20000, 0, 5, PTOLEMAIC)
    expect(box.hx).toBeCloseTo(1.172715 / 2, 5)
    expect(box.hy).toBeCloseTo(0.343652 / 2, 5)
    // north-south the degrees of the box shrink with the cosine of the latitude (Mercator)
    expect(nameBox('Alpha', 20000, 60, 5, PTOLEMAIC).hy).toBeCloseTo(0.343652 / 4, 5)
    // zoom 4: the size of zoom 5 (11.5 px), 360 / 8192 degrees a px: 9.3 em are 106.95 px or 4.7 degrees
    expect(nameBox('Mesopotamia', 20000, 0, 4, PTOLEMAIC).hx).toBeCloseTo(4.699951 / 2, 5)
  })

  it('lays out each lettering on its own: one line in the Mappa italics can be wider than two lines in capitals', () => {
    // SYRIA PRIMA is 8.09 em in capitals, over 7 em: two lines, the wider PRIMA 77 / 24 + 4 x 0.18 = 3.928 em.
    // Syria Prima in the italics (spacing 0.06 em) is 115 / 24 + 10 x 0.06 = 5.392 em: one line.
    const capitals = nameBox('Syria Prima', 20000, 0, 5, PTOLEMAIC)
    expect(capitals.hx).toBeCloseTo(1.124984 / 2, 5)
    expect(capitals.hy).toBeCloseTo(0.687305 / 2, 5)
    const italics = nameBox('Syria Prima', 20000, 0, 5, MAPPA)
    expect(italics.hx).toBeCloseTo(1.544049 / 2, 5)
    expect(italics.hy).toBeCloseTo(0.343652 / 2, 5)
  })

  it('measures the letterings that the era styles take for their names (PROVINCE_LETTERINGS)', () => {
    expect(Object.keys(PROVINCE_LETTERINGS).sort()).toEqual(['mappa', 'ptolemaic'])
    // the layers keep the line height of MapLibre
    expect(latest.layout_symbol['text-line-height'].default).toBe(LINE_HEIGHT)
    for (const [era, lettering] of Object.entries(PROVINCE_LETTERINGS)) {
      // the era takes its lettering from PROVINCE_LETTERINGS, and its names layer draws with it
      expect(ERA_DEFS[era].provinces, era).toMatchObject(lettering)
      const names = namesLayer(era)
      expect(names.layout['text-font'], era).toEqual([lettering.font])
      expect(names.layout['text-transform'], era).toBe(lettering.upper ? 'uppercase' : 'none')
      expect(names.layout['text-letter-spacing'], era).toBe(lettering.spacing)
      expect(names.layout['text-max-width'], era).toBe(PROVINCE_NAME_MAX_WIDTH)
      expect(names.layout['text-line-height'], era).toBeUndefined()
      // and its names filter reads the fit zoom of its own lettering, not that of another
      const filter = featureFilter(names.filter, 'layers[0].filter')
      const shown = (properties) => filter.filter({ zoom: 6 }, { type: 1, properties: { k: 'plabel', area: 50000, ...properties } })
      expect(shown({ [lettering.fit]: 6 }), era).toBe(true)
      for (const other of Object.values(PROVINCE_LETTERINGS).filter((l) => l !== lettering)) {
        expect(shown({ [other.fit]: 6, [lettering.fit]: 7 }), era).toBe(false)
      }
    }
    // each lettering has a property of its own
    expect(new Set(Object.values(PROVINCE_LETTERINGS).map((l) => l.fit)).size).toBe(2)
  })
})
