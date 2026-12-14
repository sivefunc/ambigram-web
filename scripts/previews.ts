// Run with bun scripts/previews.ts when a gallery design or geometry changes.
import { writeFileSync, readFileSync } from 'node:fs'
import { gzipSync } from 'fflate'
import Module from 'manifold-3d'
import { parse } from 'opentype.js'
import { finishes, examples, carousel } from '../src/samples'
import { build } from '../src/geometry'
import { paint } from '../src/paint'
const lib = await Module()
lib.setup()
for (const d of [...carousel, ...finishes]) {
  const i = examples.indexOf(d)
  const m = build(lib, parse(Uint8Array.from(readFileSync('src/fonts/' + d.font + '.woff')).buffer), d)
  const { materials, colors } = paint(m, d)
  // Align the macro shot head-on with the front of the inscription.
  if (finishes.includes(d)) {
    const c = Math.cos(m.angle),
      s = Math.sin(m.angle)
    for (let j = 0; j < m.positions.length; j += 3) {
      const x = m.positions[j],
        y = m.positions[j + 1]
      m.positions[j] = x * c + y * s
      m.positions[j + 1] = y * c - x * s
    }
    for (const [a, b] of m.recesses) materials.fill(3, a, b)
  }
  const bytes = new Uint8Array(8 + m.positions.byteLength + 2 * m.indices.length + materials.length)
  if (m.positions.length / 3 > 65535 || m.parts !== 1) throw Error('Review preview mesh')
  new Uint32Array(bytes.buffer, 0, 2).set([m.positions.length, m.indices.length])
  new Float32Array(bytes.buffer, 8, m.positions.length).set(m.positions)
  new Uint16Array(bytes.buffer, 8 + m.positions.byteLength, m.indices.length).set(m.indices)
  bytes.set(materials, bytes.length - materials.length)
  if (colors.length !== 3) throw Error('Update preview palette')
  // The host does not compress this file type. A fixed date keeps the output reproducible.
  writeFileSync('src/site/' + i + '.mesh', gzipSync(bytes, { level: 9, mtime: 0 }))
}
