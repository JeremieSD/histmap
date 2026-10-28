import { describe, expect, it } from 'vitest'
import { createPropertyExpression, latest } from '@maplibre/maplibre-gl-style-spec'
import { NAME_LETTERING, nameBox, nameSize, textBox } from '../../scripts/historical-provinces/names.mjs'
import { buildEraStyle } from '../../src/era-styles/build.js'
import { ERA_DEFS } from '../../src/era-styles/index.js'
import { PROVINCE_SIZE } from '../../src/provinces.js'

const CTX = { glyphs: 'http://x/{fontstack}/{range}.pbf', dataBase: 'http://x/data/' }
const namesLayer = (era) => buildEraStyle(ERA_DEFS[era], CTX).layers.find((l) => l.id === 'historical-province-names')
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
  // Cinzel Regular in the glyph files of the app, in 24ths of an em: A 17, L 13, P 14, H 20; M 22, E 14, S 11, O 20,
  // T 15, I 8. With the letter spacing of 0.18 em: ALPHA is 81 / 24 + 4 x 0.18 = 4.095 em, MESOPOTAMIA 180 / 24 +
  // 10 x 0.18 = 9.3 em.
  it('is the box of the name in Cinzel capitals, at the size of the next zoom and the scale of this one', () => {
    // zoom 5: 512 x 2^5 px round the world, so 360 / 16384 degrees a px; the size of zoom 6 for 20,000 km2 is
    // 11.5 x (1 + 0.4 / 3) = 13.0333 px: 4.095 em are 53.37 px or 1.1727 degrees, one line of 1.2 em 0.3437 degrees
    const box = nameBox('Alpha', 20000, 0, 5)
    expect(box.hx).toBeCloseTo(1.172715 / 2, 5)
    expect(box.hy).toBeCloseTo(0.343652 / 2, 5)
    // north-south the degrees of the box shrink with the cosine of the latitude (Mercator)
    expect(nameBox('Alpha', 20000, 60, 5).hy).toBeCloseTo(0.343652 / 4, 5)
    // zoom 4: the size of zoom 5 (11.5 px), 360 / 8192 degrees a px: 9.3 em are 106.95 px or 4.7 degrees
    expect(nameBox('Mesopotamia', 20000, 0, 4).hx).toBeCloseTo(4.699951 / 2, 5)
  })

  it('measures the lettering of the Ptolemaic names layer; the Mappa names wrap the same and are narrower', () => {
    const ptolemaic = namesLayer('ptolemaic')
    expect(ptolemaic.layout['text-font']).toEqual([NAME_LETTERING.font])
    expect(ptolemaic.layout['text-transform']).toBe(NAME_LETTERING.upper ? 'uppercase' : 'none')
    expect(ptolemaic.layout['text-letter-spacing']).toBe(NAME_LETTERING.spacing)
    expect(ptolemaic.layout['text-max-width']).toBe(NAME_LETTERING.maxWidth)
    // the layer keeps the line height of MapLibre
    expect(ptolemaic.layout['text-line-height']).toBeUndefined()
    expect(latest.layout_symbol['text-line-height'].default).toBe(NAME_LETTERING.lineHeight)
    const mappa = namesLayer('mappa')
    expect(mappa.layout['text-max-width']).toBe(NAME_LETTERING.maxWidth)
    expect(mappa.layout['text-line-height']).toBeUndefined()
    expect(mappa.layout['text-letter-spacing']).toBeLessThan(NAME_LETTERING.spacing)
  })
})
