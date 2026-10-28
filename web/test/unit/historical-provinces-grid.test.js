import { describe, it, expect } from 'vitest'
import {
  makeGrid,
  rasterisePolygons,
  rasteriseLines,
  snapSeed,
  fillProvinces,
  traceLines,
  labelPoints,
} from '../../scripts/historical-provinces/grid.mjs'

// why: one 1° x 1° domain from (10, 10) to (11, 11) at res 0.01 (100 x 100 cells) unless a test says otherwise
const UNIT = [10, 10, 11, 11]
const rect = (w, s, e, n) => [[[w, s], [e, s], [e, n], [w, n], [w, s]]]
const cellAt = (grid, lon, lat) => grid.yOf(lat) * grid.W + grid.xOf(lon)
const at = (grid, labels, lon, lat) => labels[cellAt(grid, lon, lat)]
const seed = (grid, label, lon, lat) => ({ label, cell: cellAt(grid, lon, lat) })
const count = (array, value) => array.reduce((n, v) => n + (v === value ? 1 : 0), 0)
const sum = (array) => array.reduce((n, v) => n + v, 0)

/** A grid over `box` with the polygons rasterised as the domain, and empty `fixed` and `barrier` layers. */
function scene(box, polygons) {
  const grid = makeGrid(box)
  const domain = new Uint8Array(grid.size)
  rasterisePolygons(grid, polygons, domain, 1)
  return { grid, domain, fixed: new Uint16Array(grid.size), barrier: new Uint8Array(grid.size) }
}

/** Runs the fill of a scene; caps default to 800 km for labels 1 to 3. */
function run(s, seeds, caps = [0, 800, 800, 800], extra = {}) {
  return fillProvinces(s.grid, { domain: s.domain, fixed: s.fixed, barrier: s.barrier, seeds, caps, ...extra })
}

/** A label array painted by a function of the cell (x, y). */
function paint(grid, fn) {
  const labels = new Uint16Array(grid.size)
  for (let y = 0; y < grid.H; y++) for (let x = 0; x < grid.W; x++) labels[y * grid.W + x] = fn(x, y)
  return labels
}

/** The cells reachable from `start` by 8-neighbour steps that never enter a barrier cell. */
function reach(grid, barrier, start) {
  const seen = new Uint8Array(grid.size)
  const stack = [start]
  seen[start] = 1
  while (stack.length) {
    const i = stack.pop()
    const x = i % grid.W
    const y = (i / grid.W) | 0
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= grid.W || yy >= grid.H) continue
        const j = yy * grid.W + xx
        if (!seen[j] && !barrier[j]) {
          seen[j] = 1
          stack.push(j)
        }
      }
    }
  }
  return seen
}

/** The 8-connected parts of the labels by a plain flood fill: [{ label, cells, area }] in row order of their first cell. */
function partsOf(grid, labels) {
  const seen = new Uint8Array(grid.size)
  const parts = []
  for (let first = 0; first < grid.size; first++) {
    if (labels[first] === 0 || seen[first]) continue
    const cells = []
    const stack = [first]
    seen[first] = 1
    while (stack.length) {
      const i = stack.pop()
      cells.push(i)
      const x = i % grid.W
      const y = (i / grid.W) | 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= grid.W || yy >= grid.H) continue
          const j = yy * grid.W + xx
          if (!seen[j] && labels[j] === labels[first]) {
            seen[j] = 1
            stack.push(j)
          }
        }
      }
    }
    parts.push({ label: labels[first], cells, area: sum(cells.map((i) => grid.cellArea((i / grid.W) | 0))) })
  }
  return parts
}

const southToNorth = (line) => [line.coordinates[0], line.coordinates.at(-1)].sort((p, q) => p[1] - q[1])
const dist = (p, lon, lat) => Math.hypot(p[0] - lon, p[1] - lat)

describe('makeGrid', () => {
  it('gives cell centres and areas', () => {
    const grid = makeGrid(UNIT)
    expect(grid.W).toBe(100)
    expect(grid.H).toBe(100)
    expect(grid.size).toBe(10000)
    expect(grid.lonOf(0)).toBeCloseTo(10.005, 9)
    expect(grid.latOf(0)).toBeCloseTo(10.995, 9)
    expect(grid.xOf(10.5)).toBe(50)
    expect(grid.yOf(10.5)).toBe(50)
    const expected = 1.1132 * Math.cos((10.5 * Math.PI) / 180) * 1.1057
    expect(Math.abs(grid.cellArea(50) / expected - 1)).toBeLessThan(0.001)
  })

  it('maps cell centres back to their cells and keeps points outside the box outside', () => {
    const grid = makeGrid(UNIT)
    for (const x of [0, 17, 99]) expect(grid.xOf(grid.lonOf(x))).toBe(x)
    for (const y of [0, 42, 99]) expect(grid.yOf(grid.latOf(y))).toBe(y)
    expect(grid.xOf(9.95)).toBeLessThan(0)
    expect(grid.xOf(11.05)).toBeGreaterThanOrEqual(100)
    expect(grid.yOf(11.05)).toBeLessThan(0)
    expect(grid.yOf(9.95)).toBeGreaterThanOrEqual(100)
  })

  it('takes a coordinate written on a cell edge as the cell east and south of the edge', () => {
    // why: 10.29 is 28.999999999999915 cells from 10 in floating point, but as written it is the west edge of cell 29
    const grid = makeGrid(UNIT)
    expect(grid.xOf(10.29)).toBe(29)
    expect(grid.xOf(10.3)).toBe(30)
    expect(grid.yOf(10.55)).toBe(45)
    expect(grid.yOf(10.7)).toBe(30)
  })

  it('refuses a box with no cell', () => {
    expect(() => makeGrid([10, 10, 10, 11])).toThrow(RangeError)
    expect(() => makeGrid([10, 11, 11, 10])).toThrow(RangeError)
    expect(() => makeGrid([10, 10, 11, 11], 0)).toThrow(RangeError)
  })

  it('takes another resolution and offset', () => {
    const grid = makeGrid([-2, 40, 2, 42], 0.05)
    expect(grid.W).toBe(80)
    expect(grid.H).toBe(40)
    expect(grid.lonOf(0)).toBeCloseTo(-1.975, 9)
    expect(grid.latOf(39)).toBeCloseTo(40.025, 9)
    // a cell at 42 degrees is narrower than one at 40 degrees
    expect(grid.cellArea(0)).toBeLessThan(grid.cellArea(39))
  })
})

