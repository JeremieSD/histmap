import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AWMC_COMMIT, AWMC_SETS, UNITS_FILE, assembleRelation, ensureAwmc, loadOhm, loadUnits, unitIndex } from '../../scripts/historical-provinces/sources.mjs'
import { BARRIER_SETS } from '../../scripts/historical-provinces/table.mjs'

// why: the tests make no network request: every download goes through a fake fetch
const dirs = []
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'histmap-provinces-'))
  dirs.push(dir)
  return dir
}
beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  // why: HISTMAP_UA_CONTACT, when a developer sets it, goes into the User-Agent; the default must be tested without it
  vi.stubEnv('HISTMAP_UA_CONTACT', '')
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true })
})

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

// The fixture is an Overpass answer (out geom meta) of two relations: 1 is a ring of two ways, 2 an outer ring of
// two ways with an inner ring of one way.
const fixture = JSON.parse(readFileSync(new URL('../fixtures/historical-provinces/overpass.json', import.meta.url), 'utf8'))
const [alpha, beta] = fixture.elements

const way = (ref, role, ...points) => ({ type: 'way', ref, role, geometry: points.map(([lon, lat]) => ({ lat, lon })) })
const ring = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]]
const closed = (ref, role, w, s, e, n) => way(ref, role, ...ring(w, s, e, n))
const relation = (id, ...members) => ({ type: 'relation', id, members, tags: {} })

describe('assembleRelation', () => {
  it('assembleRelation joins ways into rings', () => {
    // relation 1: two ways that meet at both ends, the second one running the other way round: one closed ring
    // of 5 points (4 corners and the first one again)
    const polygons = assembleRelation(alpha)
    expect(polygons).toHaveLength(1)
    expect(polygons[0]).toHaveLength(1)
    expect(polygons[0][0]).toHaveLength(5)
    expect(polygons[0][0][0]).toEqual(polygons[0][0][4])
    expect(polygons).toEqual([[[[29, 30], [31, 30], [31, 32], [29, 32], [29, 30]]]])
    // relation 2: the outer ring of two ways (listed around the inner way and a node), then the inner ring: a hole
    expect(assembleRelation(beta)).toEqual([
      [
        [[39, 36], [33, 36], [33, 30], [39, 30], [39, 36]],
        [[35, 32], [37, 32], [37, 34], [35, 34], [35, 32]],
      ],
    ])
  })

  it('an open ring names the relation', () => {
    const missing = { ...beta, members: beta.members.filter((m) => m.ref !== 22) }
    expect(() => assembleRelation(missing)).toThrow(/relation 2/)
    expect(() => assembleRelation(missing)).toThrow(/outer/)
    // an inner ring that does not close is as bad
    const openHole = { ...beta, members: beta.members.map((m) => (m.ref === 23 ? { ...m, geometry: m.geometry.slice(0, 4) } : m)) }
    expect(() => assembleRelation(openHole)).toThrow(/relation 2.*inner/)
  })

  it('makes one polygon of each outer ring, and takes the rings from the ways in any order and direction', () => {
    // a square of four ways, listed out of order, one of them running against the ring
    const square = relation(
      5,
      way(53, 'outer', [10, 10], [0, 10]),
      way(51, 'outer', [0, 0], [10, 0]),
      way(52, 'outer', [10, 10], [10, 0]),
      way(54, 'outer', [0, 10], [0, 0]),
    )
    // the ring starts at the first point of the first way and follows the ways; the way 52 is turned
    expect(assembleRelation(square)).toEqual([[[[10, 10], [0, 10], [0, 0], [10, 0], [10, 10]]]])
    // two separate rings: two polygons, in the order of the outer ways
    const two = relation(6, closed(61, 'outer', 0, 0, 1, 1), closed(62, 'outer', 5, 5, 6, 6))
    expect(assembleRelation(two)).toHaveLength(2)
  })

  it('gives each inner ring to the outer ring that contains it', () => {
    const rel = relation(
      7,
      closed(71, 'outer', 0, 0, 10, 10),
      closed(72, 'outer', 20, 0, 30, 10),
      closed(73, 'inner', 22, 2, 24, 4), // in the second outer ring
      closed(74, 'inner', 2, 2, 4, 4), // in the first
    )
    const polygons = assembleRelation(rel)
    expect(polygons).toHaveLength(2)
    expect(polygons[0]).toEqual([ring(0, 0, 10, 10), ring(2, 2, 4, 4)])
    expect(polygons[1]).toEqual([ring(20, 0, 30, 10), ring(22, 2, 24, 4)])
  })

  it('gives an inner ring to the innermost outer ring that contains it (a hole in an island in a hole)', () => {
    const rel = relation(
      8,
      closed(81, 'outer', 0, 0, 10, 10),
      closed(82, 'inner', 2, 2, 8, 8),
      closed(83, 'outer', 4, 4, 6, 6), // an island in the hole
      closed(84, 'inner', 4.5, 4.5, 5.5, 5.5), // a pond on the island
    )
    const polygons = assembleRelation(rel)
    expect(polygons).toHaveLength(2)
    expect(polygons[0].map((r) => r[0])).toEqual([[0, 0], [2, 2]])
    expect(polygons[1].map((r) => r[0])).toEqual([[4, 4], [4.5, 4.5]])
  })

  it('finds the outer ring of an inner ring that touches it at a vertex', () => {
    // the hole shares the corner (10, 10) with the outer ring, and the hole is the first inner ring to look at
    const rel = relation(
      9,
      closed(91, 'outer', 20, 0, 30, 10),
      closed(92, 'outer', 0, 0, 10, 10),
      way(93, 'inner', [10, 10], [5, 9], [5, 5], [9, 5], [10, 10]),
    )
    const polygons = assembleRelation(rel)
    expect(polygons[0]).toHaveLength(1)
    expect(polygons[1]).toHaveLength(2)
  })

  it('takes a way without role as an outer way and leaves other members alone', () => {
    const rel = relation(
      10,
      closed(101, '', 0, 0, 1, 1),
      way(102, 'subarea', [50, 50], [51, 51]), // not part of the shape
      { type: 'relation', ref: 5, role: 'subarea' },
      { type: 'node', ref: 6, role: 'label', lat: 0.5, lon: 0.5 },
    )
    expect(assembleRelation(rel)).toHaveLength(1)
  })

  it('names the relation when it has no outer way, a way without geometry, or an inner ring outside every outer ring', () => {
    expect(() => assembleRelation(relation(11, closed(111, 'inner', 0, 0, 1, 1)))).toThrow(/relation 11.*no outer/)
    expect(() => assembleRelation(relation(12))).toThrow(/relation 12.*no outer/)
    expect(() => assembleRelation(relation(13, { type: 'way', ref: 131, role: 'outer' }))).toThrow(/relation 13.*way 131 has no geometry/)
    expect(() => assembleRelation(relation(14, closed(141, 'outer', 0, 0, 10, 10), closed(142, 'inner', 20, 20, 21, 21)))).toThrow(/relation 14.*inner ring.*no outer ring/)
    expect(() => assembleRelation(relation(15, way(151, 'outer', [0, 0], [1, 1], [0, 0])))).toThrow(/relation 15.*fewer than 3 points/)
  })
})

