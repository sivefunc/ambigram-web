import type { Manifold, ManifoldToplevel, Vec3, CrossSection } from 'manifold-3d'
import type { MarkSurface, Shape } from './model'
import { perimeter } from './perimeter'

// Distribute cutters by physical arc length. Leave the top, bed contact and a
// smooth panel around each rim inscription intact, including across the seam.
export function textureRim(
  { Manifold: M }: ManifoldToplevel,
  plate: Manifold,
  ring: Vec3[],
  t: number,
  finish: Exclude<Shape['texture'], 'smooth' | undefined>,
  p: Shape,
  accents: Set<number>,
  inscriptions: Pick<MarkSurface, 'offset' | 'width'>[],
  keep: (solid: Manifold) => Manifold,
) {
  const edge = perimeter(ring)
  const flute = finish === 'fluted'
  const radius = flute ? 1.25 : Math.min(1.3, (t - 0.6) / 2)
  const depth = Math.min(p.relief ?? 0.6, t * 0.15, 0.65)
  const count = Math.min(180, Math.floor(edge.length / (p.pitch ?? 3.6)))
  const tool = flute
    ? keep(M.cylinder(t + 1, radius, radius, 16, true))
    : finish === 'dots'
      ? keep(M.sphere(radius, 12))
      : keep(keep(M.cube([radius * Math.SQRT2, 1.6, radius * Math.SQRT2], true)).rotate(0, 45, 0))
  const tagged = keep(tool.asOriginal())
  accents.add(tagged.originalID())
  const cuts = [plate]
  for (let i = 0; i < count; i++) {
    const arc = edge.wrap((i * edge.length) / count)
    if (inscriptions.some((m) => Math.abs(edge.wrap(arc - m.offset[0])) < m.width / 2 + radius + 1))
      continue
    const location: Vec3 = [0, 0, (finish === 'diamonds' ? 0.8 : radius) - depth]
    edge.bend(location, arc, t / 2, 0)
    const bit =
      finish === 'diamonds' ? keep(tagged.rotate(0, 0, (edge.angle(arc) * 180) / Math.PI)) : tagged
    cuts.push(keep(bit.translate(location)))
  }
  return cuts.length === 1 ? plate : keep(M.difference(cuts))
}

// A periodic shear of each extrusion produces continuous vertical ridges.
// Both sides of a stroke move together. The maximum slope stays below one
// so perpendicular shears remain one-to-one, even for narrow strokes.
export function letterPrism(
  section: CrossSection,
  span: number,
  p: Shape,
  scale: number,
  keep: (solid: Manifold) => Manifold,
) {
  const pattern = p.letterTexture
  if (!pattern || pattern === 'smooth') return keep(section.extrude(span, 0, 0, 1, true))
  const count = Math.max(1, Math.min(40, Math.round((span * scale) / (p.pitch ?? 3.6))))
  const period = span / count
  const depth = Math.min(
    (p.relief ?? 0.6) / scale,
    period * (pattern === 'reeds' ? 0.16 : 0.21),
    (p.spacing * 0.75) / scale,
  )
  const n = pattern === 'pleats' ? 2 : 8
  const ext = keep(section.extrude(span, count * n - 1, 0, 1, true))
  return keep(
    ext.warp((v) => {
      const f = (v[2] / period + count / 2) * 2 * Math.PI
      const a = Math.cos(f)
      v[0] += depth * 0.5 * (pattern === 'reeds' ? 1 - 2 * Math.max(0, a) : a)
    }),
  )
}

const ridgeDepth = (r: number, p: Shape) =>
  !p.postTexture || p.postTexture === 'smooth' ? 0 : Math.min(r * 0.22, p.relief ?? 0.6)

// Ridges stand outside the nominal radius. Placement must clear their crests.
export const postReach = (r: number, p: Shape) => r + ridgeDepth(r, p)

// Invert postReach. Ridges scale with the radius until the relief caps them.
export function postRadius(reach: number, p: Shape) {
  if (!ridgeDepth(1, p)) return reach
  const r = reach / 1.22
  return ridgeDepth(r, p) < r * 0.22 ? reach - (p.relief ?? 0.6) : r
}

export function postShaft(
  { Manifold: M, CrossSection: C }: ManifoldToplevel,
  length: number,
  r: number,
  p: Shape,
  keep: <T extends Manifold | CrossSection>(x: T) => T,
) {
  if (!p.postTexture || p.postTexture === 'smooth') return keep(M.cylinder(length, r, undefined, 24))
  const n = Math.max(4, Math.round((Math.PI * 2 * r) / (p.pitch ?? 3.6)))
  const depth = ridgeDepth(r, p)
  const pts = Array.from({ length: n * 8 }, (_, i): [number, number] => {
    const angle = (i * Math.PI) / (4 * n)
    const w = p.postTexture === 'pleats' ? Math.abs((i % 8) - 4) / 4 : (1 + Math.cos(n * angle)) / 2
    const radius = r + depth * (p.postTexture === 'reeds' ? w * w : w)
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  })
  return keep(keep(C.evenOdd([pts])).extrude(length))
}

// Keep the face engraving and its surrounding panel clear. Shallow grooves
// stop inside the chamfer and leave material under seated letters and feet.
export function textureTop(
  { CrossSection: C }: ManifoldToplevel,
  plate: Manifold,
  face: Vec3[],
  p: Shape,
  rx: number,
  ry: number,
  labels: Pick<MarkSurface, 'ink' | 'offset' | 'index'>[],
  keep: <T extends Manifold | CrossSection>(x: T) => T,
) {
  const pitch = Math.max(p.pitch ?? 3.6, rx / 90, ry / 90)
  const depth = Math.min(p.relief ?? 0.6, 0.2)
  const edge = keep(C.evenOdd([face.map(([x, y]) => [x, y])]))
  let area = keep(edge.offset(-1))
  const marks = [p.engraving, ...(p.labels ?? [])]
  for (const entry of labels) {
    const mark = marks[entry.index]
    if (mark.surface !== 'top') continue
    const a = (mark.rotation * Math.PI) / 180
    let x = 0,
      y = 0
    for (let i = 0; i < entry.ink.length; i += 2) {
      const u = entry.ink[i],
        v = entry.ink[i + 1]
      x = Math.max(x, Math.abs(u * Math.cos(a) - v * Math.sin(a)))
      y = Math.max(y, Math.abs(u * Math.sin(a) + v * Math.cos(a)))
    }
    const panel = keep(keep(C.square([2 * x + 2, 2 * y + 2], true)).translate(entry.offset))
    area = keep(area.subtract(panel))
  }
  const lines = []
  for (const across of [false, true]) {
    if (p.topTexture !== 'grid' && across !== (p.topTexture === 'across')) continue
    const a = across ? rx : ry,
      b = across ? ry : rx
    const width = Math.min(pitch * 0.32, 0.5 + (p.relief ?? 0.6))
    const strip = keep(C.square(across ? [width, 2 * b + 1] : [2 * b + 1, width], true))
    for (let k = -Math.floor(a / pitch); k <= Math.floor(a / pitch); k++) {
      lines.push(keep(strip.translate(across ? k * pitch : 0, across ? 0 : k * pitch)))
    }
  }
  const ink = keep(area.intersect(keep(C.union(lines))))
  if (ink.isEmpty()) return { plate, id: -1 }
  const tool = keep(
    keep(keep(ink.extrude(depth + 0.1)).translate(0, 0, p.thickness - depth)).asOriginal(),
  )
  return { plate: keep(plate.subtract(tool)), id: tool.originalID() }
}
