import type { Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d'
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
  inscriptions: Pick<MarkSurface, 'offset' | 'width'>[],
  keep: (solid: Manifold) => Manifold,
) {
  const edge = perimeter(ring)
  const flute = finish === 'fluted'
  const radius = flute ? 1.25 : Math.min(1.3, (t - 0.6) / 2)
  const depth = Math.min(0.6, t * 0.15)
  const count = Math.min(180, Math.floor(edge.length / 3.6))
  const tool = flute
    ? keep(M.cylinder(t + 1, radius, radius, 16, true))
    : finish === 'dots'
      ? keep(M.sphere(radius, 12))
      : keep(keep(M.cube([radius * Math.SQRT2, 1.6, radius * Math.SQRT2], true)).rotate(0, 45, 0))
  const cuts = [plate]
  for (let i = 0; i < count; i++) {
    const arc = edge.wrap((i * edge.length) / count)
    if (inscriptions.some((m) => Math.abs(edge.wrap(arc - m.offset[0])) < m.width / 2 + radius + 1))
      continue
    const location: Vec3 = [0, 0, (finish === 'diamonds' ? 0.8 : radius) - depth]
    edge.bend(location, arc, t / 2, 0)
    const bit = finish === 'diamonds' ? keep(tool.rotate(0, 0, (edge.angle(arc) * 180) / Math.PI)) : tool
    cuts.push(keep(bit.translate(location)))
  }
  return cuts.length === 1 ? plate : keep(M.difference(cuts))
}