/** A fake Overpass: answers a `relation(id:...)` query from `elements` and records each call. */
function fakeOverpass(elements = fixture.elements) {
  const fn = async (url, init) => {
    fn.calls.push({ url, init })
    const ids = /relation\(id:([\d,]+)\)/.exec(new URLSearchParams(init.body).get('data'))[1].split(',').map(Number)
    return new Response(JSON.stringify({ ...fixture, elements: elements.filter((e) => ids.includes(e.id)) }), { status: 200 })
  }
  fn.calls = []
  return fn
}
const cacheName = (ids) => `ohm-relations-${sha256(ids.join(',')).slice(0, 12)}.json`

describe('loadOhm', () => {
  it('loadOhm fetches once and then reads the cache', async () => {
    const cacheDir = tempDir()
    const fetch = fakeOverpass()
    const first = await loadOhm([2, 1], cacheDir, fetch)

    expect(fetch.calls).toHaveLength(1)
    const { url, init } = fetch.calls[0]
    expect(url).toBe('https://overpass-api.openhistoricalmap.org/api/interpreter')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded')
    expect(init.headers['User-Agent']).toBe('histmap-build/1.0 (static map data build)')
    expect(init.headers['User-Agent']).not.toMatch(/@/)
    // the body is the form field data=, the ids sorted
    expect(init.body.startsWith('data=')).toBe(true)
    const query = new URLSearchParams(init.body).get('data')
    expect(query).toBe('[out:json][timeout:600];relation(id:1,2);out geom meta;')
    expect(query).toContain('relation(id:1,2)')
    expect(query).toContain('out geom meta')

    // the answer: name, version and timestamp of the relation and its shape
    expect([...first.keys()]).toEqual([1, 2])
    expect(first.get(1)).toEqual({ name: 'Provincia Alpha', version: 12, timestamp: '2025-03-01T10:00:00Z', polygons: assembleRelation(alpha) })
    expect(first.get(2)).toEqual({ name: 'Provincia Beta', version: 3, timestamp: '2026-01-15T08:30:00Z', polygons: assembleRelation(beta) })

    // one cache file, named by the sorted ids; it holds the answer as received
    expect(readdirSync(cacheDir)).toEqual([cacheName([1, 2])])
    expect(JSON.parse(readFileSync(join(cacheDir, cacheName([1, 2])), 'utf8')).elements).toHaveLength(2)

    // the same ids in another order: no fetch, the same shapes
    const again = await loadOhm([1, 2], cacheDir, fetch)
    expect(fetch.calls).toHaveLength(1)
    expect(again).toEqual(first)
    // other ids: a new fetch and a new cache file
    const other = await loadOhm([2], cacheDir, fetch)
    expect(fetch.calls).toHaveLength(2)
    expect([...other.keys()]).toEqual([2])
    expect(readdirSync(cacheDir).sort()).toEqual([cacheName([1, 2]), cacheName([2])].sort())
  })

  it('asks for each relation once, and for nothing when there is none', async () => {
    const fetch = fakeOverpass()
    const got = await loadOhm([2, 1, 2, 1], tempDir(), fetch)
    expect(new URLSearchParams(fetch.calls[0].init.body).get('data')).toContain('relation(id:1,2)')
    expect([...got.keys()]).toEqual([1, 2])
    const cacheDir = tempDir()
    expect((await loadOhm([], cacheDir, fetch)).size).toBe(0)
    expect(fetch.calls).toHaveLength(1)
    expect(readdirSync(cacheDir)).toEqual([])
  })

  it('refuses an id that is not a relation id', async () => {
    const fetch = fakeOverpass()
    for (const bad of [0, -3, 1.5, '12; out', NaN, null]) await expect(loadOhm([1, bad], tempDir(), fetch)).rejects.toThrow(/relation id/)
    expect(fetch.calls).toHaveLength(0)
  })

  it('throws when a relation is missing from the answer, and keeps no cache of that answer', async () => {
    const cacheDir = tempDir()
    const fetch = fakeOverpass()
    await expect(loadOhm([1, 2, 99], cacheDir, fetch)).rejects.toThrow(/relation 99/)
    expect(readdirSync(cacheDir)).toEqual([])
  })

  it('throws, and keeps no cache, when a relation does not close', async () => {
    const cacheDir = tempDir()
    const broken = { ...beta, members: beta.members.filter((m) => m.ref !== 22) }
    await expect(loadOhm([1, 2], cacheDir, fakeOverpass([alpha, broken]))).rejects.toThrow(/relation 2/)
    expect(readdirSync(cacheDir)).toEqual([])
  })

  it('throws on an answer with a runtime error or that is not JSON', async () => {
    const remark = async () => new Response(JSON.stringify({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 181 seconds.' }), { status: 200 })
    await expect(loadOhm([1], tempDir(), remark)).rejects.toThrow(/runtime error/)
    const html = async () => new Response('<html><body>Too busy</body></html>', { status: 200 })
    await expect(loadOhm([1], tempDir(), html)).rejects.toThrow(/not JSON/)
  })

  it('ignores a cache file that is not an answer, and asks again', async () => {
    const cacheDir = tempDir()
    writeFileSync(join(cacheDir, cacheName([1, 2])), '{"elements": [')
    const fetch = fakeOverpass()
    const got = await loadOhm([1, 2], cacheDir, fetch)
    expect(fetch.calls).toHaveLength(1)
    expect(got.size).toBe(2)
    expect(JSON.parse(readFileSync(join(cacheDir, cacheName([1, 2])), 'utf8')).elements).toHaveLength(2)
  })

  describe('after a failed request', () => {
    const waits = []
    const sleep = async (ms) => {
      waits.push(ms)
    }
    beforeEach(() => {
      waits.length = 0
    })
    /** A fetch that gives the listed responses (or throws the listed errors), then the answer of the fake Overpass. */
    function flaky(failures) {
      const good = fakeOverpass()
      const fn = async (url, init) => {
        fn.calls++
        const next = failures.shift()
        if (next instanceof Error) throw next
        return next ?? good(url, init)
      }
      fn.calls = 0
      return fn
    }

    it('tries again after 429 and 5xx, waiting 10 s and then 30 s', async () => {
      const fetch = flaky([new Response('slow down', { status: 429 }), new Response('bad gateway', { status: 502 })])
      const got = await loadOhm([1], tempDir(), fetch, { sleep })
      expect(got.has(1)).toBe(true)
      expect(fetch.calls).toBe(3)
      expect(waits).toEqual([10000, 30000])
    })

    it('gives up after the second retry', async () => {
      const fetch = flaky([new Response('', { status: 503 }), new Response('', { status: 503 }), new Response('', { status: 503 })])
      await expect(loadOhm([1], tempDir(), fetch, { sleep })).rejects.toThrow(/HTTP 503/)
      expect(fetch.calls).toBe(3)
      expect(waits).toEqual([10000, 30000])
    })

    it('does not try again after another error', async () => {
      const fetch = flaky([new Response('syntax error', { status: 400 })])
      await expect(loadOhm([1], tempDir(), fetch, { sleep })).rejects.toThrow(/HTTP 400/)
      expect(fetch.calls).toBe(1)
      expect(waits).toEqual([])
    })

    it('counts a network error as a failed request', async () => {
      const fetch = flaky([new TypeError('fetch failed')])
      const got = await loadOhm([1], tempDir(), fetch, { sleep })
      expect(got.has(1)).toBe(true)
      expect(waits).toEqual([10000])
      // fetch tells the reason of a network error in its cause
      const reset = () => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } })
      const dead = flaky([reset(), reset(), reset()])
      await expect(loadOhm([1], tempDir(), dead, { sleep })).rejects.toThrow(/fetch failed \(ECONNRESET\) after 3 tries/)
    })
  })
})

