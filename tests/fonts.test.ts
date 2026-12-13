import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCatalog, selectFace, fontName, faceKey, cdnUrl } from '../src/fontCatalog'

const family = {
  id: 'open-sans',
  family: 'Open Sans',
  category: 'sans-serif',
  type: 'google',
  subsets: ['latin'],
  styles: ['normal'],
  weights: [400, 800, 700],
}

test('catalog accepts Google Latin upright faces and chooses the heaviest supported weight', () => {
  const results = parseCatalog([
    family,
    { ...family, styles: ['italic'] },
    { ...family, subsets: ['thai'] },
    { ...family, type: 'other' },
    { ...family, id: '../unsafe' },
    null,
  ])
  assert.equal(results.length, 1)
  assert.equal(fontName(selectFace(results[0])), 'Open Sans ExtraBold')
  const bold = selectFace(results[0], 700)
  assert.equal(fontName(bold), 'Open Sans Bold')
  assert.equal(
    cdnUrl(bold),
    'https://cdn.jsdelivr.net/fontsource/fonts/open-sans@5/latin-700-normal.woff',
  )
  assert.equal(faceKey(JSON.parse(JSON.stringify(bold))), 'open-sans-700')
  assert.throws(() => parseCatalog([]))
  assert.throws(() => cdnUrl({ ...family, id: '../unsafe', weight: 700 }))
})
test('preset and online weights share only identical faces', () => {
  const [plex] = parseCatalog([
    { ...family, id: 'ibm-plex-sans', family: 'IBM Plex Sans', weights: [400, 700] },
  ])
  assert.equal(selectFace(plex), 'ibm-plex-sans')
  assert.equal(fontName(selectFace(plex)), 'IBM Plex Sans Bold')
  assert.notEqual(faceKey(selectFace(plex, 400)), faceKey('ibm-plex-sans'))
  assert.match(cdnUrl('archivo-black'), /latin-400-normal/)
})
