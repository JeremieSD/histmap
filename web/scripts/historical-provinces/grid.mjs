// Pure grid functions of the historical-provinces build: a state's area is cut into cells of 0.01 degrees,
// exact shapes and capitals become sources of one shortest-path fill, and the result is traced into lines and
// label points. No files and no network here; build.mjs feeds these functions.

const KM_PER_DEGREE_LON = 111.32 // at the equator; times cos(latitude) along a parallel
const KM_PER_DEGREE_LAT = 110.57
// why: 10.29 is 28.999999999999915 cells from 10 in floating point, but as written it is the west edge of cell 29;
// this nudge (a micrometre) puts a coordinate written on a cell edge in the cell east and south of the edge
const EDGE = 1e-9
const UNSEEN = 0xffffffff // the cost of a free domain cell no fill has reached
const NO_CAP = 0x7fffffff // the spread limit of a label that has none, in 0.1 km
const MAX_LABEL = 0xffff // labels are Uint16
const SIMPLIFY = 0.75 // Douglas-Peucker tolerance of the lines, in cells
const SMOOTH_ROUNDS = 2 // Chaikin rounds
const MIN_RUN_KM = 5 // a run of one flag shorter than this takes the flag of its neighbours
const BARRIER_REACH = 2 // cells: a barrier this close to a border cell makes the border sourced

const DX = Int32Array.of(-1, 1, 0, 0, -1, 1, -1, 1) // west, east, north, south, then the four diagonals
const DY = Int32Array.of(0, 0, -1, 1, -1, -1, 1, 1)

/**
 * A grid over [w, s, e, n] (degrees). Cell (x, y) lies x cells east of w and y cells south of n, its index is
 * y * W + x; lonOf and latOf give cell centres, xOf and yOf the cell that holds a point (outside the grid for a
 * point outside the box); cellArea is the area of a cell of row y in km2.
 */
export function makeGrid([w, s, e, n], res = 0.01) {
  const W = Math.round((e - w) / res)
  const H = Math.round((n - s) / res)
  if (!(res > 0 && W > 0 && H > 0)) throw new RangeError(`makeGrid: the box ${w},${s},${e},${n} at ${res} degrees has no cell`)
  const lonOf = (x) => w + (x + 0.5) * res
  const latOf = (y) => n - (y + 0.5) * res
  const xOf = (lon) => Math.floor((lon - w) / res + EDGE)
  const yOf = (lat) => Math.floor((n - lat) / res + EDGE)
  const cellArea = (y) => res * KM_PER_DEGREE_LON * Math.cos((latOf(y) * Math.PI) / 180) * (res * KM_PER_DEGREE_LAT)
  return { w, n, res, W, H, size: W * H, lonOf, latOf, xOf, yOf, cellArea }
}

// Sorts the first `count` numbers of a Float64Array (a few: insertion; many: the typed-array sort).
function sortPrefix(a, count) {
  if (count > 24) {
    a.subarray(0, count).sort()
    return
  }
  for (let i = 1; i < count; i++) {
    const v = a[i]
    let j = i - 1
    while (j >= 0 && a[j] > v) {
      a[j + 1] = a[j]
      j--
    }
    a[j + 1] = v
  }
}