// Two small AWMC files. The first holds a LineString, a MultiLineString, an empty line (the real 200 CE file has
// one), a line with heights and a feature without a geometry; it starts with a byte-order mark, as a file saved
// by some editors does.
const BOM = Buffer.from([0xef, 0xbb, 0xbf])
const feature = (geometry) => ({ type: 'Feature', properties: {}, geometry })
const bytes200 = Buffer.concat([
  BOM,
  Buffer.from(
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        feature({ type: 'LineString', coordinates: [[0, 40], [1, 41], [2, 41.5]] }),
        feature({ type: 'MultiLineString', coordinates: [[[5, 40], [6, 40]], [[7, 41], [8, 42], [9, 42]]] }),
        feature({ type: 'LineString', coordinates: [] }), // the real file has one empty line
        feature({ type: 'LineString', coordinates: [[10, 43, 5], [11, 44, 6]] }), // with a height
        feature(null),
      ],
    }),
  ),
])
const bytesLate = Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [feature({ type: 'LineString', coordinates: [[20, 30], [21, 31]] })] }))
const pins = { 'awmc-200': sha256(bytes200), 'awmc-late': sha256(bytesLate) }
const RAW = 'https://raw.githubusercontent.com/AWMC/geodata/7ecf8bccea2efe1e1e9df2daf6001942de73fb87/Cultural-Data/political_shading'
const URLS = {
  'awmc-200': `${RAW}/roman_empire_ce_200_provinces/roman_empire_ce_200_provinces.geojson`,
  'awmc-late': `${RAW}/roman_empire_provinces%20post_diocletian/roman_empire_provinces%20post_diocletian.geojson`,
}

