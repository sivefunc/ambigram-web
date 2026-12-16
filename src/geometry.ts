import type { CrossSection, Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d'
import type { Font } from 'opentype.js'
import { glyphReader, layout, type Letter } from './layout'
import { attachmentPoints, branchSupports, islandAnchor } from './supports'
import { inspectMesh } from './print'
import { textureRim, textureTop, letterPrism, postRadius, postReach, postShaft } from './texture'
import { engrave } from './engraving'
import type { Components } from './sections'
import { distribute, pedestal } from './distribution'
import { autoDiameter, labelsOf, type Shape, type Model } from './model'

// Convex hull of inset rings makes printable chamfers on both edges.
function rim(rx: number, ry: number, z: number, inset: number, kind: Shape['base']): Vec3[] {
  const oval = kind === 'ellipse' || kind === 'circle'
  if (kind === 'octagon') {
    const a = rx - inset,
      b = ry - inset,
      k = 0.4 * Math.min(rx, ry) - inset * (2 - Math.SQRT2)
    return [
      [a, b - k, z],
      [a - k, b, z],
      [-a + k, b, z],
      [-a, b - k, z],
      [-a, -b + k, z],
      [-a + k, -b, z],
      [a - k, -b, z],
      [a, -b + k, z],
    ]
  }
  const points: Vec3[] = []
  const r = kind === 'capsule' ? ry : Math.min(6, rx * 0.26, ry * 0.26)
  for (let i = 0; i < 4; i++) {
    const steps = oval ? 40 : kind === 'capsule' ? 32 : 12
    for (let j = 0; j < steps + (oval ? 0 : 1); j++) {
      const t = ((i + j / steps) * Math.PI) / 2
      const x = oval ? 0 : (rx - r) * (i === 0 || i === 3 ? 1 : -1)
      const y = oval ? 0 : (ry - r) * (i < 2 ? 1 : -1)
      points.push([
        x + ((oval ? rx : r) - inset) * Math.cos(t),
        y + ((oval ? ry : r) - inset) * Math.sin(t),
        z,
      ])
    }
  }
  return points
}

// Letter intersections depend on the characters and their texture, never on their position.
// Keep those of the last build so that moving a letter or editing the base reuses them.
type Joint = { joint: Manifold; pieces: Manifold[]; islands: number; ids: [number, number] }
export type Joints = Map<string, Joint>

export function build(
  lib: ManifoldToplevel,
  font: Font,
  p: Shape,
  retain?: (solid: Manifold) => void,
  retainPieces?: (parts: Components) => void,
  saved?: Joints,
): Model {
  const { CrossSection: C, Manifold: M } = lib
  const pool: (Manifold | CrossSection)[] = []
  function keep<T extends Manifold | CrossSection>(x: T) {
    pool.push(x)
    return x
  }
  const used = new Set<string>()
  try {
    const read = glyphReader(font, p.height)
    const word = (s: string) => layout(s, read, p.spacing, p.height)
    const solids: Manifold[] = []
    const components: Components = { letters: [], posts: [] }
    const previews: Omit<NonNullable<Model['mark']>, 'center'>[] = []
    const accentIds = new Set<number>()
    const cuts = new Map<number, number>()
    const supportIds = new Map<number, number>()
    const owners = new Map<number, number>()
    const sources = new Map<number, number>()
    const sections = new Map<string, CrossSection>()
    function section(g: Letter) {
      if (!sections.has(g.char)) sections.set(g.char, keep(C.evenOdd(g.contours)))
      return sections.get(g.char)!
    }
    function prism(g: Letter, depth: number, axis: number, scale: number) {
      const ext = scale
        ? letterPrism(section(g), depth + 2, p, scale, keep)
        : keep(section(g).extrude(depth + 2, 0, 0, 1, true))
      const face = keep(ext.rotate(90, 0, axis * 90))
      return keep(face.asOriginal())
    }
    const joints = new Map<string, Joint>()
    const repeats = new Map<string, number>()
    const plain = JSON.stringify([p.font, p.height])
    const textured = JSON.stringify([plain, p.letterTexture, p.pitch, p.relief, p.spacing])
    function cut(a: Letter, b: Letter, scale: number): Joint {
      const u = prism(a, b.width, 0, scale),
        v = prism(b, a.width, 1, scale)
      const own = saved ? <T>(x: T) => x : keep
      const joint = own(u.intersect(v))
      const pieces = joint.decompose().map((piece) => own(piece))
      const islands = joint.isEmpty()
        ? Infinity
        : pieces.filter((piece) => piece.boundingBox().min[2] > 0.001).length
      return { joint, pieces, islands, ids: [u.originalID(), v.originalID()] }
    }
    function intersection(a: Letter, b: Letter, scale = 0) {
      const position = a.center + ':' + b.center + ':' + scale
      const cached = joints.get(position)
      if (cached) return cached
      // Number repeated letters. Each pair needs its own IDs to own its faces.
      const kind = JSON.stringify([scale ? textured : plain, a.char, b.char, scale])
      const count = repeats.get(kind) ?? 0
      repeats.set(kind, count + 1)
      const key = kind + count
      const result = saved?.get(key) ?? cut(a, b, scale)
      used.add(key)
      saved?.set(key, result)
      joints.set(position, result)
      // The opposing extrusion cuts the visible face of this view.
      result.ids.forEach((id, axis) => sources.set(id, 1 - axis))
      return result
    }
    const {
      cells: original,
      layouts,
      plate,
    } = distribute(word(p.front), word(p.side), p, (a, b) => intersection(a, b).islands)
    const { angle, x, y } = plate
    const matches = layouts[p.distribution].matches
    const c = Math.cos(angle),
      s = Math.sin(angle)
    let moved = false,
      markSize = 0,
      rimAngle = angle
    const cells = original.map(([a, b], i) => {
      const edit = p.letters[matches[i].id]
      if (!edit || (!edit.x && !edit.y && edit.scale === 100)) return [a, b] as const
      moved = true
      return [
        { ...a, width: (a.width * edit.scale) / 100, center: a.center + c * edit.x - s * edit.y },
        { ...b, width: (b.width * edit.scale) / 100, center: b.center + s * edit.x + c * edit.y },
      ] as const
    })
    const overlap =
      moved &&
      cells.some(([a, b], i) =>
        cells
          .slice(i + 1)
          .some(
            ([u, v]) =>
              Math.abs(a.center - u.center) < (a.width + u.width) / 2 &&
              Math.abs(b.center - v.center) < (b.width + v.width) / 2,
          ),
      )
    const { rx, ry } = moved ? pedestal(cells, p.base, p.height, p.padding, plate) : plate
    const t = p.base === 'none' ? 0 : p.thickness
    const anchors: Model['anchors'] = []
    if (t) {
      const bevel = Math.min(0.8, t * 0.2)
      const ring = (z: number, d: number) => rim(rx, ry, z, d, p.base)
      const plate = keep(
        M.hull([...ring(0, bevel), ...ring(bevel, 0), ...ring(t - bevel, 0), ...ring(t, bevel)]),
      )
      let surface = plate
      const labels = labelsOf(p)
      if (labels.some((m) => m.text.trim())) {
        const blank = plate.getMesh()
        const cover = { vertices: blank.vertProperties, indices: blank.triVerts }
        const face = ring(0, bevel),
          edge = ring(0, 0)
        for (const [index, engraving] of labels.entries()) {
          if (!engraving.text.trim()) continue
          const carved = engrave(
            lib,
            font,
            { ...p, engraving },
            surface,
            face,
            cover,
            index,
            edge,
            rx,
            ry,
            bevel,
            keep,
          )
          surface = carved.solid
          if (carved.preview) previews.push(carved.preview)
          cuts.set(carved.id, index)
          if (index === 0) {
            markSize = carved.size
            rimAngle += carved.angle
          }
        }
      }
      if (p.topTexture && p.topTexture !== 'smooth') {
        const top = textureTop(lib, surface, ring(0, bevel), p, rx, ry, previews, keep)
        surface = top.plate
        accentIds.add(top.id)
      }
      if (p.texture && p.texture !== 'smooth') {
        surface = textureRim(
          lib,
          surface,
          ring(0, 0),
          t,
          p.texture,
          p,
          accentIds,
          previews.filter((m) => labels[m.index].surface === 'rim'),
          keep,
        )
      }
      components.base = keep(keep(surface.rotate(0, 0, (angle * 180) / Math.PI)).translate(x, y, 0))
      solids.push(components.base)
    }
    for (const [index, [a, b]] of cells.entries()) {
      const scale = (p.letters[matches[index].id]?.scale ?? 100) / 100
      const raw = intersection(
        ...original[index],
        p.letterTexture && p.letterTexture !== 'smooth' ? scale : 0,
      )
      for (const id of raw.ids) owners.set(id, index + 1)
      const joint = scale === 1 ? raw.joint : keep(raw.joint.scale(scale))
      const pieces = scale === 1 ? raw.pieces : joint.decompose().map(keep)
      if (joint.isEmpty()) throw Error('Could not intersect ' + a.char + ' and ' + b.char)
      const method = p.supports ? (p.overrides[matches[index].id] ?? p.supportType) : 'none'
      const lift = method === 'none' ? 0 : p.lift
      const bottom = t + lift - Math.min(0.34, (t + lift) * 0.25)
      const letter = keep(joint.translate(a.center, b.center, bottom))
      solids.push(letter)
      components.letters.push(letter)
      function addSupport(solid: Manifold, kind: Components['posts'][number]['kind']) {
        const tagged = keep(solid.asOriginal())
        owners.set(tagged.originalID(), index + 1)
        supportIds.set(tagged.originalID(), components.posts.length + 1)
        solids.push(tagged)
        components.posts.push({ pair: index, solid: tagged, kind })
      }
      if (method === 'pad' && lift > 0) {
        const inset = Math.min(1.3, a.width / 5, b.width / 5)
        const pad = keep(C.square([a.width - 2 * inset + 0.8, b.width - 2 * inset + 0.8], true))
        const base = keep(keep(pad.offset(inset, 'Round', 2, 24)).extrude(lift + 0.15))
        addSupport(keep(base.translate(a.center, b.center, Math.max(0, t - 0.1))), 'Pad')
      }
      const diameter = p.autoDiameter ? autoDiameter(p.height * scale) : p.diameter
      const anchor: Model['anchors'][number] = {
        diameter,
        posts: 0,
        floating: 0,
        height: 0,
        branches: 0,
      }
      anchors.push(anchor)
      for (const piece of pieces) {
        const floor = piece.boundingBox().min[2]
        const raised = floor > 0.001
        if (method === 'none') {
          if (raised) anchor.floating++
          continue
        }
        if (method === 'pad' && !raised) continue
        const radius = diameter / 2
        const reach = postReach(radius, p)
        const posts: ReturnType<typeof branchSupports> =
          !raised && lift === 0
            ? []
            : attachmentPoints(piece, method === 'pad' ? 'feet' : method, reach).map((point) =>
                raised && method === 'auto' && lift === 0
                  ? islandAnchor(joint, point, floor)
                  : { point },
              )
        if (method === 'auto') {
          // Thin strokes may narrow a branch post down to the 1.2 mm floor of autoDiameter.
          const branches = branchSupports(piece, reach, Math.min(reach, postReach(0.6, p)))
          posts.push(...branches)
        }
        for (const {
          point: [px, py, z],
          from,
          top,
          bottom: seat,
          reach: fit,
        } of posts) {
          const r = fit === undefined ? radius : postRadius(fit, p)
          const contact = from === undefined ? t : bottom + from
          const start = Math.max(0, seat === undefined ? contact - 0.25 : bottom + seat)
          const end = bottom + (top ?? z + Math.min(0.6, r))
          if (end <= start || (lift === 0 && bottom + z < t - 0.01)) continue
          const post = postShaft(lib, end - start, r, p, keep)
          addSupport(
            keep(post.translate(a.center + px, b.center + py, start)),
            from === undefined ? 'Foot' : 'Branch',
          )
          if (from !== undefined) anchor.branches++
          anchor.posts++
          if (r < radius - 1e-9)
            anchor.narrowest = Math.min(anchor.narrowest ?? diameter, Math.round(r * 20) / 10)
          anchor.height = Math.max(anchor.height, bottom + z - contact)
        }
      }
    }
    const fused = keep(keep(M.union(solids)).removeDegenerates())
    const bbox = fused.boundingBox()
    const solid = keep(
      fused.translate(-(bbox.max[0] + bbox.min[0]) / 2, -(bbox.max[1] + bbox.min[1]) / 2, 0),
    )
    if (solid.status() !== 'NoError' || solid.isEmpty())
      throw Error('Unable to build a solid. Try another typeface.')
    const parts = solid.decompose().map(keep)
    const floating = parts.filter((s) => s.boundingBox().min[2] > 0.001).length
    const mesh = solid.getMesh()
    const materials = new Uint8Array(mesh.triVerts.length / 3)
    const facePosts = new Uint16Array(materials.length)
    const facePairs = new Uint8Array(materials.length)
    const accents: Model['accents'] = []
    const recesses: Model['recesses'] = []
    mesh.runOriginalID.forEach((id, i) => {
      const start = mesh.runIndex[i] / 3,
        end = mesh.runIndex[i + 1] / 3
      materials.fill(sources.get(id) ?? 2, start, end)
      facePosts.fill(supportIds.get(id) ?? 0, start, end)
      facePairs.fill(owners.get(id) ?? 0, start, end)
      if (accentIds.has(id) || cuts.has(id)) accents.push([start, end])
      if (cuts.has(id)) recesses.push([start, end, cuts.get(id)!])
    })
    const bounds = solid.boundingBox()
    const size = bounds.max.map((v, i) => v - bounds.min[i]) as Vec3
    function project(side: boolean) {
      const aligned = side ? keep(solid.rotate(0, 0, -90)) : solid
      const projected = keep(keep(aligned.rotate(-90, 0, 0)).project())
      return keep(projected.simplify(0.009))
        .toPolygons()
        .map((poly) => 'M' + poly.map(([x, z]) => x.toFixed(4) + ' ' + (-z).toFixed(4)).join('L') + 'Z')
        .join('')
    }
    const report = inspectMesh(mesh.vertProperties, mesh.triVerts, parts.length)
    const views: [string, string] = [project(false), project(true)]
    if (retain) retain(solid.translate(0, 0, 0))
    if (retainPieces) {
      const copy = (obj: Manifold) => obj.translate(0, 0, 0)
      retainPieces({
        base: components.base && copy(components.base),
        letters: components.letters.map(copy),
        posts: components.posts.map((p) => ({ ...p, solid: copy(p.solid) })),
      })
    }
    const marks: Model['marks'] = previews.map((preview) => ({
      ...preview,
      center: [x - (bbox.max[0] + bbox.min[0]) / 2, y - (bbox.max[1] + bbox.min[1]) / 2],
    }))
    return {
      accents,
      facePosts,
      marks,
      mark: marks[0],
      markSize,
      recesses,
      rimAngle,
      overlap,
      facePairs,
      pairIds: matches.map((m) => m.id),
      print: report,
      layouts,
      anchors,
      pairBounds: cells.map(([a, b]) => {
        const cx = a.center - (bbox.max[0] + bbox.min[0]) / 2
        const cy = b.center - (bbox.max[1] + bbox.min[1]) / 2
        return [cx - a.width / 2, cy - b.width / 2, cx + a.width / 2, cy + b.width / 2]
      }),
      positions: mesh.vertProperties,
      indices: mesh.triVerts,
      materials,
      size,
      angle,
      parts: parts.length,
      floating,
      volume: solid.volume(),
      views,
    }
  } finally {
    for (const obj of pool.reverse()) obj.delete()
    for (const [key, { joint, pieces }] of saved ?? [])
      if (!used.has(key)) {
        saved!.delete(key)
        for (const obj of [joint, ...pieces]) obj.delete()
      }
  }
}