describe('rasterisePolygons', () => {
  it('fills holes out', () => {
    const grid = makeGrid(UNIT)
    const out = new Uint8Array(grid.size)
    const square = [[10, 10], [11, 10], [11, 11], [10, 11], [10, 10]]
    const hole = [[10.4, 10.4], [10.4, 10.6], [10.6, 10.6], [10.6, 10.4], [10.4, 10.4]]
    expect(rasterisePolygons(grid, [[square, hole]], out, 1)).toBe(9600)
    expect(count(out, 1)).toBe(9600)
    expect(out[cellAt(grid, 10.5, 10.5)]).toBe(0)
    expect(out[cellAt(grid, 10.3, 10.5)]).toBe(1)
  })

  it('takes a ring that is not closed, and either direction', () => {
    const grid = makeGrid(UNIT)
    const open = new Uint8Array(grid.size)
    const reversed = new Uint8Array(grid.size)
    expect(rasterisePolygons(grid, [[[[10.2, 10.2], [10.6, 10.2], [10.6, 10.7], [10.2, 10.7]]]], open, 1)).toBe(40 * 50)
    expect(rasterisePolygons(grid, [[[[10.2, 10.2], [10.2, 10.7], [10.6, 10.7], [10.6, 10.2], [10.2, 10.2]]]], reversed, 1)).toBe(40 * 50)
    expect(open).toEqual(reversed)
  })

  it('joins polygons of a list and counts each cell once', () => {
    const grid = makeGrid(UNIT)
    const out = new Uint8Array(grid.size)
    const set = rasterisePolygons(grid, [rect(10, 10, 10.5, 11), rect(10.25, 10, 10.75, 11)], out, 3)
    expect(set).toBe(75 * 100)
    expect(count(out, 3)).toBe(75 * 100)
  })

  it('lets onlyIf refuse cells', () => {
    const grid = makeGrid(UNIT)
    const out = new Uint8Array(grid.size)
    rasterisePolygons(grid, [rect(10, 10, 10.5, 11)], out, 1)
    const set = rasterisePolygons(grid, [rect(10.25, 10, 10.75, 11)], out, 2, (i) => out[i] === 0)
    expect(set).toBe(25 * 100)
    expect(count(out, 1)).toBe(50 * 100)
    expect(count(out, 2)).toBe(25 * 100)
    expect(out[cellAt(grid, 10.3, 10.5)]).toBe(1)
    expect(out[cellAt(grid, 10.6, 10.5)]).toBe(2)
  })

  it('clips a polygon to the grid', () => {
    const grid = makeGrid(UNIT)
    const out = new Uint8Array(grid.size)
    expect(rasterisePolygons(grid, [rect(9.5, 9.5, 10.5, 10.5)], out, 1)).toBe(50 * 50)
    expect(rasterisePolygons(grid, [rect(20, 20, 21, 21)], out, 1)).toBe(0)
    expect(rasterisePolygons(grid, [rect(-20, -20, -19, -19)], out, 1)).toBe(0)
    expect(rasterisePolygons(grid, [], out, 1)).toBe(0)
    // a polygon far larger than the grid covers all of it
    expect(rasterisePolygons(grid, [rect(-1000, -1000, 1000, 1000)], out, 2)).toBe(10000)
  })

  it('follows slanted edges', () => {
    const grid = makeGrid(UNIT)
    const out = new Uint8Array(grid.size)
    // the lower-left half of the square: about 5,000 cells
    const set = rasterisePolygons(grid, [[[[10, 10], [11, 10], [10, 11], [10, 10]]]], out, 1)
    expect(Math.abs(set - 5000)).toBeLessThan(100)
    expect(out[cellAt(grid, 10.2, 10.2)]).toBe(1)
    expect(out[cellAt(grid, 10.8, 10.8)]).toBe(0)
    expect(out[cellAt(grid, 10.1, 10.85)]).toBe(1)
    expect(out[cellAt(grid, 10.9, 10.15)]).toBe(0)
  })

  it('keeps even crossings when vertices lie on row centres', () => {
    const grid = makeGrid(UNIT)
    const out = new Uint8Array(grid.size)
    // base and apex on cell-centre rows (10.405 and 10.505): about 100 cells, none outside the box of the triangle
    const set = rasterisePolygons(grid, [[[[10.5, 10.505], [10.4, 10.405], [10.6, 10.405], [10.5, 10.505]]]], out, 1)
    expect(set).toBeGreaterThan(80)
    expect(set).toBeLessThan(125)
    let outside = 0
    for (let i = 0; i < out.length; i++) {
      if (!out[i]) continue
      const lon = grid.lonOf(i % grid.W)
      const lat = grid.latOf((i / grid.W) | 0)
      if (lon < 10.39 || lon > 10.61 || lat < 10.39 || lat > 10.52) outside++
    }
    expect(outside).toBe(0)
  })
})

describe('rasteriseLines', () => {
  it('marks two cells across a straight line', () => {
    const grid = makeGrid(UNIT)
    const horizontal = new Uint8Array(grid.size)
    rasteriseLines(grid, [[[9.8, 10.5], [11.2, 10.5]]], horizontal)
    expect(count(horizontal, 1)).toBe(2 * 100)
    const vertical = new Uint8Array(grid.size)
    rasteriseLines(grid, [[[10.5, 9.8], [10.5, 11.2]]], vertical)
    expect(count(vertical, 1)).toBe(2 * 100)
    // the two marked columns are the ones either side of the line
    expect(vertical[cellAt(grid, 10.495, 10.3)]).toBe(1)
    expect(vertical[cellAt(grid, 10.505, 10.3)]).toBe(1)
    expect(vertical[cellAt(grid, 10.485, 10.3)]).toBe(0)
    expect(vertical[cellAt(grid, 10.515, 10.3)]).toBe(0)
  })

  it('leaves no way across for an 8-neighbour step, at any slope', () => {
    // each line runs from edge to edge and has the north-west corner on one side and the south-east corner on the other
    const lines = {
      shallow: [[9.9, 10.15], [11.1, 10.85]],
      steep: [[10.1, 9.9], [10.9, 11.1]],
      diagonal: [[9.8, 10.0], [11.0, 11.2]],
      'two segments': [[9.9, 10.3], [10.5, 10.62], [11.1, 10.35]],
    }
    for (const [name, line] of Object.entries(lines)) {
      const grid = makeGrid(UNIT)
      const barrier = new Uint8Array(grid.size)
      rasteriseLines(grid, [line], barrier)
      const northWest = cellAt(grid, 10.005, 10.995)
      const southEast = cellAt(grid, 10.995, 10.005)
      expect(barrier[northWest], name).toBe(0)
      expect(barrier[southEast], name).toBe(0)
      const seen = reach(grid, barrier, northWest)
      expect(count(seen, 1), `${name}: a whole side is reached`).toBeGreaterThan(1000)
      expect(seen[southEast], `${name}: the far side is cut off`).toBe(0)
    }
  })

  it('works with a closed ring, lines outside the grid, an empty line and a lone point', () => {
    const grid = makeGrid(UNIT)
    const barrier = new Uint8Array(grid.size)
    rasteriseLines(grid, [[[10.6, 10.6], [10.9, 10.6], [10.9, 10.9], [10.6, 10.9], [10.6, 10.6]]], barrier)
    const inside = reach(grid, barrier, cellAt(grid, 10.75, 10.75))
    expect(inside[cellAt(grid, 10.75, 10.75)]).toBe(1)
    expect(inside[cellAt(grid, 10.2, 10.2)]).toBe(0)
    const before = count(barrier, 1)
    rasteriseLines(grid, [[[20, 20], [21, 21]], [], [[10.7, 10.7]]], barrier)
    expect(count(barrier, 1)).toBe(before + 4)
  })
})

