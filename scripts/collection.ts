import { readFileSync } from 'node:fs'
import { strToU8, zipSync } from 'fflate'
import Module from 'manifold-3d'
import { parse } from 'opentype.js'
import { encode } from '../src/export'
import { build } from '../src/geometry'
import { defaults, projectJSON } from '../src/project'
import { collection, samples, featured } from '../src/samples'

const downloads = [...collection, samples[featured]]

export async function* studioModels() {
  const lib = await Module()
  lib.setup()
  for (const design of [...collection, base]) {
    const bytes = readFileSync('src/fonts/' + design.font + '.woff')
    const model = build(lib, parse(Uint8Array.from(bytes).buffer), design)
    if (model.parts !== 1) throw Error('Detached pieces in ' + design.front)
    yield { model, design }
  }
}

export async function buildCollection() {
  const files: Record<string, Uint8Array> = {}
  for await (const { model, design } of studioModels()) {
    const name = design.front.replace('♥', 'O') + '-' + design.side
    files[name + '.3mf'] = encode('3mf', model, design)
    files[name + '.ambigram.json'] = strToU8(
      projectJSON({ ...defaults, design, name: design.front + ' / ' + design.side }),
    )
  }
  return zipSync(files, { level: 0, mtime: new Date(2026, 0, 1) })
}
