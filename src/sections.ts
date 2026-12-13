import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d'
export type Components = {
  base?: Manifold
  letters: Manifold[]
  posts: { solid: Manifold; pair: number; kind: 'Foot' | 'Branch' | 'Pad' }[]
}
export type Joint = {
  pair: number
  kind: string
  volume: number
  bands: [number, number][]
  baseVolume: number
  baseBand?: [number, number]
}
export type Slice = {
  caps: Float32Array[]
  target?: [number, number, number]
  z: number
  pair: number
  index: number
  area: number
  supportArea: number
}

export function inspectComponents(lib: ManifoldToplevel, pieces: Components) {
  const { letters, posts, base } = pieces
  const all = [...letters, ...posts.map((p) => p.solid), ...(base ? [base] : [])]
  const boxes = all.map((s) => s.boundingBox())
  const center = (axis: number) =>
    (Math.min(...boxes.map((b) => b.min[axis])) + Math.max(...boxes.map((b) => b.max[axis]))) / 2
  const cx = center(0),
    cy = center(1)
  // Keep the frame local even for very long words. The cut faces and walls
  // both use this same piece of the original engraved base.
  let crop: Manifold | undefined,
    cachedPair = -1
  function plate(pair: number) {
    if (!base || pair < 0) return base
    if (crop && cachedPair === pair) return crop
    const { min, max } = boxes[pair]
    const margin = Math.max(5, (max[2] - min[2]) * 0.15)
    const box = lib.Manifold.cube([
      max[0] - min[0] + 2 * margin,
      max[1] - min[1] + 2 * margin,
      base.boundingBox().max[2] + 2,
    ])
    const window = box.translate(min[0] - margin, min[1] - margin, -1)
    try {
      const local = base.intersect(window)
      crop?.delete()
      crop = local
      cachedPair = pair
      return crop
    } finally {
      box.delete()
      window.delete()
    }
  }
  function pairBase(pair: number) {
    if (pair < 0) return
    const mesh = plate(pair)?.getMesh()
    if (!mesh) return
    const xyz = new Float32Array(mesh.triVerts.length * 3)
    let k = 0
    for (const vertex of mesh.triVerts) {
      const i = vertex * mesh.numProp
      xyz[k++] = mesh.vertProperties[i] - cx
      xyz[k++] = mesh.vertProperties[i + 1] - cy
      xyz[k++] = mesh.vertProperties[i + 2]
    }
    return xyz
  }
  function joints(): Joint[] {
    return posts.map(({ solid, pair, kind }) => {
      const joint = solid.intersect(letters[pair])
      const seat = base && solid.intersect(base)
      const parts: Manifold[] = []
      try {
        parts.push(...joint.decompose())
        const bands = parts
          .map((piece) => {
            const { min, max } = piece.boundingBox()
            return [min[2], max[2]] as [number, number]
          })
          .sort((a, b) => a[0] - b[0])
        const seatBounds = seat && !seat.isEmpty() ? seat.boundingBox() : undefined
        return {
          pair,
          kind,
          bands,
          volume: joint.volume(),
          baseVolume: seat?.volume() ?? 0,
          baseBand: seatBounds ? [seatBounds.min[2], seatBounds.max[2]] : undefined,
        }
      } finally {
        joint.delete()
        seat?.delete()
        for (const piece of parts) piece.delete()
      }
    })
  }
  function slice(z: number, index: number, pair = -1): Slice {
    const C = lib.CrossSection,
      pool: CrossSection[] = []
    function keep(x: CrossSection) {
      pool.push(x)
      return x
    }
    function section(items: Manifold[]) {
      return keep(C.union(items.map((item) => keep(item.slice(z)))))
    }
    try {
      const selected = posts[index]
      const local = plate(pair)
      const b = section(local ? [local] : []),
        l = section(pair < 0 ? letters : [letters[pair]]),
        p = section(posts.filter((post) => pair < 0 || post.pair === pair).map((post) => post.solid))
      const marker = selected ? keep(selected.solid.slice(z)) : p
      const contact = selected ? keep(letters[selected.pair].slice(z)) : l
      const shared = keep(marker.intersect(keep(contact.add(b))))
      // Triangles of the horizontal cut in the same centered coordinates as the preview mesh.
      function cap(c: CrossSection) {
        const polys = c.toPolygons(),
          points = polys.flat()
        if (!points.length) return new Float32Array()
        const triangles = lib.triangulate(polys)
        const xyz = new Float32Array(triangles.length * 9)
        let i = 0
        for (const tri of triangles)
          for (const vertex of tri) {
            const [x, y] = points[vertex]
            xyz[i++] = x - cx
            xyz[i++] = y - cy
            xyz[i++] = z
          }
        return xyz
      }
      let target: Slice['target']
      if (selected) {
        const { min, max } = selected.solid.boundingBox()
        target = [
          (min[0] + max[0]) / 2 - cx,
          (min[1] + max[1]) / 2 - cy,
          Math.max(max[0] - min[0], max[1] - min[1], 3),
        ]
      }
      return {
        caps: [b, l, p, shared].map(cap),
        z,
        pair,
        index,
        target,
        area: shared.area(),
        supportArea: marker.area(),
      }
    } finally {
      for (const obj of pool) obj.delete()
    }
  }
  return {
    joints,
    pairBase,
    slice,
    dispose: () => {
      crop?.delete()
      all.forEach((item) => item.delete())
    },
  }
}