describe('snapSeed', () => {
  const domainOf = (grid) => {
    const domain = new Uint8Array(grid.size)
    rasterisePolygons(grid, [rect(10, 10, 11, 11)], domain, 1)
    return domain
  }

  it('snaps a coastal capital', () => {
    const grid = makeGrid([9, 10, 12, 11])
    const domain = domainOf(grid)
    const taken = new Uint8Array(grid.size)
    const cell = snapSeed(grid, domain, taken, 9.95, 10.5)
    expect(cell).toBeGreaterThanOrEqual(0)
    expect(domain[cell]).toBe(1)
    expect(grid.lonOf(cell % grid.W)).toBeCloseTo(10.005, 6)
    expect(Math.abs(grid.latOf((cell / grid.W) | 0) - 10.5)).toBeLessThan(0.011)
    expect(snapSeed(grid, domain, taken, 9.0, 10.5)).toBe(-1)
  })

  it('snaps from a point outside the grid', () => {
    const grid = makeGrid(UNIT)
    const domain = domainOf(grid)
    const taken = new Uint8Array(grid.size)
    const cell = snapSeed(grid, domain, taken, 9.95, 10.5)
    expect(grid.lonOf(cell % grid.W)).toBeCloseTo(10.005, 6)
    expect(snapSeed(grid, domain, taken, 9.0, 10.5)).toBe(-1)
    expect(snapSeed(grid, domain, taken, Number.NaN, 10.5)).toBe(-1)
  })

  it('gives the cell itself when it is free', () => {
    const grid = makeGrid(UNIT)
    const domain = domainOf(grid)
    const taken = new Uint8Array(grid.size)
    expect(snapSeed(grid, domain, taken, 10.5, 10.5)).toBe(cellAt(grid, 10.5, 10.5))
  })

  it('does not take a taken cell', () => {
    const grid = makeGrid(UNIT)
    const domain = domainOf(grid)
    const taken = new Uint8Array(grid.size)
    const own = cellAt(grid, 10.5, 10.5)
    taken[own] = 1
    const cell = snapSeed(grid, domain, taken, 10.5, 10.5)
    expect(cell).not.toBe(own)
    const apart = Math.abs((cell % grid.W) - (own % grid.W)) + Math.abs(((cell / grid.W) | 0) - ((own / grid.W) | 0))
    expect(apart).toBe(1)
  })

  it('takes the nearest by Euclid distance, not the first ring that has a cell', () => {
    const grid = makeGrid([0, 0, 1, 1])
    const domain = new Uint8Array(grid.size)
    const taken = new Uint8Array(grid.size)
    const from = { x: 50, y: 50 }
    domain[(from.y + 5) * grid.W + (from.x + 5)] = 1 // ring 5, 7.07 cells away
    domain[from.y * grid.W + (from.x + 6)] = 1 // ring 6, 6 cells away
    const cell = snapSeed(grid, domain, taken, grid.lonOf(from.x), grid.latOf(from.y))
    expect(cell).toBe(from.y * grid.W + from.x + 6)
  })

  it('looks only as far as maxCells', () => {
    const grid = makeGrid([0, 0, 1, 1])
    const domain = new Uint8Array(grid.size)
    const taken = new Uint8Array(grid.size)
    domain[50 * grid.W + 70] = 1 // 20 cells east of (50, 50)
    const lon = grid.lonOf(50)
    const lat = grid.latOf(50)
    expect(snapSeed(grid, domain, taken, lon, lat)).toBe(50 * grid.W + 70)
    expect(snapSeed(grid, domain, taken, lon, lat, 19)).toBe(-1)
    expect(snapSeed(grid, domain, taken, lon, lat, 20)).toBe(50 * grid.W + 70)
  })
})

