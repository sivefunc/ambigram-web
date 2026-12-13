import type { Manifold, Vec2, Vec3, Rect } from 'manifold-3d'
import type { Support } from './model'

// Work in pair-local coordinates. An intersection of two perpendicular text
// prisms has rectangular cross sections at a fixed Z, even for curved glyphs.
export function attachmentPoints(piece: Manifold, method: Support, radius: number): Vec3[] {
  const { min, max } = piece.boundingBox()
  const z = min[2] + Math.min(0.36, (max[2] - min[2]) / 2)
  const slice = piece.slice(z)
  let feet: Vec2[]
  try {
    feet = slice.toPolygons().map((poly) => {
      const axes = [0, 1].map((i) => poly.map((p) => p[i]))
      return axes.map((coords, i) => {
        const lo = Math.min(...coords),
          hi = Math.max(...coords)
        const inset = Math.min((hi - lo) / 2, radius * 1.1)
        if (method === 'left' || method === 'right')
          return i === 0 && method === 'right' ? hi - inset : lo + inset
        return (lo + hi) / 2
      }) as Vec2
    })
  } finally {
    slice.delete()
  }
  const hit = ([x, y]: Vec2) => {
    const ray = piece.rayCast([x, y, min[2] - 1], [x, y, max[2] + 1])
    return ray.find((h) => h.crossing === 1)?.position
  }
  if (method === 'center') {
    // The center may meet a crossbar well above the legs, or miss entirely.
    const center = hit([(min[0] + max[0]) / 2, (min[1] + max[1]) / 2])
    if (center) return [center]
  }
  const points = feet.map(hit).filter((p): p is Vec3 => !!p)
  if (points.length) {
    if (method === 'auto' || method === 'feet') return points
    const target = [
      method === 'left' ? min[0] : method === 'right' ? max[0] : (min[0] + max[0]) / 2,
      method === 'center' ? (min[1] + max[1]) / 2 : min[1],
    ]
    const distance = (p: Vec3) => Math.hypot(p[0] - target[0], p[1] - target[1])
    return [points.sort((a, b) => distance(a) - distance(b))[0]]
  }
  // Degenerate slice or a tangential ray. Anchor at a known mesh vertex.
  const mesh = piece.getMesh()
  const v = mesh.vertProperties
  let i = 0
  for (let j = mesh.numProp; j < v.length; j += mesh.numProp) if (v[j + 2] < v[i + 2]) i = j
  return [[v[i], v[i + 1], v[i + 2]]]
}

type Post = { point: Vec3; from?: number; top?: number; bottom?: number }

// Use the actual horizontal sections of this intersection, which are products
// of one-dimensional glyph spans. A point on a curved tip alone does not
// guarantee that the whole circular end of the post will be hidden.
function rectangles(piece: Manifold, z: number): Rect[] {
  const section = piece.slice(z)
  try {
    return section.toPolygons().map((poly) => {
      const xs = poly.map((p) => p[0]),
        ys = poly.map((p) => p[1])
      return { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] }
    })
  } finally {
    section.delete()
  }
}

function seatBranch(piece: Manifold, [x, y, z]: Vec3, radius: number): Post {
  const { min, max } = piece.boundingBox()
  const below = (u: number, v: number) =>
    piece.rayCast([u, v, z - 0.001], [u, v, min[2] - 1]).find((h) => h.crossing === 1)?.position[2]
  const from = below(x, y)
  const clearance = radius + 0.02
  // Move inward just enough to seat the cap. Keep the low point inside
  // the shaft so that its first layer still has material under it.
  for (const dz of [0.3, 0.5, 0.75, 1, 1.3, 1.65, 2.1, 2.6, 3.2]) {
    if (z + dz >= max[2]) break
    for (const box of rectangles(piece, z + dz)) {
      const a = box.min,
        b = box.max
      if (b[0] - a[0] < 2 * clearance || b[1] - a[1] < 2 * clearance) continue
      const u = Math.max(a[0] + clearance, Math.min(x, b[0] - clearance))
      const v = Math.max(a[1] + clearance, Math.min(y, b[1] - clearance))
      if (Math.hypot(u - x, v - y) > radius * 0.96) continue
      const base = below(u, v)
      if (from !== undefined && (base === undefined || base < from - 2 * radius)) continue
      const result: Post = { point: [u, v, z], top: z + dz, from: base }
      if (base !== undefined) {
        for (const depth of [0.25, 0.5, 0.8, 1.2, 1.6, 2.2]) {
          if (base - depth <= min[2]) break
          const fits = rectangles(piece, base - depth).some(
            ({ min: l, max: h }) =>
              u - l[0] >= clearance &&
              h[0] - u >= clearance &&
              v - l[1] >= clearance &&
              h[1] - v >= clearance,
          )
          if (fits) {
            result.bottom = base - depth
            break
          }
        }
      }
      return result
    }
  }
  // Narrow tips can be smaller than the selected diameter throughout.
  return { point: [x, y, z], from }
}

// A connected letter can still grow a new branch in midair. Merge adjoining
// vertices at the same Z, then discard every plateau with a downhill edge.
// The remaining local minima identify branch starts without slicing the full
// object. The first 0.36 mm is already handled by the footprint algorithm.
export function branchSupports(piece: Manifold, radius: number) {
  const { triVerts: f, vertProperties: v, numProp: stride } = piece.getMesh()
  const floor = piece.boundingBox().min[2]
  const z = (i: number) => v[stride * i + 2]
  const parent = Int32Array.from({ length: v.length / stride }, (_, i) => i)
  function root(i: number) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const lower = new Set<number>()
  for (let i = 0; i < f.length; i++) {
    const a = f[i],
      b = f[i % 3 === 2 ? i - 2 : i + 1]
    if (Math.abs(z(a) - z(b)) < 0.0001) parent[root(a)] = root(b)
    else lower.add(z(a) > z(b) ? a : b)
  }
  const grounded = new Set(Array.from(lower, root))
  const groups = new Map<number, number[]>()
  for (let i = 0; i < parent.length; i++) {
    const key = root(i)
    if (grounded.has(key) || z(i) <= floor + 0.36) continue
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(i)
  }
  const supports: Post[] = []
  for (const [key, indices] of groups) {
    const mid = (axis: number) => {
      const coords = indices.map((i) => v[stride * i + axis])
      return (Math.min(...coords) + Math.max(...coords)) / 2
    }
    const x = mid(0),
      y = mid(1),
      height = z(key)
    supports.push(seatBranch(piece, [x, y, height], radius))
  }
  return supports
}

// When a detached island sits above another stroke, terminate the shaft in
// that stroke. A downward ray from just below the island excludes the island
// itself. The base remains the fallback if the ray has no usable landing.
export function islandAnchor(joint: Manifold, point: Vec3, floor: number): Post {
  const [x, y, z] = point
  const hits = joint.rayCast([x, y, floor - 0.001], [x, y, -1])
  const surface = hits.find((h) => h.crossing === 1)
  if (!surface) return { point }
  const from = surface.position[2]
  const underside = hits.find((h) => h.crossing === -1 && h.position[2] < from)?.position[2] ?? 0
  if (from - underside < 0.5 || z - from < 0.05) return { point }
  return { point, from, bottom: from - Math.min(0.6, (from - underside) / 2) }
}
