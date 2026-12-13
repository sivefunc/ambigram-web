import Module from 'manifold-3d'
import { writeFileSync } from 'node:fs'
import { testFont } from './testFont'
import { corpus } from './cases'
import { build } from '../src/geometry'
import { initial } from '../src/model'

// Explicit maintenance command only. Review geometry and snapshot diffs before accepting.
const lib = await Module()
lib.setup()
const snapshot = Object.fromEntries(
  corpus.map((spec) => {
    const p = {
      ...initial,
      distribution: 'balanced' as const,
      supportType: 'pad' as const,
      lift: 1.76,
      ...spec,
    }
    const font = testFont(p.font)
    const { size, volume } = build(lib, font, p)
    return [spec.reason, [...size, volume].map((v) => +v.toFixed(5))]
  }),
)
writeFileSync('tests/golden.json', JSON.stringify(snapshot, null, 2) + '\n')
