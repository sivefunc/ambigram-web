import { symbols } from './symbols'
import { symbolPath } from './symbolPath'
import type { Font } from 'opentype.js'
import type { Vec2 } from 'manifold-3d'

type Glyph = { char: string; width: number; contours: Vec2[][] }
export type Letter = Glyph & { center: number }

// Flatten font curves adaptively in millimetres. Control points stay within
// tolerance of the chord on both quadratic and cubic segments.
function curve(out: Vec2[], points: Vec2[], depth = 0) {
  const [x, y] = points[0],
    end = points.at(-1)!
  const dx = end[0] - x,
    dy = end[1] - y
  const flat = points.slice(1, -1).every(([u, v]) => {
    const t = Math.max(0, Math.min(1, ((u - x) * dx + (v - y) * dy) / (dx * dx + dy * dy || 1)))
    return Math.hypot(u - x - t * dx, v - y - t * dy) < 0.035
  })
  if (flat || depth >= 10) {
    out.push(end)
    return
  }
  const left = [points[0]],
    right = [end]
  while (points.length > 1) {
    const row = points
    points = row.slice(1).map(([a, b], i) => [(a + row[i][0]) / 2, (b + row[i][1]) / 2])
    left.push(points[0])
    right.unshift(points.at(-1)!)
  }
  curve(out, left, depth + 1)
  curve(out, right, depth + 1)
}

export function glyphReader(font: Font, height: number) {
  const cache = new Map<string, Glyph>()
  return (char: string): Glyph => {
    const saved = cache.get(char)
    if (saved) return saved
    const glyphIndex = font.charToGlyphIndex(char)
    const symbol = Object.hasOwn(symbols, char)
    if (!symbol && !glyphIndex)
      throw Error('This font has no ' + char + ' glyph. Choose another typeface.')
    const path = symbol ? symbolPath(char) : font.glyphs.get(glyphIndex).getPath(0, 0, font.unitsPerEm)
    const { x1, x2, y1, y2 } = path.getBoundingBox()
    if (!(x2 > x1 && y2 > y1)) throw Error('This font has no usable outline for ' + char + '.')
    const scale = height / (y2 - y1)
    const point = (x: number, y: number): Vec2 => [(x - (x1 + x2) / 2) * scale, (y2 - y) * scale]
    const contours = outline(path, point)
    const glyph = { char, width: (x2 - x1) * scale, contours }
    cache.set(char, glyph)
    return glyph
  }
}

// Track ink bounds, independent of side bearings, kerning or the other word.
export function layout(word: string, read: ReturnType<typeof glyphReader>, gap: number, height: number) {
  let x = 0
  const letters: Letter[] = []
  for (const char of word.trim()) {
    if (char === ' ') {
      x += height * 0.55
      continue
    }
    const glyph = read(char)
    letters.push({ ...glyph, center: x + glyph.width / 2 })
    x += glyph.width + gap
  }
  for (const g of letters) g.center -= (x - gap) / 2
  return letters
}

export function pairs(a: Letter[], b: Letter[]) {
  if (!a.length || !b.length) throw Error('Enter both words to generate a model.')
  const n = Math.max(a.length, b.length)
  const at = (word: Letter[], i: number) => word[Math.floor(((i + 0.5) * word.length) / n)]
  return Array.from({ length: n }, (_, i) => [at(a, i), at(b, i)] as const)
}

export function outline(path: import('opentype.js').Path, point: (x: number, y: number) => Vec2) {
  const contours: Vec2[][] = []
  let ring: Vec2[] = []
  for (const c of path.commands) {
    if (c.type === 'Z') continue
    const end = point(c.x, c.y)
    if (c.type === 'M') {
      ring = [end]
      contours.push(ring)
    }
    if (c.type === 'L') ring.push(end)
    if (c.type === 'Q') curve(ring, [ring.at(-1)!, point(c.x1, c.y1), end])
    if (c.type === 'C') curve(ring, [ring.at(-1)!, point(c.x1, c.y1), point(c.x2, c.y2), end])
  }
  return contours
}
