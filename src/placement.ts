import type { Vec2, Vec3 } from 'manifold-3d'

// The base faces are convex. For each rim edge, subtract the furthest
// extent of the rotated ink along its outward normal. The remaining
// half-planes describe every valid translation of the label.
export function faceLimits(ring: Vec3[], points: Vec2[], rotation: number, bottom: boolean) {
  const c = Math.cos(rotation),
    s = Math.sin(rotation)
  const edges: { a: number; b: number; d: number; extent: number }[] = []
  let fit = Infinity
  for (const [i, [x, y]] of ring.entries()) {
    const [u, v] = ring[(i + 1) % ring.length]
    const len = Math.hypot(u - x, v - y)
    if (len < 1e-6) continue
    const a = (v - y) / len,
      b = (x - u) / len
    const d = a * x + b * y - 0.12
    const by = bottom ? -b : b
    const nx = c * a + s * by,
      ny = c * by - s * a
    let extent = 0
    for (const [px, py] of points) extent = Math.max(extent, nx * px + ny * py)
    if (extent > 0) fit = Math.min(fit, d / extent)
    edges.push({ a, b: by, d, extent })
  }
  return {
    fit,
    at: (size: number) =>
      edges.map(({ a, b, d, extent }): Vec3 => [a, b, Math.max(0, d - extent * size)]),
  }
}

export function clampLabel(x: number, y: number, limits: Vec3[]): Vec2 {
  if (limits.every(([a, b, d]) => a * x + b * y <= d + 1e-7)) return [x, y]
  // Project onto the closest feasible edge segment, including its endpoints.
  let distance = Infinity,
    result: Vec2 = [0, 0]
  for (const [a, b, d] of limits) {
    const outside = x * a + y * b - d
    if (outside < 0 || outside > distance) continue
    let lo = -Infinity,
      hi = Infinity
    for (const [u, v, k] of limits) {
      const cross = a * v - b * u,
        spare = k - d * (a * u + b * v)
      if (cross > 1e-8) hi = Math.min(hi, spare / cross)
      else if (cross < -1e-8) lo = Math.max(lo, spare / cross)
      else if (spare < -1e-6) {
        lo = Infinity
        break
      }
    }
    if (lo > hi + 1e-7) continue
    const along = Math.max(lo, Math.min(hi, a * y - b * x))
    const px = a * d - b * along,
      py = b * d + a * along
    const diff = Math.hypot(x - px, y - py)
    if (diff < distance) {
      distance = diff
      result = [px, py]
    }
  }
  return result
}