// Sets `value` in `out` for the cells whose centres lie in one polygon (outer ring, then holes; even-odd).
function rasterisePolygon(grid, polygon, out, value, onlyIf) {
  const { W, H, w, n, res } = grid
  let total = 0
  for (const ring of polygon) total += ring.length
  // the edges that can cross a row centre, as ax, ay, bx, by (a horizontal edge crosses none)
  const edges = new Float64Array(total * 4)
  let m = 0
  for (const ring of polygon) {
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k]
      const b = ring[k + 1 < ring.length ? k + 1 : 0] // a ring that is not closed is closed here
      if (a[1] === b[1]) continue
      edges[m++] = a[0]
      edges[m++] = a[1]
      edges[m++] = b[0]
      edges[m++] = b[1]
    }
  }
  const edgeCount = m / 4
  if (edgeCount === 0) return 0
  // why: rows are found with one row to spare on each side; the exact rule below decides, so a vertex on a row
  // centre counts once whatever the rounding of the row range
  const first = new Int32Array(edgeCount)
  const last = new Int32Array(edgeCount)
  let top = H
  let bottom = -1
  for (let k = 0; k < edgeCount; k++) {
    const ay = edges[4 * k + 1]
    const by = edges[4 * k + 3]
    const ya = Math.min(H, Math.max(0, Math.floor((n - Math.max(ay, by)) / res - 0.5)))
    const yb = Math.max(-1, Math.min(H - 1, Math.floor((n - Math.min(ay, by)) / res - 0.5) + 1))
    if (ya <= yb) {
      first[k] = ya
      last[k] = yb
      if (ya < top) top = ya
      if (yb > bottom) bottom = yb
    } else {
      first[k] = 1 // an edge off the grid has no rows
      last[k] = 0
    }
  }
  if (top > bottom) return 0
  // the edges of each row, as a list in one array
  const start = new Int32Array(bottom - top + 2)
  for (let k = 0; k < edgeCount; k++) for (let y = first[k]; y <= last[k]; y++) start[y - top + 1]++
  let widest = 0
  for (let r = 1; r < start.length; r++) {
    if (start[r] > widest) widest = start[r]
    start[r] += start[r - 1]
  }
  const cursor = start.slice(0, -1)
  const rowEdges = new Int32Array(start[start.length - 1])
  for (let k = 0; k < edgeCount; k++) for (let y = first[k]; y <= last[k]; y++) rowEdges[cursor[y - top]++] = k
  const xs = new Float64Array(widest)
  let set = 0
  for (let y = top; y <= bottom; y++) {
    const lat = n - (y + 0.5) * res
    let crossings = 0
    for (let p = start[y - top]; p < start[y - top + 1]; p++) {
      const e = 4 * rowEdges[p]
      const ay = edges[e + 1]
      const by = edges[e + 3]
      if ((ay <= lat) === (by <= lat)) continue
      xs[crossings++] = edges[e] + ((lat - ay) * (edges[e + 2] - edges[e])) / (by - ay)
    }
    sortPrefix(xs, crossings)
    for (let k = 0; k + 1 < crossings; k += 2) {
      // the cells whose centre lies in [xs[k], xs[k + 1])
      const xa = Math.max(0, Math.ceil((xs[k] - w) / res - 0.5))
      const xb = Math.min(W, Math.ceil((xs[k + 1] - w) / res - 0.5))
      for (let i = y * W + xa, end = y * W + xb; i < end; i++) {
        if (out[i] === value || (onlyIf !== undefined && !onlyIf(i))) continue
        out[i] = value
        set++
      }
    }
  }
  return set
}

/**
 * Sets `value` in `out` for every cell whose centre lies in one of the polygons (GeoJSON Polygon coordinates:
 * the outer ring, then the holes; even-odd). onlyIf(i) may refuse a cell. Returns the number of cells that
 * changed, so a cell that two polygons cover counts once.
 */
export function rasterisePolygons(grid, polygons, out, value, onlyIf) {
  let set = 0
  for (const polygon of polygons) set += rasterisePolygon(grid, polygon, out, value, onlyIf)
  return set
}

/**
 * Sets 1 in `out` along each line (a list of [lon, lat]), 2 cells wide: every sample at most half a cell apart
 * marks the 2 x 2 cells nearest to it, so the marked cells form a 4-connected band and no 8-neighbour step
 * can cross it without entering it.
 */
export function rasteriseLines(grid, lines, out) {
  const { W, H, w, n, res } = grid
  const mark = (px, py) => {
    const x0 = Math.floor(px - 0.5)
    const y0 = Math.floor(py - 0.5)
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y0 + 1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(W - 1, x0 + 1); x++) out[y * W + x] = 1
    }
  }
  for (const line of lines) {
    let px = Number.NaN
    let py = Number.NaN
    for (const [lon, lat] of line) {
      const qx = (lon - w) / res
      const qy = (n - lat) / res
      if (!Number.isFinite(qx) || !Number.isFinite(qy)) {
        px = Number.NaN
        continue
      }
      if (Number.isNaN(px)) {
        mark(qx, qy)
      } else {
        const steps = Math.ceil(Math.max(Math.abs(qx - px), Math.abs(qy - py)) * 2)
        for (let t = 1; t <= steps; t++) mark(px + ((qx - px) * t) / steps, py + ((qy - py) * t) / steps)
      }
      px = qx
      py = qy
    }
  }
}

