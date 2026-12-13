import Module from 'manifold-3d'
import { testFont } from './testFont'
import { corpus } from './cases'
import { build } from '../src/geometry'
import { fonts, initial } from '../src/model'

const lib = await Module()
lib.setup()
const typefaces = Object.fromEntries(
  (Object.keys(fonts) as (keyof typeof fonts)[]).map((name) => [name, testFont(name)]),
)
const samples: number[] = []
for (let run = 0; run <= 5; run++)
  for (const p of corpus) {
    const settings = { ...initial, ...p }
    if (typeof settings.font !== 'string') throw Error('Missing fixture')
    const start = performance.now()
    build(lib, typefaces[settings.font], settings)
    if (run > 0) samples.push(performance.now() - start)
  }
samples.sort((a, b) => a - b)
console.log(
  samples.length,
  'warm builds including both projections. Median',
  samples[Math.floor(samples.length * 0.5)].toFixed(1),
  'ms, p95',
  samples[Math.ceil(samples.length * 0.95) - 1].toFixed(1),
  'ms.',
)
