import type { CrossSection, Manifold, Vec2 } from 'manifold-3d'
import type { LayerReport, PrintReport, PairBounds } from './model'

function cross(a: Vec2, b: Vec2, c: Vec2) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}
// Signed distance to the closest edge of the convex hull of all contacts.
function margin(points: Vec2[], center: Vec2) {
  function chain(ps: Vec2[]) {
    const out: Vec2[] = []
    for (const p of ps) {
      while (out.length >= 2 && cross(out.at(-2)!, out.at(-1)!, p) <= 0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const hull = chain(points).concat(chain(points.reverse()))
  if (hull.length < 3) return 0
  return hull.reduce((best, a, i) => {
    const b = hull[(i + 1) % hull.length]
    return Math.min(best, cross(a, b, center) / Math.hypot(a[0] - b[0], a[1] - b[1]))
  }, Infinity)
}
export function inspectMesh(v: Float32Array, f: Uint32Array, parts: number): PrintReport {
  const contacts: Vec2[] = []
  for (let i = 0; i < v.length; i += 3) if (v[i + 2] < 0.0001) contacts.push([v[i], v[i + 1]])
  let total = 0,
    mx = 0,
    my = 0,
    bedArea = 0,
    overhang = 0
  for (let i = 0; i < f.length; i += 3) {
    const a = 3 * f[i],
      b = 3 * f[i + 1],
      c = 3 * f[i + 2]
    const x = v[b] - v[a],
      y = v[b + 1] - v[a + 1],
      z = v[b + 2] - v[a + 2]
    const u = v[c] - v[a],
      w = v[c + 1] - v[a + 1],
      t = v[c + 2] - v[a + 2]
    const nx = y * t - z * w,
      ny = z * u - x * t,
      nz = x * w - y * u
    // Signed tetrahedra with the origin. The common volume factor cancels.
    const mass = nx * v[a] + ny * v[a + 1] + nz * v[a + 2]
    total += mass
    mx += (mass * (v[a] + v[b] + v[c])) / 4
    my += (mass * (v[a + 1] + v[b + 1] + v[c + 1])) / 4
    if (nz >= 0) continue
    if (Math.max(v[a + 2], v[b + 2], v[c + 2]) < 0.0001) bedArea -= nz / 2
    else if (nz * nz > nx * nx + ny * ny + 1e-10) overhang += Math.hypot(nx, ny, nz) / 2
  }
  return {
    bedArea,
    overhang,
    margin: parts === 1 && total ? margin(contacts, [mx / total, my / total]) : null,
  }
}

function path(section: CrossSection) {
  return section
    .toPolygons()
    .map((poly) => 'M' + poly.map(([x, y]) => x.toFixed(3) + ' ' + (-y).toFixed(3)).join('L') + 'Z')
    .join('')
}

// Booleans and offsets dominate a scan. A point well inside a region proves most
// of them unnecessary. Anything it cannot prove still gets the exact check.
type Region = { rings: Vec2[][]; min: Vec2; max: Vec2; core: Vec2; depth: number }

// Distance to the closest edge, negative outside. Rings follow the even-odd rule.
function clearance(rings: Vec2[][], [x, y]: Vec2) {
  let nearest = Infinity,
    inside = false
  for (const ring of rings) {
    let [ax, ay] = ring[ring.length - 1]
    for (const [bx, by] of ring) {
      const dx = bx - ax,
        dy = by - ay
      if (ay <= y !== by <= y && x < ax + ((y - ay) * dx) / dy) inside = !inside
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
      const u = ax + t * dx - x,
        v = ay + t * dy - y
      nearest = Math.min(nearest, u * u + v * v)
      ax = bx
      ay = by
    }
  }
  return inside ? Math.sqrt(nearest) : -1
}

// Try the middle of the widest span on a few scanlines. Stop once it is deep enough.
function measure(section: CrossSection, enough: number): Region {
  const rings = section.toPolygons() as Vec2[][]
  const min: Vec2 = [Infinity, Infinity],
    max: Vec2 = [-Infinity, -Infinity]
  for (const ring of rings)
    for (const [x, y] of ring) {
      min[0] = Math.min(min[0], x)
      min[1] = Math.min(min[1], y)
      max[0] = Math.max(max[0], x)
      max[1] = Math.max(max[1], y)
    }
  const region: Region = { rings, min, max, core: min, depth: -1 }
  for (const f of [0.5, 0.27, 0.73, 0.11, 0.89]) {
    const y = min[1] + f * (max[1] - min[1])
    const xs: number[] = []
    for (const ring of rings) {
      let [ax, ay] = ring[ring.length - 1]
      for (const [bx, by] of ring) {
        if (ay <= y !== by <= y) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay))
        ax = bx
        ay = by
      }
    }
    xs.sort((a, b) => a - b)
    let x = 0,
      span = 0
    for (let i = 0; i + 1 < xs.length; i += 2)
      if (xs[i + 1] - xs[i] > span) {
        span = xs[i + 1] - xs[i]
        x = (xs[i] + xs[i + 1]) / 2
      }
    if (span / 2 <= region.depth) continue
    const depth = clearance(rings, [x, y])
    if (depth > region.depth) Object.assign(region, { core: [x, y], depth })
    if (depth > enough) break
  }
  return region
}

// A disc of this radius already exceeds the smallest overlap that counts as support.
const seat = 0.002
function holds(r: Region, p: Vec2) {
  return (
    p[0] > r.min[0] &&
    p[0] < r.max[0] &&
    p[1] > r.min[1] &&
    p[1] < r.max[1] &&
    clearance(r.rings, p) > seat
  )
}
const rests = (a: Region, below: Region[]) =>
  (a.depth > seat && below.some((b) => holds(b, a.core))) ||
  below.some((b) => b.depth > seat && holds(a, b.core))

// Sample at layer centers. Each distinct contour region must overlap the
// preceding layer and have room for at least one full extrusion somewhere.
export function scanLayers(
  solid: Manifold,
  step: number,
  width: number,
  pairs: PairBounds[] = [],
): LayerReport {
  if (!(step >= 0.08 && step <= 0.5 && width >= 0.2 && width <= 1.5))
    throw Error('Invalid print profile')
  const result: LayerReport = {
    step,
    width,
    thinPairs: [],
    unsupportedPairs: [],
    layers: 0,
    unsupported: 0,
    thin: 0,
    firstUnsupported: null,
    firstThin: null,
  }
  function locate(region: CrossSection, indices: number[]) {
    const { min, max } = region.bounds()
    const x = (min[0] + max[0]) / 2,
      y = (min[1] + max[1]) / 2
    const index = pairs.findIndex(
      ([left, front, right, back]) => x >= left && x <= right && y >= front && y <= back,
    )
    if (index >= 0 && !indices.includes(index)) indices.push(index)
  }
  const top = solid.boundingBox().max[2]
  // Mitered insets reach at most twice the offset, so this depth always leaves room.
  const enough = width * 1.001 + 0.001
  let previous: CrossSection | undefined,
    below: Region[] = []
  try {
    for (let i = 0; i * step < top - 1e-6; i++) {
      const z = (i * step + Math.min(top, (i + 1) * step)) / 2
      const layer = solid.slice(z)
      const regions = layer.decompose()
      const measured: Region[] = []
      const starts: string[] = [],
        thin: string[] = []
      try {
        for (const region of regions) {
          const shape = measure(region, enough)
          measured.push(shape)
          if (previous && !rests(shape, below)) {
            const overlap = region.intersect(previous)
            try {
              if (overlap.area() < 1e-6) {
                result.unsupported++
                locate(region, result.unsupportedPairs)
                result.firstUnsupported ??= z
                if (!result.map) starts.push(path(region))
              }
            } finally {
              overlap.delete()
            }
          }
          if (shape.depth > enough) continue
          const inset = region.offset(-width / 2, 'Miter')
          try {
            if (inset.isEmpty()) {
              result.thin++
              locate(region, result.thinPairs)
              if (!result.thinMap) thin.push(path(region))
              result.firstThin ??= z
            }
          } finally {
            inset.delete()
          }
        }
      } catch (e) {
        layer.delete()
        throw e
      } finally {
        regions.forEach((r) => r.delete())
      }
      if (thin.length) {
        const { min, max } = layer.bounds()
        result.thinMap = {
          bounds: [min[0] - 1, -max[1] - 1, max[0] - min[0] + 2, max[1] - min[1] + 2].join(' '),
          previous: '',
          outline: path(layer),
          problem: thin.join(''),
        }
      }
      if (starts.length && previous) {
        const { min, max } = layer.bounds()
        if (!previous.isEmpty()) {
          const other = previous.bounds()
          for (const i of [0, 1]) {
            min[i] = Math.min(min[i], other.min[i])
            max[i] = Math.max(max[i], other.max[i])
          }
        }
        result.map = {
          bounds: [min[0] - 1, -max[1] - 1, max[0] - min[0] + 2, max[1] - min[1] + 2].join(' '),
          previous: path(previous),
          outline: path(layer),
          problem: starts.join(''),
        }
      }
      previous?.delete()
      previous = layer
      below = measured
      result.layers++
    }
  } finally {
    previous?.delete()
  }
  return result
}