describe('fillProvinces', () => {
  it('two seeds split the domain halfway', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    const { labels, capped } = run(s, [seed(s.grid, 1, 10.25, 10.5), seed(s.grid, 2, 10.75, 10.5)])
    expect(at(s.grid, labels, 10.45, 10.5)).toBe(1)
    expect(at(s.grid, labels, 10.55, 10.5)).toBe(2)
    expect(labels.includes(0)).toBe(false)
    expect(Math.abs(count(labels, 1) - 5000)).toBeLessThan(150)
    expect(count(labels, 1) + count(labels, 2)).toBe(10000)
    expect(capped.size).toBe(0)
  })

  it('a barrier moves the split to the barrier', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    rasteriseLines(s.grid, [[[10.3, 9.9], [10.3, 11.1]]], s.barrier)
    const { labels } = run(s, [seed(s.grid, 1, 10.25, 10.5), seed(s.grid, 2, 10.75, 10.5)])
    expect(at(s.grid, labels, 10.29, 10.5)).toBe(1)
    expect(at(s.grid, labels, 10.32, 10.5)).toBe(2)
    // the split follows the barrier from edge to edge
    for (let y = 0; y < s.grid.H; y++) {
      expect(labels[y * s.grid.W + 27]).toBe(1)
      expect(labels[y * s.grid.W + 33]).toBe(2)
    }
    expect(labels.includes(0)).toBe(false)
  })

  it('land behind a barrier with no seed goes to the nearest seed across it', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    rasteriseLines(s.grid, [[[10.6, 10.6], [10.9, 10.6], [10.9, 10.9], [10.6, 10.9], [10.6, 10.6]]], s.barrier)
    const { labels } = run(s, [seed(s.grid, 1, 10.2, 10.2), seed(s.grid, 2, 10.75, 10.45)])
    expect(at(s.grid, labels, 10.75, 10.75)).toBe(2)
    expect(labels.includes(0)).toBe(false)
    // the whole closed square is label 2: its entrance is nearer from the south
    for (const [lon, lat] of [[10.65, 10.65], [10.85, 10.65], [10.65, 10.85], [10.85, 10.85]]) {
      expect(at(s.grid, labels, lon, lat)).toBe(2)
    }
  })

  it('a shape spreads at most its cap', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    rasterisePolygons(s.grid, [rect(10, 10, 10.2, 11)], s.fixed, 1)
    const { labels, capped } = run(s, [], [0, 50])
    expect(at(s.grid, labels, 10.5, 10.5)).toBe(1) // about 33 km
    expect(at(s.grid, labels, 10.8, 10.5)).toBe(0) // about 66 km
    expect(capped.has(1)).toBe(true)
    // the fixed cells and a band of about 50 km beyond them: 20 + 45 columns
    expect(Math.abs(count(labels, 1) - 65 * 100)).toBeLessThan(150)
  })

  it('a fixed cell is never relabelled when a seed sits next to it', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    rasterisePolygons(s.grid, [rect(10, 10, 10.2, 11)], s.fixed, 1)
    const next = snapSeed(s.grid, s.domain, s.fixed, 10.195, 10.5)
    expect(next).toBe(cellAt(s.grid, 10.205, 10.5))
    const { labels } = run(s, [{ label: 2, cell: next }], [0, 50, 800])
    let relabelled = 0
    for (let i = 0; i < s.fixed.length; i++) if (s.fixed[i] && labels[i] !== s.fixed[i]) relabelled++
    expect(relabelled).toBe(0)
    expect(labels[next]).toBe(2)
    // the seed holds its own row to the far side; the shape only the rows far from the seed, up to 50 km
    expect(at(s.grid, labels, 10.5, 10.5)).toBe(2)
    expect(at(s.grid, labels, 10.8, 10.5)).toBe(2)
    expect(at(s.grid, labels, 10.25, 10.05)).toBe(1)
  })

  it('a seed that cannot start is ignored', () => {
    const s = scene(UNIT, [rect(10, 10, 10.5, 11)])
    rasterisePolygons(s.grid, [rect(10, 10, 10.1, 11)], s.fixed, 1)
    const { labels } = run(s, [
      { label: 2, cell: cellAt(s.grid, 10.05, 10.5) }, // on a fixed cell
      { label: 2, cell: cellAt(s.grid, 10.8, 10.5) }, // outside the domain
      { label: 2, cell: -1 }, // not placed
      { label: 3, cell: cellAt(s.grid, 10.3, 10.5) },
      { label: 2, cell: cellAt(s.grid, 10.3, 10.5) }, // the cell of label 3: the first seed keeps it
    ])
    expect(count(labels, 2)).toBe(0)
    expect(at(s.grid, labels, 10.3, 10.5)).toBe(3)
    expect(at(s.grid, labels, 10.05, 10.5)).toBe(1)
    expect(at(s.grid, labels, 10.8, 10.5)).toBe(0)
  })

  it('a seed spreads at most its cap, not counting the barrier cost', () => {
    const strip = () => scene([10, 10, 16, 11], [rect(10, 10.4, 16, 10.6)])
    const plain = strip()
    const a = run(plain, [seed(plain.grid, 1, 10.1, 10.5)], [0, 300])
    expect(at(plain.grid, a.labels, 12.5, 10.5)).toBe(1) // about 263 km
    expect(at(plain.grid, a.labels, 13.0, 10.5)).toBe(0) // about 317 km
    expect(a.capped.has(1)).toBe(true)

    const walled = strip()
    rasteriseLines(walled.grid, [[[11, 10.3], [11, 10.7]]], walled.barrier)
    const b = run(walled, [seed(walled.grid, 1, 10.1, 10.5)], [0, 300])
    expect(at(walled.grid, b.labels, 11.5, 10.5)).toBe(1)
    expect(at(walled.grid, b.labels, 12.5, 10.5)).toBe(1)
    expect(at(walled.grid, b.labels, 13.0, 10.5)).toBe(0)
    expect(b.capped.has(1)).toBe(true)
    // the same cells as without the barrier: it changes the cost of a path, not its length
    expect(count(b.labels, 1)).toBe(count(a.labels, 1))
  })

  it('scales the east-west step by the latitude', () => {
    // at 60 degrees north a degree of longitude is about 56 km and a degree of latitude 111 km
    const s = scene([10, 55, 20, 65], [rect(10, 55, 20, 65)])
    const { labels } = run(s, [seed(s.grid, 1, 15, 60)], [0, 100])
    expect(at(s.grid, labels, 16.5, 60)).toBe(1) // 1.5 degrees east: about 84 km
    expect(at(s.grid, labels, 17.0, 60)).toBe(0) // 2 degrees east: about 111 km
    expect(at(s.grid, labels, 13.5, 60)).toBe(1)
    expect(at(s.grid, labels, 15, 60.8)).toBe(1) // 0.8 degrees north: about 88 km
    expect(at(s.grid, labels, 15, 61.0)).toBe(0) // 1 degree north: about 111 km
    expect(at(s.grid, labels, 15, 59.2)).toBe(1)
  })

  it('goes on past costs larger than the bucket ring, over two barriers', () => {
    const s = scene([10, 10, 16, 11], [rect(10, 10.4, 16, 10.6)])
    rasteriseLines(s.grid, [[[11, 10.3], [11, 10.7]], [[12, 10.3], [12, 10.7]]], s.barrier)
    const { labels } = run(s, [seed(s.grid, 1, 10.1, 10.5)], [0, 300])
    expect(at(s.grid, labels, 11.5, 10.5)).toBe(1)
    expect(at(s.grid, labels, 12.5, 10.5)).toBe(1)
    expect(at(s.grid, labels, 13.0, 10.5)).toBe(0)
  })

  it('gives the same labels with a small penalty and so a small bucket ring', () => {
    const s = scene([10, 10, 16, 11], [rect(10, 10.4, 16, 10.6)])
    const seeds = [seed(s.grid, 1, 10.1, 10.5), seed(s.grid, 2, 15.9, 10.5)]
    const big = run(s, seeds, [0, 800, 800])
    const small = run(s, seeds, [0, 800, 800], { penaltyKm: 1 })
    expect(small.labels).toEqual(big.labels)
    expect(at(s.grid, big.labels, 12.0, 10.5)).toBe(1)
    expect(at(s.grid, big.labels, 14.0, 10.5)).toBe(2)
  })

  it('an island without a seed stays empty', () => {
    const s = scene([10, 10, 13, 11], [rect(10, 10, 11, 11), rect(12.0, 10.4, 12.2, 10.6)])
    const { labels, capped } = run(s, [seed(s.grid, 1, 10.5, 10.5)], [0, 800])
    expect(at(s.grid, labels, 12.1, 10.5)).toBe(0)
    let islandCells = 0
    let islandLabelled = 0
    for (let i = 0; i < labels.length; i++) {
      if (s.grid.lonOf(i % s.grid.W) < 11.5) continue
      islandCells += s.domain[i]
      islandLabelled += labels[i] ? 1 : 0
    }
    expect(islandCells).toBe(20 * 20)
    expect(islandLabelled).toBe(0)
    expect(count(labels, 1)).toBe(100 * 100)
    expect(capped.size).toBe(0) // no label was stopped by its cap
  })

  it('treats a label without a cap as unlimited and no sources as an empty fill', () => {
    const s = scene([10, 10, 16, 11], [rect(10, 10.4, 16, 10.6)])
    const { labels, capped } = run(s, [seed(s.grid, 1, 10.1, 10.5)], [])
    expect(count(labels, 1)).toBe(sum(s.domain))
    expect(capped.size).toBe(0)
    const none = run(s, [], [0, 800])
    expect(none.labels.every((v) => v === 0)).toBe(true)
    expect(none.capped.size).toBe(0)
  })

  it('takes the cost of entering a barrier from penaltyKm', () => {
    const make = (extra) => {
      const s = scene(UNIT, [rect(10, 10, 11, 11)])
      rasteriseLines(s.grid, [[[10.3, 9.9], [10.3, 11.1]]], s.barrier)
      return { s, ...run(s, [seed(s.grid, 1, 10.25, 10.5), seed(s.grid, 2, 10.75, 10.5)], [0, 800, 800], extra) }
    }
    // with no cost the barrier does nothing: the split stays halfway, east of the barrier
    const free = make({ penaltyKm: 0 })
    expect(at(free.s.grid, free.labels, 10.32, 10.5)).toBe(1)
    expect(at(free.s.grid, free.labels, 10.45, 10.5)).toBe(1)
    expect(at(free.s.grid, free.labels, 10.55, 10.5)).toBe(2)
    // a cost of 20 km moves the split half of it (10 km) towards the first seed: the first seed still crosses
    const some = make({ penaltyKm: 20 })
    expect(at(some.s.grid, some.labels, 10.36, 10.5)).toBe(1)
    expect(at(some.s.grid, some.labels, 10.45, 10.5)).toBe(2)
    // a cost of 100 km holds the split at the barrier
    const much = make({ penaltyKm: 100 })
    expect(at(much.s.grid, much.labels, 10.29, 10.5)).toBe(1)
    expect(at(much.s.grid, much.labels, 10.32, 10.5)).toBe(2)
  })

  it('refuses a seed label that does not fit a label and a cost that is not a distance', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    expect(() => run(s, [{ label: 0, cell: 5000 }])).toThrow(RangeError)
    expect(() => run(s, [{ label: 65536, cell: 5000 }])).toThrow(RangeError)
    expect(() => run(s, [{ label: 1.5, cell: 5000 }])).toThrow(RangeError)
    expect(() => run(s, [], [0, 800], { penaltyKm: -1 })).toThrow(RangeError)
    expect(() => run(s, [], [0, 800], { penaltyKm: Number.NaN })).toThrow(RangeError)
  })

  it('refuses a cost that is not finite: its ring of buckets would never end', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    expect(() => run(s, [], [0, 800], { penaltyKm: Number.POSITIVE_INFINITY })).toThrow(RangeError)
  })

  it('needs only a domain and seeds', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    const { labels, capped } = fillProvinces(s.grid, { domain: s.domain, seeds: [seed(s.grid, 1, 10.5, 10.5)] })
    expect(count(labels, 1)).toBe(10000)
    expect(capped.size).toBe(0)
  })

  it('the fill is deterministic', () => {
    const make = () => {
      const s = scene(UNIT, [rect(10, 10, 11, 11)])
      rasteriseLines(s.grid, [[[10.6, 10.6], [10.9, 10.6], [10.9, 10.9], [10.6, 10.9], [10.6, 10.6]]], s.barrier)
      rasterisePolygons(s.grid, [rect(10, 10, 10.1, 11)], s.fixed, 3)
      return run(s, [seed(s.grid, 1, 10.2, 10.2), seed(s.grid, 2, 10.75, 10.45)])
    }
    const first = make()
    const second = make()
    expect(second.labels).toEqual(first.labels)
    expect([...second.capped]).toEqual([...first.capped])
  })
})

