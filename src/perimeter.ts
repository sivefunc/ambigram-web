import type { Vec3 } from 'manifold-3d'
// Local X is distance around the rim, starting at the middle of the front.
// Interpolated miter normals keep the cutter continuous across polygon vertices.
export function perimeter(points: Vec3[]) {
  const ring = points.filter(([x, y], i) => {
    const prev = points.at(i - 1)!
    return Math.hypot(x - prev[0], y - prev[1]) > 1e-6
  })
  let length = 0,
    front = 0
  const edges = ring.map(([x, y], i) => {
    const [a, b] = ring[(i + 1) % ring.length],
      dx = a - x,
      dy = b - y,
      len = Math.hypot(dx, dy),
      start = length
    if (y < 0 && x <= 0 && a >= 0 && dx > 0) front = start - (x * len) / dx
    length += len
    return { start, x, y, dx, dy, len, nx: dy / len, ny: -dx / len }
  })
  const normals = edges.map(({ nx, ny }, i) => {
    const prev = edges.at(i - 1)!,
      k = 1 + nx * prev.nx + ny * prev.ny
    return [(nx + prev.nx) / k, (ny + prev.ny) / k]
  })
  function bend(v: Vec3, offset: number, level: number, depth: number) {
    const dist = (((front + offset + v[0]) % length) + length) % length
    let i = edges.length - 1
    while (i && edges[i].start > dist) i--
    const { x, y, dx, dy, start, len } = edges[i],
      f = (dist - start) / len
    const n = normals[i],
      m = normals[(i + 1) % edges.length]
    const z = v[2] - depth
    v[2] = v[1] + level
    v[0] = x + dx * f + ((1 - f) * n[0] + f * m[0]) * z
    v[1] = y + dy * f + ((1 - f) * n[1] + f * m[1]) * z
  }
  function angle(offset: number) {
    const v: Vec3 = [0, 0, 1],
      p: Vec3 = [0, 0, 0]
    bend(v, offset, 0, 0)
    bend(p, offset, 0, 0)
    return Math.atan2(v[0] - p[0], p[1] - v[1])
  }
  // The perimeter coordinate wraps at the back. Keep the nearest point to the grab.
  function nearest(u: number, v: number) {
    let best = Infinity,
      at = 0
    for (const { x, y, dx, dy, len, start } of edges) {
      const f = Math.min(1, Math.max(0, ((u - x) * dx + (v - y) * dy) / (len * len)))
      const error = (x + dx * f - u) ** 2 + (y + dy * f - v) ** 2
      if (error < best) {
        best = error
        at = start + len * f - front
      }
    }
    return wrap(at)
  }
  function wrap(x: number) {
    return ((x + 1.5 * length) % length) - length / 2
  }
  return { length, bend, angle, nearest, wrap }
}
