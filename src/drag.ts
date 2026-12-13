import * as T from 'three'
import { perimeter } from './perimeter'
import { clampLabel } from './placement'
import { plainLetter, labelsOf, type MarkSurface, type Design, type Model } from './model'

export type Drop = { id: string | null; x: number; y: number; label?: number; scale?: number }
export type Grab = {
  id: string | null
  post: number
  hit: T.Vector3
  label?: number
  corner?: [number, number]
}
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
  return inscription(m, d, point, pixel, m.recesses.find(([start, end]) => i >= start && i < end)?.[2])
}
export function inscription(
  m: Model,
  d: Design,
  point: T.Vector3,
  pixel: number,
  recess?: number,
): Grab | null {
  const labels = labelsOf(d)
  const [u, v, z] = atFace(m, d, point)
  for (const entry of m.marks) {
    const mark = labels[entry.index]
    if (!mark) continue
    const grab = { id: null, post: -1, hit: point, label: entry.index }
    if (recess !== undefined) {
      if (recess === entry.index) return grab
      continue
    }
    const {
      width,
      ring,
      offset: [x, y],
    } = entry
    const pad = Math.min(2, 4 * pixel)
    if (mark.surface === 'rim') {
      if (Math.abs(z) > d.thickness / 2 - 0.01) continue
      const edge = perimeter(ring)
      if (
        Math.abs(edge.wrap(edge.nearest(u, v) - x)) <= width / 2 + pad &&
        Math.abs(z - y) <= entry.size / 2 + pad
      )
        return grab
      continue
    }
    const sign = mark.surface === 'top' ? 1 : -1
    if (Math.abs(z * sign - d.thickness / 2) > 0.01) continue
    const a = (mark.rotation * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a)
    if (
      Math.abs((u - x) * c + (v * sign - y) * s) <= width / 2 + pad &&
      Math.abs((v * sign - y) * c - (u - x) * s) <= entry.size / 2 + pad
    )
      return grab
  }
  return null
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
    const [l, b, r, t] = m.pairBounds[owner - 1]
    const cx = (l + r) / 2,
      cy = (b + t) / 2
    const floor = d.base === 'none' ? 0 : d.thickness
    const lift = d.supports && (d.overrides[id] ?? d.supportType) !== 'none' ? d.lift : 0
    const bottom = floor + lift - Math.min(0.34, (floor + lift) * 0.25)
    function translate(x: number, y: number, factor = 1) {
      const dx = x * c - y * s,
        dy = x * s + y * c
      for (const i of indices) {
        const j = m.indices[i] * 3,
          px = m.positions[j],
          py = m.positions[j + 1],
          pz = m.positions[j + 2]
        attr.setXYZ(
          i,
          px + dx + (px - cx) * (factor - 1),
          py + dy + (py - cy) * (factor - 1),
          pz + Math.max(0, pz - bottom) * (factor - 1),
        )
      }
      attr.needsUpdate = true
    }
    return {
      move(right: number, up: number) {
        if (grab.corner) {
          const [a, b] = grab.corner
          const factor = 1 + (a * right + b * up) / (a * a + b * b)
          const scale = clamp(Math.round(original.scale * factor), 40, 180)
          translate(0, 0, scale / original.scale)
          return { id, x: original.x, y: original.y, scale }
        }
        const [u, v] = planarDelta(right, up, az, el, m.angle)
        const x = snap(original.x + u, 40),
          y = snap(original.y + v, 40)
        translate(x - original.x, y - original.y)
        return { id, x, y }
      },
      reset: () => translate(0, 0),
    }
  }
  const all = labelsOf(d)
  const selected = m.marks.find((entry) => entry.index === grab.label) ?? m.mark!
  const { ring, travel, center, blank, offset, limits } = selected
  const mark = all[selected.index],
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
  group.add(base)
  scene.add(group)
  function preview(entry: MarkSurface) {
    const item = all[entry.index]
    const { ink } = entry
    const geo = new T.BufferGeometry(),
      attr = new T.BufferAttribute(new Float32Array((ink.length / 2) * 3), 3)
    geo.setAttribute('position', attr)
    const label = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        color: entry === selected ? 0x3261f5 : 0x505872,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    )
    label.frustumCulled = false
    group.add(label)
    const angle = (item.rotation * Math.PI) / 180,
      c = Math.cos(angle),
      s = Math.sin(angle)
    const direction = item.surface === 'bottom' ? -1 : 1
    function position(x: number, y: number) {
      for (let i = 0; i < ink.length; i += 2) {
        const u = ink[i],
          v = ink[i + 1]
        if (item.surface === 'rim') {
          const p: [number, number, number] = [u, v, 0.06]
          edge.bend(p, x, d.thickness / 2 + y, 0)
          attr.setXYZ(i / 2, ...p)
        } else
          attr.setXYZ(
            i / 2,
            x + u * c - v * s,
            direction * (y + u * s + v * c),
            direction > 0 ? d.thickness + 0.02 : -0.02,
          )
      }
      attr.needsUpdate = true
    }
    position(...entry.offset)
    return {
      position,
      dispose() {
        geo.dispose()
        label.material.dispose()
      },
    }
  }
  const overlays = m.marks.map(preview),
    moving = overlays[m.marks.indexOf(selected)]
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
      const [u, v] = clampLabel(rim ? edge.wrap(offset[0] + dx) : offset[0] + dx, offset[1] + dy, limits)
      const x = +clamp((u / travel[0]) * 100, -100, 100).toFixed(4)
      const y = travel[1] > 1e-6 ? +clamp((v / travel[1]) * 100, -100, 100).toFixed(4) : 0
      moving.position((x * travel[0]) / 100, (y * travel[1]) / 100)
      return { id, x, y, label: selected.index }
    },
    reset() {
      scene.remove(group)
      cover.dispose()
      base.material.dispose()
      overlays.forEach((o) => o.dispose())
    },
  }
}
