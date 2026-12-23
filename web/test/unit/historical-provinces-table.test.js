import { describe, it, expect } from 'vitest'
import {
  BARRIER_SETS,
  activeProvinces,
  barrierSetFor,
  domainPolygons,
  pointInPolygon,
  splitAreas,
  validateTable,
} from '../../scripts/historical-provinces/table.mjs'

const RULERS = [
  'Roman Republic',
  'Rome',
  'Roman Empire',
  'Rome (Constantinus)',
  'Rome (Maximian)',
  'Rome (Galerius)',
  'Rome (Diocletianus)',
  'Western Roman Empire',
  'Eastern Roman Empire',
]

/** A valid table in the format of spec section 7, with the barrier list of Rome; `changes` replace top-level keys. */
function table(changes = {}) {
  return {
    state: 'Rome',
    rulers: [...RULERS],
    barriers: [
      { from: 72, to: 293, set: 'awmc-200' },
      { from: 293, to: 641, set: 'awmc-late' },
    ],
    provinces: [
      { id: 'aegyptus', name: 'Aegyptus', en: 'Egypt', qid: 'Q202311', from: -29, to: 298, ohm: [2849193] },
      { id: 'asia', name: 'Asia', en: 'Asia', qid: 'Q210718', from: -132, to: 297, seeds: [[27.34, 37.94]], note: 'capital Ephesus' },
    ],
    ...changes,
  }
}

