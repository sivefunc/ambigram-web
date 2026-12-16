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

// A reach below the requested one narrows this post to fit a thin stroke.
type Post = { point: Vec3; from?: number; top?: number; bottom?: number; reach?: number }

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

const margin = 0.02
// Largest reach of a post centered at (u, v) that stays inside one section.
function room(sections: Rect[], u: number, v: number) {
  return sections.reduce(
    (best, { min: l, max: h }) =>
      Math.max(best, Math.min(u - l[0], h[0] - u, v - l[1], h[1] - v) - margin),
    -Infinity,
  )
}

function seatBranch(piece: Manifold, [x, y, z]: Vec3, reach: number, smallest: number): Post {
  const { min, max } = piece.boundingBox()
  // Heights of the upward faces under (u, v), from the highest down.
  const landings = (u: number, v: number) =>
    piece
      .rayCast([u, v, z - 0.001], [u, v, min[2] - 1])
      .filter((h) => h.crossing === 1)
      .map((h) => h.position[2])
  const cache = new Map<number, Rect[]>()
  const at = (height: number) => {
    if (!cache.has(height)) cache.set(height, rectangles(piece, height))
    return cache.get(height)!
  }
  // Move inward just enough to seat the cap. Keep the low point inside
  // the shaft so that its first layer still has material under it.
  function place(r: number, [sx, sy]: Vec2): Post | undefined {
    const from = landings(sx, sy)[0]
    const clearance = r + margin
    for (const dz of [0.3, 0.5, 0.75, 1, 1.3, 1.65, 2.1, 2.6, 3.2]) {
      if (z + dz >= max[2]) break
      for (const box of at(z + dz)) {
        const a = box.min,
          b = box.max
        if (b[0] - a[0] < 2 * clearance || b[1] - a[1] < 2 * clearance) continue
        const u = Math.max(a[0] + clearance, Math.min(sx, b[0] - clearance))
        const v = Math.max(a[1] + clearance, Math.min(sy, b[1] - clearance))
        if (Math.hypot(u - sx, v - sy) > r * 0.96) continue
        const base = landings(u, v)[0]
        if (from !== undefined && (base === undefined || base < from - 2 * reach)) continue
        return { point: [u, v, z], top: z + dz, from: base }
      }
    }
  }
  // The midpoint of a curved start can fall beside the stroke, or over a
  // gap where the stroke splits higher up. Then also try points spread over
  // the start section, as deep inside as it allows, nearest first.
  const targets: Vec2[] = [[x, y]]
  if (z + 0.05 < max[2]) {
    const spread: Vec2[] = []
    for (const { min: a, max: b } of at(z + 0.05)) {
      const steps = (lo: number, hi: number) => {
        const inset = Math.min((hi - lo) / 2, reach + margin)
        return [0, 0.25, 0.5, 0.75, 1].map((t) => lo + inset + t * (hi - lo - 2 * inset))
      }
      for (const u of steps(a[0], b[0])) for (const v of steps(a[1], b[1])) spread.push([u, v])
    }
    const distance = ([u, v]: Vec2) => Math.hypot(u - x, v - y)
    // Stay close enough that the post still holds up the middle of the start.
    const close = spread.filter((p) => distance(p) <= reach + margin)
    targets.push(...close.sort((p, q) => distance(p) - distance(q)).slice(0, 12))
  }
  // Keep the full post when any section holds it. Otherwise narrow it in
  // 0.05 mm steps, so that a thin tip gets the widest post it can hide.
  let post: Post | undefined
  let r = reach
  let target = targets[0]
  for (let step = 0; !post; step++) {
    // End on the smallest post even when the steps do not land on it.
    r = Math.max(reach - 0.05 * step, smallest)
    for (target of targets) if ((post = place(r, target))) break
    if (r <= smallest) break
  }
  if (!post) {
    // Narrow tips can be smaller than the smallest post throughout. Stop
    // the cap where a thin ledge ends instead of poking out above it.
    // Prefer the nearest point inside the start over a midpoint beside it.
    const [px, py] = (target = targets[1] ?? targets[0])
    const exit = piece.rayCast([px, py, z + 0.001], [px, py, max[2] + 1]).find((h) => h.crossing === -1)
      ?.position[2]
    r = Math.min(reach, smallest)
    post = { point: [px, py, z], top: Math.min(z + 0.6, exit ?? max[2]), from: landings(px, py)[0] }
  }
  const [u, v] = post.point
  if (post.from !== undefined) {
    // Seat the shaft inside the stroke below. A narrow stroke narrows the
    // post again. A stroke too thin for the smallest post is passed by,
    // so that the shaft lands lower or on the base instead of hanging
    // over its edge.
    const levels = landings(u, v)
    post.from = undefined
    for (const level of levels) {
      let best = -Infinity,
        depth: number | undefined
      for (const d of [0.25, 0.5, 0.8, 1.2, 1.6, 2.2]) {
        if (level - d <= min[2]) break
        const hold = room(at(level - d), u, v)
        if (hold >= r) {
          depth = d
          best = r
          break
        }
        if (hold > best) {
          best = hold
          depth = d
        }
      }
      // The narrower post must still cover the start it holds up.
      const narrowed = Math.min(r, best)
      const covers = Math.hypot(u - target[0], v - target[1]) <= narrowed * 0.96
      if (depth !== undefined && narrowed >= smallest && covers) {
        post.from = level
        post.bottom = level - depth
        r = narrowed
        break
      }
    }
  }
  if (r < reach - 1e-9) post.reach = r
  return post
}

// A connected letter can still grow a new branch in midair. Merge adjoining
// vertices at the same Z, then discard every plateau with a downhill edge.
// The remaining local minima identify branch starts without slicing the full
// object. The first 0.36 mm is already handled by the footprint algorithm.
export function branchSupports(piece: Manifold, reach: number, smallest = reach) {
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
    supports.push(seatBranch(piece, [x, y, height], reach, smallest))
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

// Seat the cap inside a detached island like a branch start, then anchor
// the shaft below it. A knife-edge underside otherwise exposes the cap.
export function islandPost(
  island: Manifold,
  joint: Manifold,
  point: Vec3,
  floor: number,
  reach: number,
  smallest: number,
): Post {
  const { point: seated, top, reach: fit } = seatBranch(island, point, reach, smallest)
  return { ...islandAnchor(joint, seated, floor), top, reach: fit }
}