/**
 * The index of the cell nearest to (lon, lat) with domain[i] and not taken[i], searched in rings of growing
 * Chebyshev distance up to maxCells and chosen by Euclid distance (the first found wins a tie); -1 if there is
 * none. A point outside the grid works: the cells of the grid nearest to it are searched.
 */
export function snapSeed(grid, domain, taken, lon, lat, maxCells = 60) {
  const { W, H } = grid
  const cx = grid.xOf(lon)
  const cy = grid.yOf(lat)
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return -1
  let best = -1
  let bestSquare = Infinity
  const test = (x, y) => {
    const i = y * W + x
    if (!domain[i] || taken[i]) return
    const square = (x - cx) * (x - cx) + (y - cy) * (y - cy)
    if (square < bestSquare) {
      bestSquare = square
      best = i
    }
  }
  for (let r = 0; r <= maxCells; r++) {
    if (r * r >= bestSquare) break // every cell of this ring and the later ones is at least as far as the best
    const y0 = cy - r
    const y1 = cy + r
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) {
      if (y === y0 || y === y1) {
        for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) test(x, y)
      } else {
        if (cx - r >= 0 && cx - r < W) test(cx - r, y)
        if (cx + r >= 0 && cx + r < W) test(cx + r, y)
      }
    }
  }
  return best
}

/**
 * Divides the domain between the labels with one shortest-path fill (Dial's bucket queue, costs in 0.1 km,
 * 8 neighbours, the east-west step scaled by cos(latitude)). Every fixed cell (its label in `fixed`) and every
 * seed ({ label, cell }) starts at cost 0; a fill never enters a fixed cell. Entering a barrier cell from a cell
 * that is not one costs penaltyKm more, so a fill crosses a barrier only into land that none reaches from its
 * own side. caps[label] is the spread limit in km, counted along the path without the barrier cost; a label
 * without a cap spreads without limit. A seed on a cell outside the domain, on a fixed cell or on the cell of an
 * earlier seed is ignored. Cells no fill reaches stay 0. `capped` holds each label that stopped at its limit
 * next to a domain cell left empty. A cell reached by two labels at the same cost keeps the first.
 */
