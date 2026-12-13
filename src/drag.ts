import * as T from 'three'
import { perimeter } from './engraving'
import { plainLetter, type Design, type Model } from './model'

export type Drop = { id: string | null; x: number; y: number }
export type Grab = { id: string | null; post: number; hit: T.Vector3 }
const clamp = T.MathUtils.clamp
const snap = (v: number, limit: number) => Math.round(clamp(v, -limit, limit) * 10) / 10
function atFace(m: Model, d: Design, p: T.Vector3) {
  const [x, y] = m.mark!.center,
    c = Math.cos(m.angle),
    s = Math.sin(m.angle)
  return [(p.x - x) * c + (p.y - y) * s, (p.y - y) * c - (p.x - x) * s, p.z - d.thickness / 2] as const
}

// Include spaces and counters in the hit target so a thin engraving is easy to grab.
export function target(
  m: Model,
  d: Design,
  hit: T.Intersection | undefined,
  pixel: number,
): Grab | null {
  if (!hit || hit.faceIndex == null) return null
  const i = hit.faceIndex,
    pair = m.facePairs[i],
    point = hit.point
  if (pair) return { id: m.pairIds[pair - 1], post: m.facePosts[i] - 1, hit: point }
  if (!m.mark) return null
  return inscription(
    m,
    d,
    point,
    pixel,
    m.recesses.some(([start, end]) => i >= start && i < end),
  )
}
export function inscription(
  m: Model,
  d: Design,
  point: T.Vector3,
  pixel: number,
  recess = false,
): Grab | null {
  const grab = { id: null, post: -1, hit: point }
  if (recess) return grab
  const { travel, width, ring } = m.mark!,
    mark = d.engraving
  const [u, v, z] = atFace(m, d, point),
    x = (mark.x * travel[0]) / 100,
    y = (mark.y * travel[1]) / 100
  const pad = Math.min(2, 4 * pixel)
  if (mark.surface === 'rim') {
    if (Math.abs(z) > d.thickness / 2 - 0.01) return null
    const edge = perimeter(ring)
    return Math.abs(edge.wrap(edge.nearest(u, v) - x)) <= width / 2 + pad &&
      Math.abs(z - y) <= m.markSize / 2 + pad
      ? grab
      : null
  }
  const sign = mark.surface === 'top' ? 1 : -1
  if (Math.abs(z * sign - d.thickness / 2) > 0.01) return null
  const a = (mark.rotation * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  return Math.abs((u - x) * c + (v * sign - y) * s) <= width / 2 + pad &&
    Math.abs((v * sign - y) * c - (u - x) * s) <= m.markSize / 2 + pad
    ? grab
    : null
}

// Invert the orthographic projection on the horizontal build plane.
// In a head-on view depth is unobservable, so constrain travel to the visible axis.
export function planarDelta(right: number, up: number, az: number, el: number, angle: number) {
  const depth = Math.abs(Math.sin(el)) < 0.09 ? 0 : up / Math.sin(el)
  const c = Math.cos(az - angle),
    s = Math.sin(az - angle)
  return [right * c - depth * s, right * s + depth * c]
}
export function beginMove(
  grab: Grab,
  m: Model,
  d: Design,
  mesh: T.Mesh,
  scene: T.Scene,
  az: number,
  el: number,
) {
  const { id } = grab
  if (id !== null) {
    const original = d.letters[id] ?? plainLetter,
      owner = m.pairIds.indexOf(id) + 1
    const attr = mesh.geometry.getAttribute('position'),
      indices: number[] = []
    for (let i = 0; i < m.facePairs.length; i++)
      if (m.facePairs[i] === owner) indices.push(i * 3, i * 3 + 1, i * 3 + 2)
    const c = Math.cos(m.angle),
      s = Math.sin(m.angle)
    function translate(x: number, y: number) {
      const dx = x * c - y * s,
        dy = x * s + y * c
      for (const i of indices) {
        const j = m.indices[i] * 3
        attr.setXY(i, m.positions[j] + dx, m.positions[j + 1] + dy)
      }
      attr.needsUpdate = true
    }
    return {
      move(right: number, up: number) {
        const [u, v] = planarDelta(right, up, az, el, m.angle)
        const x = snap(original.x + u, 40),
          y = snap(original.y + v, 40)
        translate(x - original.x, y - original.y)
        return { id, x, y }
      },
      reset: () => translate(0, 0),
    }
  }
  const { ring, travel, center, blank, ink } = m.mark!
  const mark = d.engraving,
    edge = perimeter(ring),
    rim = mark.surface === 'rim',
    sign = mark.surface === 'bottom' ? -1 : 1
  const [hx, hy] = atFace(m, d, grab.hit)
  const start = edge.nearest(hx, hy)
  const group = new T.Group()
  group.rotation.z = m.angle
  group.position.set(center[0], center[1], 0)
  const cover = new T.BufferGeometry()
  cover.setAttribute('position', new T.BufferAttribute(blank.vertices, 3))
  cover.setIndex(new T.BufferAttribute(blank.indices, 1))
  const base = new T.Mesh(
    cover,
    new T.MeshStandardMaterial({
      color: d.colors[2],
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  const geo = new T.BufferGeometry(),
    attr = new T.BufferAttribute(new Float32Array((ink.length / 2) * 3), 3)
  geo.setAttribute('position', attr)
  const label = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: 0x3261f5,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  )
  label.frustumCulled = false
  group.add(base, label)
  scene.add(group)
  const angle = (mark.rotation * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle)
  const pct = (origin: number, delta: number, range: number) =>
    range < 1e-6 ? origin : snap(origin + (100 * delta) / range, 100)
  return {
    move(right: number, up: number, ray: T.Ray) {
      let [dx, dy] = planarDelta(right, up, az, el, m.angle)
      dy *= sign
      if (rim) {
        // Use the nearest visible point on the perimeter under the mouse, even
        // when the cursor has moved vertically off the narrow edge of the base.
        const [u, v] = atFace(m, d, ray.origin)
        const cs = Math.cos(m.angle),
          sn = Math.sin(m.angle)
        const a = ray.direction.x * cs + ray.direction.y * sn,
          b = ray.direction.y * cs - ray.direction.x * sn
        let distance = Infinity
        for (let i = 0; i < ring.length; i++) {
          const [x, y] = ring[i],
            [endX, endY] = ring[(i + 1) % ring.length],
            ex = endX - x,
            ey = endY - y
          const det = a * ey - b * ex
          if (Math.abs(det) < 1e-9) continue
          const t = ((x - u) * ey - (y - v) * ex) / det,
            f = ((x - u) * b - (y - v) * a) / det
          if (f >= 0 && f <= 1 && t >= 0) distance = Math.min(distance, t)
        }
        const found = Number.isFinite(distance)
        dx = found ? edge.wrap(edge.nearest(u + distance * a, v + distance * b) - start) : right
        dy = found
          ? ray.origin.z + distance * ray.direction.z - grab.hit.z
          : up / Math.max(0.15, Math.cos(el))
      }
      const x = rim
        ? snap((edge.wrap((mark.x * travel[0]) / 100 + dx) / travel[0]) * 100, 100)
        : pct(mark.x, dx, travel[0])
      const y = pct(mark.y, dy, travel[1])
      const offset = (x * travel[0]) / 100,
        level = (y * travel[1]) / 100
      for (let i = 0; i < ink.length; i += 2) {
        const u = ink[i],
          v = ink[i + 1]
        if (rim) {
          const p: [number, number, number] = [u, v, 0.06]
          edge.bend(p, offset, d.thickness / 2 + level, 0)
          attr.setXYZ(i / 2, ...p)
        } else
          attr.setXYZ(
            i / 2,
            offset + u * c - v * s,
            sign * (level + u * s + v * c),
            sign > 0 ? d.thickness + 0.02 : -0.02,
          )
      }
      attr.needsUpdate = true
      return { id, x, y }
    },
    reset() {
      scene.remove(group)
      cover.dispose()
      geo.dispose()
      base.material.dispose()
      label.material.dispose()
    },
  }
}