describe('validateTable', () => {
  it('a valid table passes', () => {
    expect(validateTable(table())).toEqual([])
    // both a shape and seeds, a maxKm, no qid, no barriers key: all allowed
    const t = table({
      provinces: [
        { id: 'sardinia', name: 'Sardinia et Corsica', en: 'Sardinia and Corsica', from: -237, to: 455, ohm: [7], seeds: [[9.11, 39.22], [9.45, 42.0]], maxKm: 300 },
      ],
    })
    delete t.barriers
    expect(validateTable(t)).toEqual([])
  })

  describe('errors name the bad entry', () => {
    // [what is wrong, how to break a valid table, one error that starts with the entry and says what is wrong]
    const defects = [
      ['a duplicate id', (t) => t.provinces.push({ ...t.provinces[1], name: 'Asia Altera' }), /^province "asia": duplicate id/],
      ['from equal to to', (t) => (t.provinces[0].to = -29), /^province "aegyptus": from -29 is not before to -29/],
      ['from after to', (t) => (t.provinces[1].from = 400), /^province "asia": from 400 is not before to 297/],
      ['a year that is not whole', (t) => (t.provinces[1].to = 297.5), /^province "asia": to must be a whole year/],
      ['a name with a digit', (t) => (t.provinces[1].name = 'Asia 2'), /^province "asia": name "Asia 2" must use/],
      ['a name with a diacritic', (t) => (t.provinces[1].name = 'As\u00eda'), /^province "asia": name "As\u00eda" must use/],
      ['a name with a double space', (t) => (t.provinces[1].name = 'Asia  Minor'), /^province "asia": name "Asia {2}Minor" must use/],
      ['a name with the prefix Provincia', (t) => (t.provinces[1].name = 'Provincia Asia'), /^province "asia": name "Provincia Asia" must not start with "Provincia "/],
      ['a numbered region', (t) => (t.provinces[1].name = 'Regio I'), /^province "asia": name "Regio I" is a numbered region/],
      ['no English name', (t) => delete t.provinces[1].en, /^province "asia": en must be a non-empty string/],
      ['a qid that is not an item', (t) => (t.provinces[1].qid = '210718'), /^province "asia": qid "210718" is not a Wikidata item/],
      ['neither seeds nor ohm', (t) => delete t.provinces[1].seeds, /^province "asia": needs seeds, ohm or units/],
      ['empty seeds and no ohm', (t) => (t.provinces[1].seeds = []), /^province "asia": needs seeds, ohm or units/],
      ['a seed east of lon 80', (t) => (t.provinces[1].seeds = [[80.5, 37.94]]), /^province "asia": seed \[80\.5, 37\.94\] is outside lon -30\.\.80, lat 0\.\.65/],
      ['a seed west of lon -30', (t) => (t.provinces[1].seeds = [[27.34, 37.94], [-30.01, 40]]), /^province "asia": seed \[-30\.01, 40\] is outside/],
      ['a seed south of lat 0', (t) => (t.provinces[1].seeds = [[27.34, -0.5]]), /^province "asia": seed \[27\.34, -0\.5\] is outside/],
      ['a seed north of lat 65', (t) => (t.provinces[1].seeds = [[27.34, 65.01]]), /^province "asia": seed \[27\.34, 65\.01\] is outside/],
      ['a seed that is not a pair of numbers', (t) => (t.provinces[1].seeds = [['27.34', 37.94]]), /^province "asia": seed \["27\.34",37\.94\] is not \[lon, lat\]/],
      ['a maxKm of zero', (t) => (t.provinces[1].maxKm = 0), /^province "asia": maxKm must be a positive number/],
      ['a negative maxKm', (t) => (t.provinces[1].maxKm = -50), /^province "asia": maxKm must be a positive number/],
      ['a maxKm that is text', (t) => (t.provinces[1].maxKm = '300'), /^province "asia": maxKm must be a positive number/],
      ['a maxKm that is not finite', (t) => (t.provinces[1].maxKm = Number.POSITIVE_INFINITY), /^province "asia": maxKm must be a positive number/],
      ['an ohm id that is not a relation id', (t) => (t.provinces[0].ohm = [2849193, 0]), /^province "aegyptus": ohm must be a list of relation ids/],
      ['an ohm that is not a list', (t) => (t.provinces[0].ohm = 2849193), /^province "aegyptus": ohm must be a list of relation ids/],
      ['an unknown barrier set', (t) => (t.barriers[1].set = 'awmc-300'), /^barriers\[1\]: unknown set "awmc-300"/],
      ['overlapping barrier periods', (t) => (t.barriers[1].from = 200), /^barriers\[1\] \(awmc-late, 200 to 641\) overlaps barriers\[0\] \(awmc-200, 72 to 293\)/],
      ['a barrier that ends before it starts', (t) => (t.barriers[0].to = 72), /^barriers\[0\]: from 72 is not before to 72/],
    ]
    it.each(defects)('%s', (_what, edit, pattern) => {
      const t = table()
      edit(t)
      const errors = validateTable(t)
      expect(errors).toHaveLength(1)
      expect(errors[0]).toMatch(pattern)
    })
  })

  it('takes the barrier periods in any order, and finds an overlap in any order', () => {
    const t = table()
    t.barriers.reverse()
    expect(validateTable(t)).toEqual([])
    t.barriers[0].from = 200 // now barriers[0] is awmc-late from 200, and barriers[1] is awmc-200 from 72 to 293
    expect(validateTable(t)).toEqual(['barriers[0] (awmc-late, 200 to 641) overlaps barriers[1] (awmc-200, 72 to 293)'])
  })

  it('finds a period that overlaps a longer one, also when a short period lies between them', () => {
    const t = table({
      barriers: [
        { from: 0, to: 100, set: 'awmc-200' },
        { from: 10, to: 20, set: 'awmc-late' },
        { from: 30, to: 40, set: 'awmc-200' },
      ],
    })
    expect(validateTable(t)).toEqual([
      'barriers[1] (awmc-late, 10 to 20) overlaps barriers[0] (awmc-200, 0 to 100)',
      'barriers[2] (awmc-200, 30 to 40) overlaps barriers[0] (awmc-200, 0 to 100)',
    ])
  })

  it('names an entry without an id by its place in the list', () => {
    const t = table()
    delete t.provinces[1].id
    expect(validateTable(t)).toEqual(['provinces[1]: id must be a non-empty string'])
  })

  it('reports every defect of an entry, and of the table', () => {
    const t = table({ state: '', rulers: [] })
    t.provinces[1].name = 'Asia 2'
    t.provinces[1].maxKm = 0
    const errors = validateTable(t)
    expect(errors).toHaveLength(4)
    expect(errors[0]).toMatch(/^state must be/)
    expect(errors[1]).toMatch(/^rulers must be/)
    expect(errors.filter((e) => e.startsWith('province "asia"'))).toHaveLength(2)
  })

  it('does not throw on a table that is not a table', () => {
    for (const bad of [null, undefined, 42, 'Rome', []]) expect(validateTable(bad)).toEqual(['the table is not an object'])
    expect(validateTable({ state: 'Rome', rulers: ['Rome'] })[0]).toMatch(/provinces must be a list/)
  })

  it('takes a table with its own box, groups of modern units and bridges', () => {
    const china = table({
      box: [70, 15, 145, 56],
      bridges: { 2694526: [[[125.7, 40.8], [131, 41.3], [134.5, 53.6]]] },
      provinces: [
        { id: 'henan', name: 'Henan', en: 'Henan', from: 1644, to: 1912, units: ['CN-41'] },
        { id: 'outer-mongolia', name: 'Outer Mongolia', en: 'Outer Mongolia', from: 1691, to: 1912, units: ['MN', 'BIH-4802'], maxKm: 80 },
        { id: 'sili', name: 'Sili', en: 'Sili', from: -105, to: 220, seeds: [[108.9, 34.3]] },
      ],
    })
    expect(validateTable(china)).toEqual([])
    // without the box a seed in China is a typing mistake
    expect(validateTable({ ...china, box: undefined }).join('\n')).toMatch(/province "sili": seed \[108\.9, 34\.3\] is outside lon -30\.\.80/)
  })

  it('names the defects of the box, the units, the bridges and an "across" table', () => {
    const units = (list) => [{ id: 'x', name: 'X', en: 'X', from: 1, to: 2, units: list }]
    expect(validateTable(table({ box: [10, 20, 5, 30] }))).toContain('box must be [west, south, east, north]')
    expect(validateTable(table({ provinces: units(['Turkey']) })).join()).toMatch(/province "x": units must be a list of codes/)
    expect(validateTable(table({ provinces: units('GE') })).join()).toMatch(/units must be a list/)
    for (const bridges of [[], { x: [] }, { 12: [[1, 2]] }, { 12: [[[1, 2]]] }]) {
      expect(validateTable(table({ bridges })).join(), JSON.stringify(bridges)).toMatch(/bridges must give a list of lines/)
    }
    expect(validateTable(table({ across: 'yes' }))).toContain('across must be true or false')
    // a capital alone cannot place a unit that lies across the borders of states
    expect(validateTable(table({ across: true })).join()).toMatch(/province "asia": needs ohm or units/)
  })

  it('knows the two barrier sets', () => {
    expect(BARRIER_SETS).toEqual(['awmc-200', 'awmc-late'])
  })
})