export function fillProvinces(grid, { domain, fixed = null, seeds = [], caps = [], barrier = null, penaltyKm = 1000 }) {
  const { W, H, size, res } = grid
  // why: a cost that is not finite makes a ring of buckets that has no end (the loop below doubles it for ever)
  if (!(penaltyKm >= 0) || !Number.isFinite(penaltyKm)) throw new RangeError(`fillProvinces: penaltyKm ${penaltyKm} is not a finite distance`)
  const penalty = Math.round(penaltyKm * 10)
  // step lengths: north-south one value, east-west and diagonal per row
  const ns = Math.max(1, Math.round(res * 1105.7))
  const rowEw = new Int32Array(H)
  const rowDiag = new Int32Array(H)
  let maxStep = ns
  for (let y = 0; y < H; y++) {
    const ew = Math.max(1, Math.round(res * 1113.2 * Math.cos((grid.latOf(y) * Math.PI) / 180)))
    rowEw[y] = ew
    rowDiag[y] = Math.round(Math.hypot(ew, ns))
    maxStep = Math.max(maxStep, ew, rowDiag[y])
  }
  // why: the bucket ring is a power of two (a mask instead of a modulo) of at least maxStep + penalty + 1, so a
  // cell is never pushed into the bucket that is being read; the arrays are made when first used
  let ring = 1
  while (ring <= maxStep + penalty) ring *= 2
  const mask = ring - 1
  const buckets = new Array(ring)
  let queued = 0
  const enqueue = (c, j) => {
    const list = buckets[c & mask]
    if (list === undefined) buckets[c & mask] = [j]
    else list.push(j)
    queued++
  }

  const capLimit = new Uint32Array(MAX_LABEL + 1).fill(NO_CAP)
  for (let l = 0; l < caps.length && l <= MAX_LABEL; l++) {
    if (typeof caps[l] === 'number' && !Number.isNaN(caps[l])) capLimit[l] = Math.min(NO_CAP, Math.max(0, Math.round(caps[l] * 10)))
  }

  const labels = new Uint16Array(size)
  const cost = new Uint32Array(size) // 0 for a cell no fill can enter (outside the domain, fixed, a source), else UNSEEN
  const dist = new Uint32Array(size) // the path length to the cell without the barrier cost, in 0.1 km
  for (let i = 0; i < size; i++) cost[i] = domain[i] !== 0 && (fixed === null || fixed[i] === 0) ? UNSEEN : 0

  const starts = []
  for (const { label, cell } of seeds) {
    if (!Number.isInteger(label) || label < 1 || label > MAX_LABEL) throw new RangeError(`fillProvinces: seed label ${label} is not 1..${MAX_LABEL}`)
    if (!Number.isInteger(cell) || cell < 0 || cell >= size || cost[cell] !== UNSEEN) continue
    cost[cell] = 0
    labels[cell] = label
    starts.push(cell)
  }
  if (fixed !== null) {
    // why: only a fixed cell next to a free cell can start anything, so the others are not queued
    for (let y = 0, i = 0; y < H; y++) {
      for (let x = 0; x < W; x++, i++) {
        if (fixed[i] === 0) continue
        labels[i] = fixed[i]
        for (let d = 0; d < 8; d++) {
          const xx = x + DX[d]
          const yy = y + DY[d]
          if (xx < 0 || xx >= W || yy < 0 || yy >= H || cost[yy * W + xx] !== UNSEEN) continue
          enqueue(0, i)
          break
        }
      }
    }
  }
  for (const cell of starts) enqueue(0, cell)

  const offset = Int32Array.from(DX, (dx, d) => DY[d] * W + dx)
  for (let c = 0; queued > 0; c++) {
    const list = buckets[c & mask]
    if (list === undefined || list.length === 0) continue
    const count = list.length
    for (let k = 0; k < count; k++) {
      const i = list[k]
      if (cost[i] !== c) continue // a stale entry: the cell was reached cheaper after it was queued
      const label = labels[i]
      const here = dist[i]
      const room = capLimit[label] - here
      const y = (i / W) | 0
      const x = i - y * W
      const ew = rowEw[y]
      const diag = rowDiag[y]
      const inside = x > 0 && x < W - 1 && y > 0 && y < H - 1
      const onBarrier = barrier !== null && barrier[i] !== 0
      for (let d = 0; d < 8; d++) {
        if (!inside) {
          const xx = x + DX[d]
          const yy = y + DY[d]
          if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue
        }
        const j = i + offset[d]
        const len = d < 2 ? ew : d < 4 ? ns : diag
        const reached = c + len
        if (reached >= cost[j] || len > room) continue
        const total = barrier !== null && barrier[j] !== 0 && !onBarrier ? reached + penalty : reached
        if (total >= cost[j]) continue
        cost[j] = total
        dist[j] = here + len
        labels[j] = label
        enqueue(total, j)
      }
    }
    queued -= count
    list.length = 0
  }

  // a free domain cell nobody reached lies next to a label only if that label's limit kept it out
  const capped = new Set()
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      if (cost[i] !== UNSEEN) continue
      for (let d = 0; d < 8; d++) {
        const xx = x + DX[d]
        const yy = y + DY[d]
        if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue
        const near = labels[yy * W + xx]
        if (near !== 0) capped.add(near)
      }
    }
  }
  return { labels, capped }
}

// True when a cell of `barrier` lies within BARRIER_REACH cells of cell i.
function barrierNear(grid, barrier, i) {
  const { W, H } = grid
  const x = i % W
  const y = (i / W) | 0
  for (let yy = Math.max(0, y - BARRIER_REACH); yy <= Math.min(H - 1, y + BARRIER_REACH); yy++) {
    for (let xx = Math.max(0, x - BARRIER_REACH); xx <= Math.min(W - 1, x + BARRIER_REACH); xx++) {
      if (barrier[yy * W + xx] !== 0) return true
    }
  }
  return false
}

