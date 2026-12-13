import Module from 'manifold-3d'
import assert from 'node:assert/strict'
import { testFont } from './testFont'
import { glyphReader } from '../src/layout'
import { islands } from './cases'

const lib = await Module()
lib.setup()
const chars = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789']
for (const name of Object.keys(islands) as (keyof typeof islands)[]) {
  const font = testFont(name)
  const glyph = glyphReader(font, 32)
  const known: string[] = []
  const front = chars.map((c) => {
    const section = lib.CrossSection.evenOdd(glyph(c).contours)
    const solid = section.extrude(80, 0, 0, [1, 1], true)
    const rotated = solid.rotate(90, 0, 0)
    solid.delete()
    section.delete()
    return rotated
  })
  const side = front.map((s) => s.rotate(0, 0, 90))
  for (let i = 0; i < chars.length; i++)
    for (let j = i; j < chars.length; j++) {
      const shape = front[i].intersect(side[j])
      const bits = shape.decompose()
      assert.ok(bits.length > 0 && shape.volume() > 0)
      if (bits.length > 1) known.push(chars[i] + chars[j])
      bits.forEach((p) => p.delete())
      shape.delete()
    }
  for (const s of [...front, ...side]) s.delete()
  assert.deepEqual(known, islands[name])
  console.log(
    name,
    (chars.length * (chars.length + 1)) / 2,
    'unordered pairs checked, disconnected pairs:',
    known,
  )
}