describe('activeProvinces', () => {
  const t = table({
    provinces: [
      { id: 'ended', name: 'Ended', en: 'Ended', from: 50, to: 117, seeds: [[10, 40]] },
      { id: 'starts', name: 'Starts', en: 'Starts', from: 117, to: 200, seeds: [[11, 40]] },
      { id: 'long', name: 'Long', en: 'Long', from: -300, to: 700, seeds: [[12, 40]] },
      { id: 'later', name: 'Later', en: 'Later', from: 118, to: 300, seeds: [[13, 40]] },
      { id: 'before', name: 'Before', en: 'Before', from: -50, to: -10, seeds: [[14, 40]] },
    ],
  })

  it('keeps from <= year < to, in table order', () => {
    expect(activeProvinces(t, 117).map((p) => p.id)).toEqual(['starts', 'long'])
    expect(activeProvinces(t, 116).map((p) => p.id)).toEqual(['ended', 'long'])
    expect(activeProvinces(t, 118).map((p) => p.id)).toEqual(['starts', 'long', 'later'])
    expect(activeProvinces(t, -300).map((p) => p.id)).toEqual(['long'])
    expect(activeProvinces(t, 700)).toEqual([])
  })

  it('gives the entries themselves', () => {
    expect(activeProvinces(t, 117)[0]).toBe(t.provinces[1])
  })
})