// Runs of equal flag along a chain of edges (ids `es`), each { from, to, sourced, km } over the edge range
// [from, to). A run shorter than MIN_RUN_KM changes to the flag of the runs next to it (the shortest first), and
// joins them: two runs that touch always differ, so both neighbours of a run have the flag it takes.
function flagRuns(es, sourced, km) {
  const runs = []
  for (let k = 0; k < es.length; k++) {
    const e = es[k]
    const lastRun = runs[runs.length - 1]
    if (lastRun !== undefined && lastRun.sourced === sourced[e]) {
      lastRun.to = k + 1
      lastRun.km += km[e]
    } else {
      runs.push({ from: k, to: k + 1, sourced: sourced[e], km: km[e] })
    }
  }
  while (runs.length > 1) {
    let shortest = -1
    for (let r = 0; r < runs.length; r++) {
      if (runs[r].km < MIN_RUN_KM && (shortest < 0 || runs[r].km < runs[shortest].km)) shortest = r
    }
    if (shortest < 0) break
    const lo = Math.max(0, shortest - 1)
    const hi = Math.min(runs.length - 1, shortest + 1)
    let total = 0
    for (let r = lo; r <= hi; r++) total += runs[r].km
    runs.splice(lo, hi - lo + 1, { from: runs[lo].from, to: runs[hi].to, sourced: 1 - runs[shortest].sourced, km: total })
  }
  return runs
}

// Douglas-Peucker on flat [x0, y0, x1, y1, ...]; distance to the segment, so a ring whose ends meet works.
function simplify(p, tolerance) {
  const count = p.length / 2
  if (count <= 2) return p
  const keep = new Uint8Array(count)
  keep[0] = 1
  keep[count - 1] = 1
  const stack = [0, count - 1]
  while (stack.length > 0) {
    const hi = stack.pop()
    const lo = stack.pop()
    const ax = p[2 * lo]
    const ay = p[2 * lo + 1]
    const dx = p[2 * hi] - ax
    const dy = p[2 * hi + 1] - ay
    const length2 = dx * dx + dy * dy
    let far = -1
    let farDistance = tolerance
    for (let k = lo + 1; k < hi; k++) {
      const px = p[2 * k] - ax
      const py = p[2 * k + 1] - ay
      const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, (px * dx + py * dy) / length2))
      const d = Math.hypot(px - t * dx, py - t * dy)
      if (d > farDistance) {
        farDistance = d
        far = k
      }
    }
    if (far >= 0) {
      keep[far] = 1
      stack.push(lo, far, far, hi)
    }
  }
  const out = []
  for (let k = 0; k < count; k++) if (keep[k]) out.push(p[2 * k], p[2 * k + 1])
  return out
}

// One round of Chaikin's corner cutting on flat points: each vertex becomes the two points a quarter of the
// way to its neighbours. An open line keeps its end points; a ring has none (its points are all distinct).
function chaikin(p, closed) {
  const count = p.length / 2
  const out = []
  if (closed) {
    for (let k = 0; k < count; k++) {
      const next = (k + 1) % count
      out.push(
        0.75 * p[2 * k] + 0.25 * p[2 * next], 0.75 * p[2 * k + 1] + 0.25 * p[2 * next + 1],
        0.25 * p[2 * k] + 0.75 * p[2 * next], 0.25 * p[2 * k + 1] + 0.75 * p[2 * next + 1],
      )
    }
    return out
  }
  out.push(p[0], p[1])
  for (let k = 1; k < count - 1; k++) {
    out.push(
      0.75 * p[2 * k] + 0.25 * p[2 * k - 2], 0.75 * p[2 * k + 1] + 0.25 * p[2 * k - 1],
      0.75 * p[2 * k] + 0.25 * p[2 * k + 2], 0.75 * p[2 * k + 1] + 0.25 * p[2 * k + 3],
    )
  }
  out.push(p[2 * count - 2], p[2 * count - 1])
  return out
}

