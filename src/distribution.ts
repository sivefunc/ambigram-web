import type { Vec2 } from 'manifold-3d'
import type { Shape, Distribution, Comparison } from './model'
import { pairs, type Letter } from './layout'

export function pedestal(
  cells: ReturnType<typeof pairs>,
  kind: Shape['base'],
  h: number,
  extra = 0,
  fixed?: { angle: number; x: number; y: number },
) {
  const [x0, y0] = cells[0],
    [xn, yn] = cells.at(-1)!
  const angle =
    fixed?.angle ??
    (cells.length === 1 ? Math.PI / 4 : Math.atan2(yn.center - y0.center, xn.center - x0.center))
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const corners: Vec2[] = []
  for (const [a, b] of cells)
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const x = a.center + (i * a.width) / 2,
          y = b.center + (j * b.width) / 2
        corners.push([x * c + y * s, y * c - x * s])
      }
  const u = corners.map((p) => p[0]),
    v = corners.map((p) => p[1])
  const cx = fixed ? fixed.x * c + fixed.y * s : (Math.min(...u) + Math.max(...u)) / 2,
    cy = fixed ? fixed.y * c - fixed.x * s : (Math.min(...v) + Math.max(...v)) / 2
  const pad = Math.max(3, 0.135 * h) + extra
  let rx = Math.max(Math.max(...u) - cx, cx - Math.min(...u)) + pad,
    ry = Math.max(Math.max(...v) - cy, cy - Math.min(...v)) + pad
  if (kind === 'circle') rx = ry = Math.max(...corners.map(([x, y]) => Math.hypot(x - cx, y - cy))) + pad
  if (kind === 'capsule') {
    const r = ry - pad
    rx =
      ry +
      Math.max(
        0,
        ...corners.map(([x, y]) => Math.abs(x - cx) - Math.sqrt(Math.max(0, r * r - (y - cy) ** 2))),
      )
  }
  if (kind === 'octagon') rx += 0.4 * Math.min(rx, ry)
  if (kind === 'ellipse') {
    // Enclose even the end glyphs, where an ellipse narrows most.
    let best = Infinity,
      a = rx,
      b = ry
    for (let i = 1; i <= 60; i++) {
      const r = rx + (i * rx) / 100
      let t = 0
      for (const [x, y] of corners) {
        t = Math.max(t, (Math.abs(y - cy) + pad) / Math.sqrt(1 - ((Math.abs(x - cx) + pad) / r) ** 2))
        if (r * t >= best) break
      }
      if (r * t < best) {
        best = r * t
        a = r
        b = t
      }
    }
    rx = a
    ry = b
  }
  return { angle, rx, ry, x: cx * c - cy * s, y: cx * s + cy * c }
}

type Cells = ReturnType<typeof pairs>
// Enumerate the C(n-1,k-1) contiguous partitions. At 12 characters there
// are at most 462 candidates. Calculate areas before asking the kernel for island counts.
export function distribute(
  a: Letter[],
  b: Letter[],
  p: Pick<Shape, 'base' | 'height' | 'distribution'> & { padding?: number },
  islands?: (a: Letter, b: Letter) => number,
) {
  const balanced = pairs(a, b)
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  const n = long.length,
    k = short.length
  const assign = (indices: number[]): Cells =>
    indices.map((j, i) => (short === a ? [a[j], b[i]] : [a[i], b[j]]))
  const classic = assign(short.flatMap((_, i) => Array(Math.floor(n / k) + (i < n % k ? 1 : 0)).fill(i)))
  const span = (w: Letter[]) => w.at(-1)!.center + w.at(-1)!.width / 2 - w[0].center + w[0].width / 2
  const widthA = span(a),
    widthB = span(b)
  function measure(cells: Cells) {
    const plate = pedestal(cells, p.base, p.height, p.padding)
    const { rx, ry } = plate
    const area =
      p.base === 'circle' || p.base === 'ellipse'
        ? Math.PI * rx * ry
        : 4 * rx * ry -
          (p.base === 'capsule'
            ? (4 - Math.PI) * ry ** 2
            : p.base === 'octagon'
              ? 2 * (0.4 * Math.min(rx, ry)) ** 2
              : 0)
    const error = cells.reduce((s, [x, y]) => s + (x.center / widthA - y.center / widthB) ** 2, 0)
    return { cells, plate, area, error }
  }
  const baseline = measure(balanced)
  const options = { balanced: baseline, classic: measure(classic), auto: baseline, optical: baseline }
  const candidates: (typeof baseline)[] = []
  const indices: number[] = []
  function visit(j: number) {
    if (indices.length === n) {
      const candidate = measure(assign(indices))
      const { optical } = options
      if (candidate.error < optical.error - 1e-10) options.optical = candidate
      candidates.push(candidate)
      return
    }
    const last = n - indices.length - (k - j - 1)
    for (let count = j === k - 1 ? last : 1; count <= last; count++) {
      indices.push(...Array(count).fill(j))
      visit(j + 1)
      indices.length -= count
    }
  }
  if (n !== k && k > 1) {
    visit(0)
    // Bottom and top endpoints are shared by every layout. Skip them and
    // stop at the first optimal score. The kernel memoizes each character pair.
    candidates.sort((a, b) => Math.round(a.area * 1e6) - Math.round(b.area * 1e6) || a.error - b.error)
    let minimum = Infinity
    for (const candidate of candidates) {
      let count = 0
      if (islands)
        for (let i = 1; i < n - 1 && count < minimum; i++) count += islands(...candidate.cells[i])
      if (count < minimum) {
        minimum = count
        options.auto = candidate
        if (!minimum) break
      }
    }
  }
  const layouts = {} as Record<Distribution, Comparison>
  for (const key of Object.keys(options) as Distribution[]) {
    const { cells, area } = options[key]
    layouts[key] = {
      area,
      matches: cells.map(([x, y]) => ({
        id: a.indexOf(x) + '-' + b.indexOf(y),
        front: x.char,
        side: y.char,
      })),
    }
  }
  return { ...options[p.distribution], layouts }
}