describe('barrierSetFor', () => {
  it('gives the set of the period, or null', () => {
    const t = table()
    expect(barrierSetFor(t, 100)).toBe('awmc-200')
    expect(barrierSetFor(t, 50)).toBeNull()
    expect(barrierSetFor(t, 300)).toBe('awmc-late')
  })

  it('has from included and to excluded', () => {
    const t = table()
    expect(barrierSetFor(t, 71)).toBeNull()
    expect(barrierSetFor(t, 72)).toBe('awmc-200')
    expect(barrierSetFor(t, 292)).toBe('awmc-200')
    expect(barrierSetFor(t, 293)).toBe('awmc-late')
    expect(barrierSetFor(t, 640)).toBe('awmc-late')
    expect(barrierSetFor(t, 641)).toBeNull()
  })

  it('gives null for a table without barriers', () => {
    const t = table()
    delete t.barriers
    expect(barrierSetFor(t, 100)).toBeNull()
    expect(barrierSetFor(table({ barriers: [] }), 100)).toBeNull()
  })
})

// A GeoJSON Polygon / MultiPolygon area feature of the border data, and the square it covers.
const ring = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]]
const square = (w, s, e, n) => [ring(w, s, e, n)]
const area = (name, ruler, geometry, k = 'area') => ({ type: 'Feature', properties: { k, name, ruler, c: null }, geometry })
const polygon = (w, s, e, n) => ({ type: 'Polygon', coordinates: square(w, s, e, n) })

describe('domainPolygons', () => {
  it('domain joins all rulers', () => {
    const features = [
      area('Rome (Galerius)', 'Rome (Galerius)', polygon(20, 40, 30, 45)),
      area('Persia', 'Persia', polygon(40, 30, 50, 35)),
      area('Rome (Maximian)', 'Rome (Maximian)', { type: 'MultiPolygon', coordinates: [square(0, 36, 10, 44), square(-8, 36, -2, 42)] }),
    ]
    const got = domainPolygons(features, RULERS, [])
    // the polygons of both rulers, in the order of the features; a MultiPolygon gives one polygon per part
    expect(got).toEqual([square(20, 40, 30, 45), square(0, 36, 10, 44), square(-8, 36, -2, 42)])
  })

  it('a client area needs a seed', () => {
    const rome = area('Roman Empire', 'Roman Empire', polygon(0, 30, 20, 45))
    const judea = area('Judea', 'Roman Empire', polygon(34, 31, 36, 33))
    const features = [rome, judea]
    expect(domainPolygons(features, RULERS, [])).toEqual([square(0, 30, 20, 45)])
    expect(domainPolygons(features, RULERS, [[40, 32]])).toEqual([square(0, 30, 20, 45)])
    expect(domainPolygons(features, RULERS, [[40, 32], [35, 32]])).toEqual([square(0, 30, 20, 45), square(34, 31, 36, 33)])
    // the seed may belong to any part of a client area, and then the whole area is in
    const slavs = area('Slavs', 'Eastern Roman Empire', { type: 'MultiPolygon', coordinates: [square(60, 10, 61, 11), square(70, 10, 71, 11)] })
    expect(domainPolygons([slavs], RULERS, [[70.5, 10.5]])).toEqual([square(60, 10, 61, 11), square(70, 10, 71, 11)])
  })

  it('a client area is not taken for a seed in its hole or in another area, nor when its ruler is another', () => {
    const withHole = { type: 'Polygon', coordinates: [ring(30, 30, 40, 40), ring(33, 33, 37, 37)] }
    const client = area('Judea', 'Roman Empire', withHole)
    expect(domainPolygons([client], RULERS, [[35, 35]])).toEqual([])
    expect(domainPolygons([client], RULERS, [[31, 31]])).toEqual([withHole.coordinates])
    const own = area('Roman Empire', 'Roman Empire', polygon(0, 30, 20, 45))
    expect(domainPolygons([own, client], RULERS, [[10, 40]])).toEqual([square(0, 30, 20, 45)])
    // a state of another ruler named like a client is not the state's, with or without a seed
    const foreign = area('Judea', 'Parthia', polygon(34, 31, 36, 33))
    expect(domainPolygons([foreign], RULERS, [[35, 32]])).toEqual([])
  })

  it('takes only areas, and areas with a shape', () => {
    const features = [
      area('Roman Empire', 'Roman Empire', polygon(0, 30, 20, 45), 'line'),
      area('Roman Empire', 'Roman Empire', polygon(0, 30, 20, 45), 'label'),
      area('Roman Empire', 'Roman Empire', null),
      area('Roman Empire', 'Roman Empire', { type: 'Point', coordinates: [5, 40] }),
      { type: 'Feature', properties: {}, geometry: polygon(0, 30, 20, 45) },
      area('Roman Empire', 'Roman Empire', polygon(0, 30, 20, 45)),
    ]
    expect(domainPolygons(features, RULERS, [])).toEqual([square(0, 30, 20, 45)])
  })

  it('an area without a name is a client area', () => {
    const features = [
      { type: 'Feature', properties: { k: 'area', name: null, ruler: 'Roman Empire', c: null }, geometry: polygon(0, 30, 20, 45) },
    ]
    expect(domainPolygons(features, RULERS, [])).toEqual([])
    expect(domainPolygons(features, RULERS, [[10, 40]])).toEqual([square(0, 30, 20, 45)])
  })
})