// Corner points (flat, in cell units) to the simplified, smoothed [lon, lat] list of one line.
function shapeLine(grid, corners, ring) {
  let p = simplify(corners, SIMPLIFY)
  if (ring) {
    p = p.slice(0, -2) // the last point repeats the first
    // why: a very small ring can simplify to a back-and-forth line; it then keeps its corners
    if (p.length < 6) p = corners.slice(0, -2)
  }
  for (let round = 0; round < SMOOTH_ROUNDS; round++) p = chaikin(p, ring)
  const line = []
  const round3 = (v) => Math.round(v * 1000) / 1000 + 0 // + 0: no negative zero
  for (let k = 0; k < p.length; k += 2) {
    const lon = round3(grid.w + p[k] * grid.res)
    const lat = round3(grid.n - p[k + 1] * grid.res)
    const prev = line[line.length - 1]
    if (prev === undefined || prev[0] !== lon || prev[1] !== lat) line.push([lon, lat])
  }
  if (ring) line.push(line[0])
  return line
}

// A ring cut open at a place where the flag changes, so that its first and last runs are not one run.
function startAtFlagChange(ring, sourced) {
  const count = ring.edges.length
  for (let k = 0; k < count; k++) {
    if (sourced[ring.edges[k]] === sourced[ring.edges[(k + count - 1) % count]]) continue
    return {
      ring: true,
      edges: ring.edges.slice(k).concat(ring.edges.slice(0, k)),
      corners: ring.corners.slice(k, count).concat(ring.corners.slice(0, k + 1)),
    }
  }
  return ring
}

/**
 * The lines between provinces, as [{ coordinates: [[lon, lat], ...], approx }]. The cell edges between two cells
 * of different non-zero labels (empty land and the edge of the grid draw no line) are joined into chains between
 * the corners where 1, 3 or 4 edges meet (a chain that closes on itself is a ring), each chain is cut into runs
 * by flag, and each run is simplified and smoothed. An edge is sourced when a cell on either side is fixed or a
 * barrier cell lies within 2 cells of either side; a run is sourced (approx: false) when its edges are. A run
 * keeps its end points, so lines that meet at a corner end at the same point. Coordinates are rounded to 0.001
 * degrees.
 */