/** A fake GitHub: serves `files` (set → bytes) at the pinned URLs, 404 anywhere else, and records each call. */
function fakeGithub(files) {
  const fn = async (url, init) => {
    fn.calls.push({ url, init })
    const set = Object.keys(URLS).find((s) => URLS[s] === url)
    return set ? new Response(files[set], { status: 200 }) : new Response('Not Found', { status: 404 })
  }
  fn.calls = []
  return fn
}

describe('bridges', () => {
  // a square whose east side is missing: two free ends, at [10, 0] and [10, 10]
  const open = relation(7, way(71, 'outer', [10, 10], [0, 10], [0, 0], [10, 0]))

  it('closes the gap of a relation with a line of the table, whose ends go to the free ends', () => {
    expect(() => assembleRelation(open)).toThrow(/relation 7: the outer ways do not close/)
    expect(assembleRelation(open, [[[10.01, 0.01], [12, 5], [10, 9.99]]])).toEqual([[[[10, 10], [0, 10], [0, 0], [10, 0], [12, 5], [10, 10]]]])
  })

  it('refuses a bridge that ends where no way ends', () => {
    expect(() => assembleRelation(open, [[[10, 0], [10, 9]]])).toThrow(/relation 7: a bridge ends at 10, 9, where no way ends/)
  })

  it('leaves out the inner rings that do not close or lie in no outer ring, only in a relation with bridges', () => {
    const holes = relation(8, closed(81, 'outer', 0, 0, 10, 10), closed(82, 'inner', 20, 20, 21, 21), way(83, 'inner', [2, 2], [3, 2], [3, 3]), closed(84, 'inner', 5, 5, 6, 6))
    expect(() => assembleRelation(holes)).toThrow(/relation 8/)
    expect(assembleRelation(holes, [])).toEqual([[ring(0, 0, 10, 10), ring(5, 5, 6, 6)]])
  })

  it('loadOhm gives each relation its bridges', async () => {
    const fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ elements: [{ ...open, tags: { name: 'Open' } }] }) })
    const bridges = new Map([[7, [[[10, 0], [10, 10]]]]])
    expect((await loadOhm([7], tempDir(), fetch, { bridges })).get(7).polygons).toEqual([[[[10, 10], [0, 10], [0, 0], [10, 0], [10, 10]]]])
  })
})

