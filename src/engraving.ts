import type { CrossSection, Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d'
import type { Font } from 'opentype.js'
import { outline } from './layout'
import type { Shape, MarkSurface } from './model'
import { perimeter } from './perimeter'
import { clampLabel, faceLimits } from './placement'
import { labelPath } from './symbolPath'
export { perimeter } from './perimeter'

export function engrave(
  lib: ManifoldToplevel,
  font: Font,
  p: Shape,
  plate: Manifold,
  face: Vec3[],
  blank: MarkSurface['blank'],
  index: number,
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
  const path = labelPath(font, text)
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
  const centered = (scale: number) =>
    outline(path, (u, v) => [(u - (x1 + x2) / 2) * scale, ((y1 + y2) / 2 - v) * scale])
  const bounds = rim
    ? undefined
    : faceLimits(
        face,
        centered(mark.size / (y2 - y1))
          .flat()
          .map(([a, b]) => [a / mark.size, b / mark.size]),
        angle,
        under,
      )
  const size = Math.min(
    mark.size,
    mark.free && bounds ? bounds.fit : Math.min((2 * halfX) / w, (2 * halfY) / h),
  )
  const limits = bounds?.at(size) ?? []
  const travel: [number, number] = rim ? [edge.length / 2, Math.max(0, halfY - size / 2)] : [rx, ry]
  const [x, y] = clampLabel(
    (mark.x / 100) * (rim || mark.free ? travel[0] : halfX - (w * size) / 2),
    (mark.y / 100) * (rim || mark.free ? travel[1] : halfY - (h * size) / 2),
    limits,
  )
  const contours = centered(size / (y2 - y1))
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
  const preview = {
    ring,
    travel,
    limits,
    index,
    size,
    angle: edge.angle(x),
    offset: [x, y] as [number, number],
    width: size * ratio,
    ink: new Float32Array(ink),
    blank,
  }
  return {
    solid,
    size,
    id: tagged.originalID(),
    angle: edge.angle((mark.x / 200) * edge.length),
    preview,
  }
}
