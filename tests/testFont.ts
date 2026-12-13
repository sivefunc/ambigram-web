import { existsSync, readFileSync } from 'node:fs'
import { parse } from 'opentype.js'
import type { Typeface } from '../src/model'

export function testFont(face: Typeface | 'advent-pro') {
  if (typeof face !== 'string') throw Error('Missing fixture')
  const path = 'src/fonts/' + face + '.woff'
  return parse(
    Uint8Array.from(readFileSync(existsSync(path) ? path : 'tests/fixtures/fonts/' + face + '.woff'))
      .buffer,
  )
}