describe('modern units', () => {
  const unit = (iso, code, adm, ...box) => ({ type: 'Feature', properties: { iso_a2: iso, iso_3166_2: code, adm1_code: adm }, geometry: { type: 'Polygon', coordinates: [ring(...box)] } })
  const collection = {
    type: 'FeatureCollection',
    features: [
      unit('GE', 'GE-AJ', 'GEO-1', 0, 0, 1, 1),
      { ...unit('GE', 'GE-GU', 'GEO-2'), geometry: { type: 'MultiPolygon', coordinates: [[ring(1, 0, 2, 1)], [ring(5, 5, 6, 6)]] } },
      unit('-1', '-99', 'BIH-4802', 3, 0, 4, 1),
    ],
  }

  it('gives the polygons of a country, of an ISO 3166-2 code and of a Natural Earth code', () => {
    const units = unitIndex(collection)
    expect(units.polygonsOf('GE-AJ')).toEqual([[ring(0, 0, 1, 1)]])
    expect(units.polygonsOf('GE')).toHaveLength(3)
    expect(units.polygonsOf('BIH-4802')).toEqual([[ring(3, 0, 4, 1)]])
    // -1 and -99 mean "no code" in Natural Earth
    for (const code of ['-1', '-99', 'XX']) expect(() => units.polygonsOf(code)).toThrow(`Natural Earth has no unit "${code}"`)
  })

  it('downloads the pinned file once, and refuses another file', async () => {
    const dir = tempDir()
    const bytes = Buffer.from(JSON.stringify(collection))
    const fetch = vi.fn(async () => ({ ok: true, status: 200, arrayBuffer: async () => bytes }))
    expect((await loadUnits(dir, fetch, sha256(bytes))).polygonsOf('GE')).toHaveLength(3)
    await loadUnits(dir, fetch, sha256(bytes))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(readdirSync(dir)).toEqual([UNITS_FILE])
    await expect(loadUnits(tempDir(), fetch, sha256('other'))).rejects.toThrow(/checksum/)
    await expect(loadUnits(tempDir(), async () => ({ ok: false, status: 404 }), sha256(bytes))).rejects.toThrow(/HTTP 404/)
  })
})

