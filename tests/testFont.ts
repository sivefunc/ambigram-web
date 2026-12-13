import { existsSync, readFileSync } from 'node:fs'
import { parse } from 'opentype.js'
import { fonts, type Typeface } from '../src/model'

export function testFont(face: Typeface | 'advent-pro') {
  if (typeof face !== 'string') throw Error('Missing fixture')
  const bundled = 'src/fonts/' + face + '.woff'
  const weight = face === 'advent-pro' ? 900 : fonts[face].weight
  const path = existsSync(bundled)
    ? bundled
    : new URL(import.meta.resolve(`@fontsource/${face}/files/${face}-latin-${weight}-normal.woff`))
  return parse(Uint8Array.from(readFileSync(path)).buffer)
}