export function traceLines(grid, labels, { fixed = null, barrier = null } = {}) {
  const { W, H, res } = grid
  const stride = W + 1
  // the edges, each between two corners (key = row * stride + column of the corner), with its flag and length
  const cornerA = []
  const cornerB = []
  const sourcedOf = []
  const kmOf = []
  const rowKm = new Float64Array(H + 1)
  for (let y = 0; y <= H; y++) rowKm[y] = res * KM_PER_DEGREE_LON * Math.cos(((grid.n - y * res) * Math.PI) / 180)
  const northSouthKm = res * KM_PER_DEGREE_LAT
  // the flag of the edge between cells i and j: 1 when sourced
  const sourced = (i, j) => {
    if (fixed !== null && (fixed[i] !== 0 || fixed[j] !== 0)) return 1
    return barrier !== null && (barrierNear(grid, barrier, i) || barrierNear(grid, barrier, j)) ? 1 : 0
  }
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      const a = labels[i]
      if (a === 0) continue
      if (x + 1 < W) {
        const b = labels[i + 1]
        if (b !== 0 && b !== a) {
          cornerA.push(y * stride + x + 1)
          cornerB.push((y + 1) * stride + x + 1)
          sourcedOf.push(sourced(i, i + 1))
          kmOf.push(northSouthKm)
        }
      }
      if (y + 1 < H) {
        const b = labels[i + W]
        if (b !== 0 && b !== a) {
          cornerA.push((y + 1) * stride + x)
          cornerB.push((y + 1) * stride + x + 1)
          sourcedOf.push(sourced(i, i + W))
          kmOf.push(rowKm[y + 1])
        }
      }
    }
  }
  const edgeCount = cornerA.length
  if (edgeCount === 0) return []

  // the corner graph: corners numbered in the order they are met, at most 4 edges at a corner
  const numberOf = new Map()
  const keys = []
  const number = (key) => {
    let c = numberOf.get(key)
    if (c === undefined) {
      c = keys.length
      numberOf.set(key, c)
      keys.push(key)
    }
    return c
  }
  const from = new Int32Array(edgeCount)
  const to = new Int32Array(edgeCount)
  for (let e = 0; e < edgeCount; e++) {
    from[e] = number(cornerA[e])
    to[e] = number(cornerB[e])
  }
  const degree = new Uint8Array(keys.length)
  const incident = new Int32Array(keys.length * 4)
  for (let e = 0; e < edgeCount; e++) {
    incident[from[e] * 4 + degree[from[e]]++] = e
    incident[to[e] * 4 + degree[to[e]]++] = e
  }

  // chains: from each corner of degree other than 2 along every unused edge to the next such corner; what is
  // left are rings, whose corners all have degree 2
  const used = new Uint8Array(edgeCount)
  const chains = []
  const walk = (start, first) => {
    const corners = [start]
    const edges = []
    let at = start
    let e = first
    for (;;) {
      used[e] = 1
      edges.push(e)
      at = from[e] === at ? to[e] : from[e]
      corners.push(at)
      if (degree[at] !== 2 || at === start) break
      const one = incident[at * 4]
      e = one === e ? incident[at * 4 + 1] : one
    }
    return { corners, edges, ring: at === start && degree[start] === 2 }
  }
  for (let c = 0; c < keys.length; c++) {
    if (degree[c] === 2) continue
    for (let t = 0; t < degree[c]; t++) {
      const e = incident[c * 4 + t]
      if (!used[e]) chains.push(walk(c, e))
    }
  }
  for (let e = 0; e < edgeCount; e++) if (!used[e]) chains.push(walk(from[e], e))

  const lines = []
  for (const found of chains) {
    const chain = found.ring ? startAtFlagChange(found, sourcedOf) : found
    const runs = flagRuns(chain.edges, sourcedOf, kmOf)
    for (const run of runs) {
      const corners = []
      for (let k = run.from; k <= run.to; k++) {
        const key = keys[chain.corners[k]]
        const x = key % stride
        corners.push(x, (key - x) / stride)
      }
      const whole = chain.ring && runs.length === 1
      lines.push({ coordinates: shapeLine(grid, corners, whole), approx: run.sourced === 0 })
    }
  }
  return lines
}

// For each label (arrays indexed by label): its area in km2, and the deepest cell of its largest part, or -1 when
// the label has no cell. A part is a set of cells of one label joined through their 8 neighbours; the largest by
// area is taken (the first in row order on a tie), and in it the cell of greatest depth (the first in row order on
// a tie). The parts come from runs of one label along each row: each run is joined to the runs of the row above that
// touch it, by a union-find whose root is always the first run of its part in row order.
function largestParts(grid, labels, depth, rowArea) {
  const { W, H } = grid
  const runFirst = [] // the index of the first cell of each run
  const runLength = []
  const parent = []
  const find = (r) => {
    while (parent[r] !== r) {
      parent[r] = parent[parent[r]]
      r = parent[r]
    }
    return r
  }
  let aboveFrom = 0 // the runs of the row above are aboveFrom .. aboveTo - 1
  let aboveTo = 0
  for (let y = 0; y < H; y++) {
    const row = y * W
    const above = row - W
    const rowFrom = runFirst.length
    let p = aboveFrom
    let x = 0
    while (x < W) {
      const l = labels[row + x]
      if (l === 0) {
        x++
        continue
      }
      let end = x + 1
      while (end < W && labels[row + end] === l) end++
      const run = runFirst.length
      runFirst.push(row + x)
      runLength.push(end - x)
      parent.push(run)
      // a run above touches this one when it ends at column x or later and starts at column end or earlier
      while (p < aboveTo && runFirst[p] - above + runLength[p] < x) p++
      for (let q = p; q < aboveTo && runFirst[q] - above <= end; q++) {
        if (labels[runFirst[q]] !== l) continue
        const a = find(q)
        const b = find(run)
        if (a < b) parent[b] = a
        else if (b < a) parent[a] = b
      }
      x = end
    }
    aboveFrom = rowFrom
    aboveTo = runFirst.length
  }
  // the area and the deepest cell of each part, kept at its root; the runs of a part come in row order, so a strict
  // > leaves the first cell among equals
  const runs = runFirst.length
  const partArea = new Float64Array(runs)
  const partDepth = new Int32Array(runs).fill(-1)
  const partCell = new Int32Array(runs)
  for (let r = 0; r < runs; r++) {
    const root = find(r)
    const first = runFirst[r]
    partArea[root] += runLength[r] * rowArea[(first / W) | 0]
    let deepest = first
    for (let c = first + 1, end = first + runLength[r]; c < end; c++) if (depth[c] > depth[deepest]) deepest = c
    if (depth[deepest] > partDepth[root]) {
      partDepth[root] = depth[deepest]
      partCell[root] = deepest
    }
  }
  const area = new Float64Array(MAX_LABEL + 1)
  const largest = new Float64Array(MAX_LABEL + 1)
  const cell = new Int32Array(MAX_LABEL + 1).fill(-1)
  for (let r = 0; r < runs; r++) {
    if (parent[r] !== r) continue
    const l = labels[runFirst[r]]
    area[l] += partArea[r]
    if (partArea[r] > largest[l]) {
      largest[l] = partArea[r]
      cell[l] = partCell[r]
    }
  }
  return { area, cell }
}

