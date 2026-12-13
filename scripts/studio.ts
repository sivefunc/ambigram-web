// Run before rendering the studio stills in Blender.
import { mkdirSync, writeFileSync } from 'node:fs'
import { paint } from '../src/paint'
import { studioModels } from './collection'
mkdirSync('test-results/studio', { recursive: true })
let index = 0
for await (const { model: m, design } of studioModels()) {
  const { materials, colors } = paint(m, design)
  writeFileSync(
    'test-results/studio/' + index++ + '.json',
    JSON.stringify({
      positions: [...m.positions],
      indices: [...m.indices],
      materials: [...materials],
      colors,
    }),
  )
}
