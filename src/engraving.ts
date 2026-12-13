import type { CrossSection, Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d'
import type { Font } from 'opentype.js'
import { outline } from './layout'
import type { Shape } from './model'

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
export function engrave(
  lib: ManifoldToplevel,
  font: Font,
  p: Shape,
  plate: Manifold,
  ring: Vec3[],
  rx: number,
  ry: number,
  bevel: number,
  keep: <T extends Manifold | CrossSection>(x: T) => T,
) {
  const mark = p.engraving,
    t = p.thickness,
    text = mark.text.trim()
  if (!text) return { solid: plate, size: 0, id: -1, angle: 0 }
  for (const char of text)
    if (!font.charToGlyphIndex(char))
      throw Error('This typeface cannot engrave “' + char + '”. Change the text or typeface.')
  const path = font.getPath(text, 0, 0, 20, { kerning: false, features: { liga: false, rlig: false } })
  const { x1, x2, y1, y2 } = path.getBoundingBox()
  if (!(y2 > y1 && x2 > x1)) throw Error('Try different engraving text.')
  const rim = mark.surface === 'rim',
    under = mark.surface === 'bottom',
    edge = perimeter(ring)
  const angle = rim ? 0 : (mark.rotation * Math.PI) / 180,
    c = Math.abs(Math.cos(angle)),
    s = Math.abs(Math.sin(angle))
  const ratio = (x2 - x1) / (y2 - y1),
    w = c * ratio + s,
    h = s * ratio + c
  const margin = p.base === 'rectangle' || p.base === 'octagon' ? 0.79 : 0.69
  const halfX = rim ? edge.length * 0.44 : (rx - bevel - 0.5) * margin
  const halfY = rim ? t / 2 - bevel - 0.12 : (ry - bevel - 0.5) * margin
  const size = Math.min(mark.size, (2 * halfX) / w, (2 * halfY) / h),
    scale = size / (y2 - y1)
  const x = (mark.x / 100) * (rim ? edge.length / 2 : halfX - (w * size) / 2),
    y = (mark.y / 100) * (halfY - (h * size) / 2)
  const contours = outline(path, (u, v) => [(u - (x1 + x2) / 2) * scale, ((y1 + y2) / 2 - v) * scale])
  const cut = keep(lib.CrossSection.evenOdd(contours))
  const cutter = keep(cut.extrude(mark.depth + 0.3))
  let tool: Manifold
  const ink: number[] = []
  if (rim) {
    const fine = keep(cutter.refineToLength(1))
    // Use the refined flat cap so the preview wraps smoothly even on tight curves.
    const { triVerts: f, vertProperties: v } = fine.getMesh()
    for (let i = 0; i < f.length; i += 3) {
      const a = 3 * f[i],
        b = 3 * f[i + 1],
        c = 3 * f[i + 2]
      if (v[a + 2] === 0 && v[b + 2] === 0 && v[c + 2] === 0)
        ink.push(v[a], v[a + 1], v[b], v[b + 1], v[c], v[c + 1])
    }
    tool = keep(fine.warp((v) => edge.bend(v, x, t / 2 + y, mark.depth)))
  } else {
    const polygons = cut.toPolygons(),
      points = polygons.flat()
    for (const tri of lib.triangulate(polygons)) for (const i of tri) ink.push(...points[i])
    const rotated = keep(cutter.rotate(0, 0, mark.rotation))
    const placed = keep(rotated.translate(x, y, t - mark.depth))
    tool = under ? keep(keep(placed.rotate(180, 0, 0)).translate(0, 0, t)) : placed
  }
  const tagged = keep(tool.asOriginal())
  const solid = keep(plate.subtract(tagged))
  if (solid.status() !== 'NoError' || solid.volume() >= plate.volume())
    throw Error('The engraving could not be cut. Try shorter text or a larger base.')
  // The moving preview uses the same outlines and fit limits as the cutter.
  const blank = plate.getMesh()
  const preview = {
    ring,
    travel: [
      rim ? edge.length / 2 : Math.max(0, halfX - (w * size) / 2),
      Math.max(0, halfY - (h * size) / 2),
    ] as [number, number],
    width: size * ratio,
    ink: new Float32Array(ink),
    blank: { vertices: blank.vertProperties, indices: blank.triVerts },
  }
  return {
    solid,
    size,
    id: tagged.originalID(),
    angle: edge.angle((mark.x / 200) * edge.length),
    preview,
  }
}