describe('traceLines', () => {
  it('gives the line between two provinces', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    const { labels } = run(s, [seed(s.grid, 1, 10.25, 10.5), seed(s.grid, 2, 10.75, 10.5)])
    const lines = traceLines(s.grid, labels, { fixed: s.fixed, barrier: s.barrier })
    expect(lines).toHaveLength(1)
    expect(lines[0].approx).toBe(true)
    const [south, north] = southToNorth(lines[0])
    expect(dist(south, 10.5, 10)).toBeLessThan(0.02)
    expect(dist(north, 10.5, 11)).toBeLessThan(0.02)
    for (const [lon] of lines[0].coordinates) expect(Math.abs(lon - 10.5)).toBeLessThan(0.02)
  })

  it('flags the line along a barrier as sourced', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    rasteriseLines(s.grid, [[[10.3, 9.9], [10.3, 11.1]]], s.barrier)
    const { labels } = run(s, [seed(s.grid, 1, 10.25, 10.5), seed(s.grid, 2, 10.75, 10.5)])
    const lines = traceLines(s.grid, labels, { fixed: s.fixed, barrier: s.barrier })
    expect(lines).toHaveLength(1)
    expect(lines[0].approx).toBe(false)
    for (const [lon] of lines[0].coordinates) expect(Math.abs(lon - 10.31)).toBeLessThan(0.02)
    const [south, north] = southToNorth(lines[0])
    expect(Math.abs(south[1] - 10)).toBeLessThan(0.02)
    expect(Math.abs(north[1] - 11)).toBeLessThan(0.02)
  })

  it('flags the line between two exact shapes as sourced', () => {
    const s = scene(UNIT, [rect(10, 10, 11, 11)])
    rasterisePolygons(s.grid, [rect(10, 10, 10.5, 11)], s.fixed, 1)
    rasterisePolygons(s.grid, [rect(10.5, 10, 11, 11)], s.fixed, 2)
    const { labels } = run(s, [], [0, 50, 50])
    expect(labels).toEqual(s.fixed)
    const lines = traceLines(s.grid, labels, { fixed: s.fixed, barrier: s.barrier })
    expect(lines).toHaveLength(1)
    expect(lines[0].approx).toBe(false)
    const [south, north] = southToNorth(lines[0])
    expect(dist(south, 10.5, 10)).toBeLessThan(0.02)
    expect(dist(north, 10.5, 11)).toBeLessThan(0.02)
  })

  it('draws no line where a province meets empty land or the edge of the domain', () => {
    const grid = makeGrid(UNIT)
    const labels = paint(grid, (x) => (x < 40 ? 1 : x < 60 ? 0 : 2))
    expect(traceLines(grid, labels, {})).toEqual([])
    expect(traceLines(grid, new Uint16Array(grid.size).fill(1))).toEqual([])
  })

  it('ends three lines at the same point where three provinces meet', () => {
    const grid = makeGrid([0, 0, 0.2, 0.2])
    const labels = paint(grid, (x, y) => (x < 10 ? 1 : y < 10 ? 2 : 3))
    const lines = traceLines(grid, labels, {})
    expect(lines).toHaveLength(3)
    // the corner at x = 10, y = 10 cells: lon 0.1, lat 0.1
    for (const line of lines) {
      const ends = [line.coordinates[0], line.coordinates.at(-1)]
      expect(ends.some((p) => p[0] === 0.1 && p[1] === 0.1)).toBe(true)
    }
  })

  it('closes the line round a province inside another', () => {
    const grid = makeGrid([0, 0, 0.3, 0.3])
    const labels = paint(grid, (x, y) => (x >= 10 && x < 20 && y >= 10 && y < 20 ? 2 : 1))
    const lines = traceLines(grid, labels, {})
    expect(lines).toHaveLength(1)
    const ring = lines[0].coordinates
    expect(ring[0]).toEqual(ring.at(-1))
    expect(ring.length).toBeGreaterThan(8)
    for (const [lon, lat] of ring) {
      expect(lon).toBeGreaterThanOrEqual(0.1)
      expect(lon).toBeLessThanOrEqual(0.2)
      expect(lat).toBeGreaterThanOrEqual(0.1)
      expect(lat).toBeLessThanOrEqual(0.2)
    }
    // the four corners of the square are cut
    for (const [lon, lat] of [[0.1, 0.1], [0.1, 0.2], [0.2, 0.1], [0.2, 0.2]]) {
      expect(ring.some((p) => p[0] === lon && p[1] === lat)).toBe(false)
    }
  })

  it('straightens a 45 degree staircase, but keeps a real jog', () => {
    const grid = makeGrid(UNIT)
    // the corners of a staircase of one-cell steps lie 0.71 cell from the line through its ends: within 0.75
    const stairs = traceLines(grid, paint(grid, (x, y) => (x < y + 20 ? 1 : 2)), {})
    expect(stairs).toHaveLength(1)
    expect(stairs[0].coordinates).toHaveLength(2)
    const [north, east] = southToNorth(stairs[0]).reverse()
    expect(dist(north, 10.2, 11)).toBeLessThan(0.002)
    expect(dist(east, 11, 10.2)).toBeLessThan(0.002)
    // a jog of 3 cells half way down is a corner of the border
    const jog = traceLines(grid, paint(grid, (x, y) => (x < (y < 50 ? 40 : 43) ? 1 : 2)), {})
    expect(jog).toHaveLength(1)
    expect(jog[0].coordinates.length).toBeGreaterThan(4)
    expect(jog[0].coordinates.some(([lon, lat]) => Math.abs(lat - 10.5) < 0.02 && lon > 10.405 && lon < 10.425)).toBe(true)
  })

  it('keeps the ring of a one-cell province a ring', () => {
    const grid = makeGrid([0, 0, 0.2, 0.2])
    const labels = paint(grid, (x, y) => (x === 10 && y === 10 ? 2 : 1))
    const lines = traceLines(grid, labels, {})
    expect(lines).toHaveLength(1)
    const ring = lines[0].coordinates
    expect(ring[0]).toEqual(ring.at(-1))
    // the shoelace area of the ring is not zero: it did not collapse into a line
    let twice = 0
    for (let k = 0; k + 1 < ring.length; k++) twice += ring[k][0] * ring[k + 1][1] - ring[k + 1][0] * ring[k][1]
    expect(Math.abs(twice / 2)).toBeGreaterThan(5e-5)
  })

  it('cuts a ring where the flag changes', () => {
    const grid = makeGrid([0, 0, 0.3, 0.3])
    const labels = paint(grid, (x, y) => (x >= 10 && x < 20 && y >= 10 && y < 20 ? 2 : 1))
    const fixed = new Uint16Array(grid.size)
    // the west 6 columns of the island are an exact shape: its outline (the west side and the first 6 cells of
    // the north and south sides) is sourced, the rest of the outline is not
    for (let y = 10; y < 20; y++) for (let x = 10; x < 16; x++) fixed[y * grid.W + x] = 2
    const lines = traceLines(grid, labels, { fixed })
    expect(lines.map((l) => l.approx).sort()).toEqual([false, true])
    // the two lines share both end points, the corners (0.16, 0.2) and (0.16, 0.1)
    const ends = lines.flatMap((l) => [l.coordinates[0], l.coordinates.at(-1)].map((p) => p.join(',')))
    expect(ends.sort()).toEqual(['0.16,0.1', '0.16,0.1', '0.16,0.2', '0.16,0.2'])
  })

  it('ends four lines at one point where four provinces meet crosswise', () => {
    const grid = makeGrid([0, 0, 0.02, 0.02])
    const lines = traceLines(grid, paint(grid, (x, y) => ((x + y) % 2 === 0 ? 1 : 2)), {})
    expect(lines).toHaveLength(4)
    for (const line of lines) {
      const ends = [line.coordinates[0], line.coordinates.at(-1)]
      expect(ends.some((p) => p[0] === 0.01 && p[1] === 0.01)).toBe(true)
    }
  })

  it('smooths a bend, keeps the ends and rounds to 0.001 degrees', () => {
    const grid = makeGrid([0, 0, 0.3, 0.3])
    // an L-shaped border: province 1 is the north-west quarter, province 2 the rest
    const labels = paint(grid, (x, y) => (x >= 15 || y >= 15 ? 2 : 1))
    const lines = traceLines(grid, labels, {})
    expect(lines).toHaveLength(1)
    const points = lines[0].coordinates
    expect(points.length).toBeGreaterThan(4)
    for (const [lon, lat] of points) {
      expect(Math.round(lon * 1000) / 1000).toBe(lon)
      expect(Math.round(lat * 1000) / 1000).toBe(lat)
    }
    // the corner (lon 0.15, lat 0.15) is cut off; the ends stay on the grid edges
    expect(points.some(([lon, lat]) => lon === 0.15 && lat === 0.15)).toBe(false)
    const [west, east] = [points[0], points.at(-1)].sort((p, q) => p[0] - q[0])
    expect(west).toEqual([0, 0.15])
    expect(east).toEqual([0.15, 0.3])
  })

  it('gives a short run the flag of the run next to it, and keeps a long one', () => {
    const grid = makeGrid([0, 0, 1, 1]) // a vertical border of 100 cells, about 110 km
    const labels = paint(grid, (x) => (x < 50 ? 1 : 2))

    const shortRun = new Uint16Array(grid.size)
    for (const y of [40, 41]) shortRun[y * grid.W + 49] = 1 // 2 cells: about 2 km of exact shape
    const merged = traceLines(grid, labels, { fixed: shortRun })
    expect(merged).toHaveLength(1)
    expect(merged[0].approx).toBe(true)

    const longRun = new Uint16Array(grid.size)
    for (let y = 40; y < 60; y++) longRun[y * grid.W + 49] = 1 // 20 cells: about 22 km
    const split = traceLines(grid, labels, { fixed: longRun })
    expect(split.map((l) => l.approx)).toEqual([true, false, true])
    const [south, north] = southToNorth(split[1])
    expect(Math.abs(south[1] - 0.4)).toBeLessThan(0.002)
    expect(Math.abs(north[1] - 0.6)).toBeLessThan(0.002)
    // the three lines meet end to end: two outer ends, two shared points
    const ends = split.flatMap((l) => [l.coordinates[0], l.coordinates.at(-1)].map((p) => p.join(',')))
    expect(new Set(ends).size).toBe(4)
  })

  it('takes a barrier within 2 cells of the border cells as a source, and none farther', () => {
    const grid = makeGrid([0, 0, 1, 1])
    const labels = paint(grid, (x) => (x < 50 ? 1 : 2)) // the border lies between cells 49 and 50
    const column = (x) => {
      const barrier = new Uint8Array(grid.size)
      for (let y = 0; y < grid.H; y++) barrier[y * grid.W + x] = 1
      return barrier
    }
    expect(traceLines(grid, labels, { barrier: column(47) })[0].approx).toBe(false) // 2 cells from cell 49
    expect(traceLines(grid, labels, { barrier: column(52) })[0].approx).toBe(false) // 2 cells from cell 50
    expect(traceLines(grid, labels, { barrier: column(46) })[0].approx).toBe(true) // 3 cells from cell 49
    expect(traceLines(grid, labels, { barrier: column(53) })[0].approx).toBe(true) // 3 cells from cell 50
  })
})