describe('splitAreas', () => {
  it('gives the domain and the other areas: another state, a people, unclaimed land, a client area that no seed opens', () => {
    const features = [
      area('Roman Empire', 'Roman Empire', polygon(0, 30, 20, 45)),
      area('Judea', 'Roman Empire', polygon(34, 31, 36, 33)), // a client area that the seed opens
      area('Odrysian Kingdom', 'Roman Empire', polygon(24, 41, 28, 43)), // a client area that no seed opens
      area('Parthia', 'Parthia', { type: 'MultiPolygon', coordinates: [square(40, 30, 50, 38), square(52, 30, 54, 32)] }),
      area('Sarmatians', null, polygon(30, 46, 40, 50)), // a people
      area(null, null, polygon(-10, 50, 0, 58)), // unclaimed land
      area('Parthia', 'Parthia', polygon(40, 30, 50, 38), 'label'), // not an area
    ]
    const { domain, other } = splitAreas(features, RULERS, [[35, 32]])
    expect(domain).toEqual([square(0, 30, 20, 45), square(34, 31, 36, 33)])
    expect(other).toEqual([square(24, 41, 28, 43), square(40, 30, 50, 38), square(52, 30, 54, 32), square(30, 46, 40, 50), square(-10, 50, 0, 58)])
    // domainPolygons is the domain of it
    expect(domainPolygons(features, RULERS, [[35, 32]])).toEqual(domain)
  })
})

describe('pointInPolygon', () => {
  const holed = [ring(0, 0, 10, 10), ring(4, 4, 6, 6)]

  it('is even-odd with holes', () => {
    expect(pointInPolygon([2, 2], holed)).toBe(true)
    expect(pointInPolygon([5, 5], holed)).toBe(false) // in the hole
    expect(pointInPolygon([12, 5], holed)).toBe(false)
    expect(pointInPolygon([-1, 5], holed)).toBe(false)
    expect(pointInPolygon([5, 11], holed)).toBe(false)
  })

  it('takes [lon, lat] and a ring that is not closed', () => {
    const open = [[[0, 0], [10, 0], [10, 10], [0, 10]]]
    expect(pointInPolygon([3, 7], open)).toBe(true)
    expect(pointInPolygon([3, 17], open)).toBe(false)
  })

  it('works for a concave polygon', () => {
    // an L: the corner square [5, 10] x [5, 10] is cut out
    const l = [[[0, 0], [10, 0], [10, 5], [5, 5], [5, 10], [0, 10], [0, 0]]]
    expect(pointInPolygon([2, 8], l)).toBe(true)
    expect(pointInPolygon([8, 2], l)).toBe(true)
    expect(pointInPolygon([8, 8], l)).toBe(false)
  })
})