describe('ensureAwmc', () => {
  it('ensureAwmc checks the pinned checksum', async () => {
    const cacheDir = tempDir()
    const wrong = fakeGithub({ 'awmc-200': Buffer.from('{"type":"FeatureCollection","features":[]}'), 'awmc-late': bytesLate })
    await expect(ensureAwmc(cacheDir, wrong, pins)).rejects.toThrow(/awmc-200.*checksum/)
    expect(readdirSync(cacheDir)).toEqual([]) // nothing kept, not even a part file

    const right = fakeGithub({ 'awmc-200': bytes200, 'awmc-late': bytesLate })
    const lines = await ensureAwmc(cacheDir, right, pins)
    expect(Object.keys(lines)).toEqual(['awmc-200', 'awmc-late'])
    // a LineString is one line, a MultiLineString one line per part; the empty line goes; a height goes; the
    // byte-order mark does not stop the parser
    expect(lines['awmc-200']).toEqual([
      [[0, 40], [1, 41], [2, 41.5]],
      [[5, 40], [6, 40]],
      [[7, 41], [8, 42], [9, 42]],
      [[10, 43], [11, 44]],
    ])
    expect(lines['awmc-late']).toEqual([[[20, 30], [21, 31]]])

    // without `pins` the checksums of files.json hold, and these small files are not the real ones
    await expect(ensureAwmc(tempDir(), right)).rejects.toThrow(/awmc-200.*checksum/)
  })

  it('downloads the pinned files from the commit with the User-Agent of the project', async () => {
    const fetch = fakeGithub({ 'awmc-200': bytes200, 'awmc-late': bytesLate })
    await ensureAwmc(tempDir(), fetch, pins)
    expect(AWMC_COMMIT).toBe('7ecf8bccea2efe1e1e9df2daf6001942de73fb87')
    expect(fetch.calls.map((c) => c.url)).toEqual([URLS['awmc-200'], URLS['awmc-late']])
    for (const { init } of fetch.calls) {
      expect(init.headers['User-Agent']).toBe('histmap-build/1.0 (static map data build)')
      expect(init.headers['User-Agent']).not.toMatch(/@/)
    }
  })

  it('reads the cache while the checksum matches, and downloads a file again when it does not', async () => {
    const cacheDir = tempDir()
    const fetch = fakeGithub({ 'awmc-200': bytes200, 'awmc-late': bytesLate })
    await ensureAwmc(cacheDir, fetch, pins)
    expect(fetch.calls).toHaveLength(2)
    expect(readdirSync(cacheDir).sort()).toEqual(['awmc-200.geojson', 'awmc-late.geojson'])

    const lines = await ensureAwmc(cacheDir, fetch, pins)
    expect(fetch.calls).toHaveLength(2) // no new request
    expect(lines['awmc-late']).toEqual([[[20, 30], [21, 31]]])

    writeFileSync(join(cacheDir, 'awmc-late.geojson'), 'damaged')
    await ensureAwmc(cacheDir, fetch, pins)
    expect(fetch.calls).toHaveLength(3)
    expect(fetch.calls[2].url).toBe(URLS['awmc-late'])
    expect(readFileSync(join(cacheDir, 'awmc-late.geojson'))).toEqual(bytesLate)
  })

  it('names the file when the download fails or the pin is missing', async () => {
    const missing = async () => new Response('Not Found', { status: 404 })
    await expect(ensureAwmc(tempDir(), missing, pins)).rejects.toThrow(/awmc-200: HTTP 404/)
    // a set without a pin is found before anything is downloaded
    const fetch = fakeGithub({ 'awmc-200': bytes200, 'awmc-late': bytesLate })
    await expect(ensureAwmc(tempDir(), fetch, { 'awmc-200': pins['awmc-200'] })).rejects.toThrow(/awmc-late: no checksum/)
    expect(fetch.calls).toHaveLength(0)
  })

  it('throws on a feature that is not a line', async () => {
    const polygon = Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [feature({ type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] })] }))
    const fetch = fakeGithub({ 'awmc-200': polygon, 'awmc-late': bytesLate })
    await expect(ensureAwmc(tempDir(), fetch, { ...pins, 'awmc-200': sha256(polygon) })).rejects.toThrow(/awmc-200.*Polygon/)
  })

  it('has its pins in files.json: the checksums of the two files of the commit, by set', () => {
    const files = JSON.parse(readFileSync(new URL('../../scripts/historical-provinces/files.json', import.meta.url), 'utf8'))
    // why: checked by download at the commit URL on 2026-10-26; a changed pin must be a decision, so it is written here too
    expect(files).toEqual({
      'awmc-200': '62789827619f774997aa494c0f3b0b985e761b0308786e02bcc35e5644bab11b',
      'awmc-late': '8e2a1743efc937e1a1c93b35d490ac19bacc07454909c89c0f7cbd3ac83605c1',
    })
  })

  it('has the sets that the barriers of a table can name', () => {
    expect(Object.keys(AWMC_SETS)).toEqual(BARRIER_SETS)
  })
})