describe('labelPoints', () => {
  it('finds the middle and the area', () => {
    const grid = makeGrid(UNIT)
    const whole = labelPoints(grid, new Uint16Array(grid.size).fill(1))
    const point = whole.get(1)
    expect(dist([point.lon, point.lat], 10.5, 10.5)).toBeLessThan(0.02)
    expect(Number.isInteger(point.area)).toBe(true)
    expect(Math.abs(point.area / 12102 - 1)).toBeLessThan(0.005)

    // a big square and a small one: the point is in the big one, the area is both
    const squares = paint(grid, (x, y) => ((x >= 10 && x < 70 && y >= 10 && y < 70) || (x >= 80 && x < 90 && y >= 80 && y < 90) ? 1 : 0))
    const p = labelPoints(grid, squares).get(1)
    expect(p.lon).toBeGreaterThan(10.1)
    expect(p.lon).toBeLessThan(10.7)
    expect(p.lat).toBeGreaterThan(10.3)
    expect(p.lat).toBeLessThan(10.9)
    expect(p.area).toBeGreaterThan(4300)
    expect(p.area).toBeLessThan(4700)

    // a province under 2,000 km2 is absent (900 cells: about 1,100 km2), unless the limit is lower
    const small = paint(grid, (x, y) => (x >= 10 && x < 40 && y >= 10 && y < 40 ? 1 : 0))
    expect(labelPoints(grid, small).has(1)).toBe(false)
    expect(labelPoints(grid, small, 1000).has(1)).toBe(true)
  })

  it('treats the other provinces as edges too', () => {
    const grid = makeGrid(UNIT)
    const points = labelPoints(grid, paint(grid, (x) => (x < 50 ? 1 : 2)))
    expect([...points.keys()]).toEqual([1, 2])
    expect(points.get(1).area + points.get(2).area).toBeGreaterThan(12000)
    // the deepest cells of the west half are x 24 and 25 in rows 24 to 75 (25 cells = 75 from the border and the
    // edge), those of the east half x 74 and 75: the first in row order is (24, 24), and (74, 24)
    expect(points.get(1).lon).toBeCloseTo(grid.lonOf(24), 9)
    expect(points.get(1).lat).toBeCloseTo(grid.latOf(24), 9)
    expect(points.get(2).lon).toBeCloseTo(grid.lonOf(74), 9)
    expect(points.get(2).lat).toBeCloseTo(grid.latOf(24), 9)
    // the same with the provinces one above the other: rows 24 and 25 in the north, 74 and 75 in the south
    const stacked = labelPoints(grid, paint(grid, (x, y) => (y < 50 ? 1 : 2)))
    expect(stacked.get(1).lon).toBeCloseTo(grid.lonOf(24), 9)
    expect(stacked.get(1).lat).toBeCloseTo(grid.latOf(24), 9)
    expect(stacked.get(2).lon).toBeCloseTo(grid.lonOf(24), 9)
    expect(stacked.get(2).lat).toBeCloseTo(grid.latOf(74), 9)
  })

  it('puts the point of a ring-shaped province on the ring', () => {
    const grid = makeGrid(UNIT)
    const ring = paint(grid, (x, y) => (x >= 5 && x < 95 && y >= 5 && y < 95 && !(x >= 30 && x < 70 && y >= 30 && y < 70) ? 1 : 0))
    const p = labelPoints(grid, ring).get(1)
    expect(ring[cellAt(grid, p.lon, p.lat)]).toBe(1)
  })

  it('goes to the first of the cells tied for the farthest, in row order', () => {
    const grid = makeGrid(UNIT)
    const block = paint(grid, (x, y) => (x >= 10 && x < 14 && y >= 20 && y < 24 ? 1 : 0))
    const p = labelPoints(grid, block, 0).get(1)
    expect(p.lon).toBeCloseTo(grid.lonOf(11), 9)
    expect(p.lat).toBeCloseTo(grid.latOf(21), 9)
  })

  it('gives each province its own point and leaves empty land out', () => {
    const grid = makeGrid(UNIT)
    const points = labelPoints(grid, paint(grid, (x, y) => (y < 40 ? 3 : y < 60 ? 0 : 7)), 0)
    expect([...points.keys()].sort((a, b) => a - b)).toEqual([3, 7])
    expect(points.get(3).lat).toBeGreaterThan(10.6)
    expect(points.get(7).lat).toBeLessThan(10.4)
  })

  it('puts the point in the largest part, not in the deepest one', () => {
    // a thin strip of 250 x 10 cells (about 3,000 km2) and a compact square of 30 x 30 (about 1,090 km2), far apart:
    // the square is the deeper part (45 against 15) but the strip is the larger
    const grid = makeGrid([10, 10, 13, 11]) // 300 x 100 cells
    const strip = (x, y) => x >= 5 && x < 255 && y >= 45 && y < 55
    const square = (x, y) => x >= 262 && x < 292 && y >= 60 && y < 90
    const p = labelPoints(grid, paint(grid, (x, y) => (strip(x, y) || square(x, y) ? 1 : 0))).get(1)
    // the deepest cells of the strip are rows 49 and 50 from x 9 to 250: the first in row order is (9, 49)
    expect(p.lon).toBeCloseTo(grid.lonOf(9), 9)
    expect(p.lat).toBeCloseTo(grid.latOf(49), 9)
    // the area is that of both parts
    expect(p.area).toBeGreaterThan(4050)
    expect(p.area).toBeLessThan(4180)
  })

  it('joins parts that touch at a corner, and keeps parts one cell apart separate', () => {
    const grid = makeGrid(UNIT)
    const squareAt = (x0, y0, w, h) => (x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h
    const compact = squareAt(60, 60, 24, 25) // 600 cells, the deepest part (36)
    // two squares of 400 cells meet at the corner (24, 24) / (25, 25): one part of 800 cells, larger than the compact one
    const touching = [squareAt(5, 5, 20, 20), squareAt(25, 25, 20, 20), compact]
    const joined = labelPoints(grid, paint(grid, (x, y) => (touching.some((f) => f(x, y)) ? 1 : 0)), 0).get(1)
    expect(joined.lon).toBeCloseTo(grid.lonOf(14), 9) // the first deepest cell of the first square
    expect(joined.lat).toBeCloseTo(grid.latOf(14), 9)
    // the same when the second square lies to the south-west: they meet at (25, 24) / (24, 25)
    const mirrored = [squareAt(25, 5, 20, 20), squareAt(5, 25, 20, 20), compact]
    const other = labelPoints(grid, paint(grid, (x, y) => (mirrored.some((f) => f(x, y)) ? 1 : 0)), 0).get(1)
    expect(other.lon).toBeCloseTo(grid.lonOf(34), 9)
    expect(other.lat).toBeCloseTo(grid.latOf(14), 9)
    // one cell farther apart they are two parts of 400 cells, and the compact one of 600 is the largest
    const apart = [squareAt(5, 5, 20, 20), squareAt(26, 26, 20, 20), compact]
    const split = labelPoints(grid, paint(grid, (x, y) => (apart.some((f) => f(x, y)) ? 1 : 0)), 0).get(1)
    expect(split.lon).toBeCloseTo(grid.lonOf(71), 9) // rows 71 to 73 and x 71 and 72 are the deepest: first (71, 71)
    expect(split.lat).toBeCloseTo(grid.latOf(71), 9)
  })

  it('goes to the first of two parts of equal area, and counts both in the area', () => {
    const grid = makeGrid(UNIT)
    const left = (x, y) => x >= 10 && x < 40 && y >= 40 && y < 70
    const right = (x, y) => x >= 60 && x < 90 && y >= 40 && y < 70
    // each part is 900 cells (about 1,090 km2), under the 2,000 km2 limit; the label together is over it
    const p = labelPoints(grid, paint(grid, (x, y) => (left(x, y) || right(x, y) ? 1 : 0))).get(1)
    expect(p.lon).toBeCloseTo(grid.lonOf(24), 9) // x 24 and 25, rows 54 and 55 are the deepest: first (24, 54)
    expect(p.lat).toBeCloseTo(grid.latOf(54), 9)
    expect(p.area).toBeGreaterThan(2100)
    expect(p.area).toBeLessThan(2260)
  })

  it('always puts the point in a largest 8-connected part, as a plain flood fill finds the parts', () => {
    // pseudo-random label maps of three labels and empty land, with many small parts and ties of area
    let state = 2026
    const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
    for (let round = 0; round < 150; round++) {
      const grid = makeGrid([10, 10, 10.16, 10.12]) // 16 x 12 cells
      const labels = paint(grid, () => (random() < 0.4 ? 0 : 1 + Math.floor(random() * 3)))
      const parts = partsOf(grid, labels)
      const points = labelPoints(grid, labels, 0)
      expect([...points.keys()].sort()).toEqual([...new Set(parts.map((part) => part.label))].sort())
      for (const [label, point] of points) {
        const own = parts.filter((part) => part.label === label)
        const cell = cellAt(grid, point.lon, point.lat)
        expect(labels[cell]).toBe(label)
        const holding = own.find((part) => part.cells.includes(cell))
        expect(holding.area).toBeGreaterThanOrEqual(Math.max(...own.map((part) => part.area)) * (1 - 1e-9))
        expect(Math.abs(point.area - sum(own.map((part) => part.area)))).toBeLessThanOrEqual(1)
      }
    }
  })
})