/**
 * The label points: a Map from label to { lon, lat, area } for each label whose area is at least minAreaKm2.
 * A label may have several parts (sets of its cells joined through their 8 neighbours); the point goes in the part
 * with the largest area, at the centre of the cell with the greatest distance to the nearest cell of another label
 * (empty land is another label) or to the edge of the grid, by a two-pass 3-4 chamfer distance. The first part, and
 * in it the first cell, in row order wins a tie. The area is that of the whole label, all its parts, in km2 as a
 * whole number; the limit applies to it.
 */
export function labelPoints(grid, labels, minAreaKm2 = 2000) {
  const { W, H, size } = grid
  const rowArea = new Float64Array(H)
  for (let y = 0; y < H; y++) rowArea[y] = grid.cellArea(y)
  // why: the distance of a cell counts only through cells of its own label; another label, empty land and the
  // outside of the grid are sources, so one pair of passes serves all labels
  const d = new Int32Array(size)
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      const l = labels[i]
      if (l === 0) continue
      let v = x > 0 && labels[i - 1] === l ? d[i - 1] + 3 : 3
      if (y === 0) {
        v = Math.min(v, 3)
      } else {
        const up = i - W
        if (labels[up] === l) v = Math.min(v, d[up] + 3)
        else v = Math.min(v, 3)
        if (x > 0) v = Math.min(v, labels[up - 1] === l ? d[up - 1] + 4 : 4)
        else v = Math.min(v, 4)
        if (x + 1 < W) v = Math.min(v, labels[up + 1] === l ? d[up + 1] + 4 : 4)
        else v = Math.min(v, 4)
      }
      d[i] = v
    }
  }
  for (let y = H - 1, i = size - 1; y >= 0; y--) {
    for (let x = W - 1; x >= 0; x--, i--) {
      const l = labels[i]
      if (l === 0) continue
      let v = d[i]
      if (y === H - 1) {
        v = Math.min(v, 3)
      } else {
        const down = i + W
        v = Math.min(v, labels[down] === l ? d[down] + 3 : 3)
        v = Math.min(v, x > 0 ? (labels[down - 1] === l ? d[down - 1] + 4 : 4) : 4)
        v = Math.min(v, x + 1 < W ? (labels[down + 1] === l ? d[down + 1] + 4 : 4) : 4)
      }
      v = Math.min(v, x + 1 < W && labels[i + 1] === l ? d[i + 1] + 3 : 3)
      d[i] = v
    }
  }
  const { area, cell } = largestParts(grid, labels, d, rowArea)
  const points = new Map()
  for (let l = 1; l <= MAX_LABEL; l++) {
    if (cell[l] < 0 || area[l] < minAreaKm2) continue
    points.set(l, { lon: grid.lonOf(cell[l] % W), lat: grid.latOf((cell[l] / W) | 0), area: Math.round(area[l]) })
  }
  return points
}
