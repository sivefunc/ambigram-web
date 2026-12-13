import { Path, type Font } from 'opentype.js'
import { symbols } from './symbols'

// Filled silhouettes work with every typeface, including offline fonts without emoji.
export function symbolPath(char: string, x = 0, size = 1) {
  const path = new Path()
  const u = (n: number) => x + n * size
  const v = (n: number) => (n - 1) * size
  const point = (a: number, b: number) => path.lineTo(u(a), v(b))
  const curve = (a: number, b: number, c: number, d: number, e: number, f: number) =>
    path.curveTo(u(a), v(b), u(c), v(d), u(e), v(f))
  if (char === '♥') {
    path.moveTo(u(0.5), v(0.99))
    curve(0.34, 0.83, 0, 0.58, 0, 0.32)
    curve(0, 0.01, 0.34, -0.065, 0.5, 0.18)
    curve(0.66, -0.065, 1, 0.01, 1, 0.32)
    curve(1, 0.58, 0.66, 0.83, 0.5, 0.99)
  } else if (char === '☾') {
    path.moveTo(u(0.6), v(0))
    curve(-0.2, 0.02, -0.08, 1.21, 0.8, 0.94)
    curve(0.36, 0.8, 0.27, 0.25, 0.6, 0)
  } else if (char === '⚡') {
    path.moveTo(u(0.54), v(0))
    point(0.13, 0.56)
    point(0.45, 0.56)
    point(0.29, 1)
    point(0.88, 0.37)
    point(0.55, 0.37)
    point(0.76, 0)
  } else {
    const n = char === '★' ? 10 : char === '◆' ? 4 : 96
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n
      const r = char === '✿' ? 0.41 + 0.09 * Math.cos(6 * a) : char === '★' && i % 2 ? 0.235 : 0.5
      const px = u(0.5 + r * Math.sin(a)),
        py = v(0.5 - r * Math.cos(a))
      if (i) path.lineTo(px, py)
      else path.moveTo(px, py)
    }
  }
  path.close()
  return path
}
export function labelPath(font: Font, text: string) {
  const path = new Path()
  let x = 0
  for (const char of text) {
    if (Object.hasOwn(symbols, char)) {
      path.extend(symbolPath(char, x + 1, 14))
      x += 16
    } else {
      if (!font.charToGlyphIndex(char))
        throw Error('This typeface cannot engrave “' + char + '”. Change the text or typeface.')
      const glyph = font.charToGlyph(char)
      path.extend(glyph.getPath(x, 0, 20))
      x += ((glyph.advanceWidth ?? font.unitsPerEm) * 20) / font.unitsPerEm
    }
  }
  return path
}
