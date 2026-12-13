import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/model'
import { restoreDesign } from '../src/savedDesign'

test('retired Compact distribution upgrades to Auto without losing the design', () => {
  const saved = {
    ...initial,
    front: 'HI  SKY',
    side: 'SUN',
    font: 'inter',
    distribution: 'compact',
    spacing: 5.5,
    supports: true,
    overrides: { '1-1': 'center' },
  }
  assert.deepEqual(restoreDesign(saved), { ...saved, distribution: 'auto' })
})
test('old support switch retains its pad height', () => {
  const saved = restoreDesign({ height: 16, supports: true })
  assert.equal(saved.supportType, 'pad')
  assert.equal(saved.lift, 0.88)
})
test('stale identifiers and invalid fields fall back individually', () => {
  const saved = restoreDesign({
    front: 'HOLA',
    side: null,
    font: 'retired',
    colors: null,
    distribution: 'constructor',
    overrides: { '1-0': 'left', '0-0': 'unknown' },
  })
  assert.deepEqual(saved, { ...initial, front: 'HOLA', overrides: { '1-0': 'left' } })
})
test('a current remote typeface and its layout survive reopening', () => {
  const saved = {
    ...initial,
    distribution: 'optical',
    font: { id: 'open-sans', family: 'Open Sans', weight: 700 },
    supportType: 'left',
  }
  assert.deepEqual(restoreDesign(saved), saved)
})
