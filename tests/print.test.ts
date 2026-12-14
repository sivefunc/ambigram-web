import { test } from 'node:test'
import assert from 'node:assert/strict'
import Module, { type Manifold } from 'manifold-3d'
import { testFont } from './testFont'
import { initial, type Support } from '../src/model'
import { glyphReader, layout } from '../src/layout'
import { distribute } from '../src/distribution'
import { build } from '../src/geometry'
import { inspectMesh, scanLayers } from '../src/print'
import { attachmentPoints } from '../src/supports'

const lib = await Module()
lib.setup()
const M = lib.Manifold
const font = testFont(initial.font)
const read = glyphReader(font, 32)
const word = (w: string) => layout(w, read, 3, 32)

test('all four distributions cover 144 length ratios in order and preserve repeated positions', () => {
  for (let i = 1; i <= 12; i++)
    for (let j = 1; j <= 12; j++) {
      const a = word('WI'.repeat(6).slice(0, i)),
        b = word('IM'.repeat(6).slice(0, j))
      const { layouts } = distribute(a, b, initial)
      for (const { matches, area } of Object.values(layouts)) {
        assert.equal(matches.length, Math.max(i, j))
        assert.ok(area >= layouts.auto.area - 1e-6)
        for (const axis of [0, 1]) {
          const indices = matches.map((m) => Number(m.id.split('-')[axis]))
          assert.equal(indices[0], 0)
          assert.equal(indices.at(-1), (axis ? j : i) - 1)
          for (let k = 1; k < indices.length; k++)
            assert.ok([0, 1].includes(indices[k] - indices[k - 1]))
        }
      }
    }
})

test('HOLA / MEXICO, classic prefix, proportional midpoint and optimized layout', () => {
  const { layouts } = distribute(word('HOLA'), word('MEXICO'), initial)
  assert.equal(layouts.classic.matches.map((m) => m.front).join(''), 'HHOOLA')
  assert.equal(layouts.balanced.matches.map((m) => m.front).join(''), 'HOOLAA')
  assert.equal(layouts.auto.matches.map((m) => m.front).join(''), 'HOOLLA')
  assert.ok(layouts.auto.area < layouts.balanced.area * 0.9)
  const { layouts: other } = distribute(word('WIIII'), word('ABCDEFG'), initial)
  assert.notDeepEqual(other.optical.matches, other.auto.matches)
})

test('ellipse optimization respects spaces and swapping axes', () => {
  const settings = { ...initial, base: 'ellipse' as const }
  const a = word('W  IWWI'),
    b = word('ABCDEFG')
  const { layouts } = distribute(a, b, settings)
  const flipped = distribute(b, a, settings).layouts
  for (const entry of Object.values(layouts)) assert.ok(layouts.auto.area <= entry.area + 0.000001)
  assert.ok(Math.abs(layouts.auto.area - flipped.auto.area) < 0.000001)
  assert.deepEqual(
    layouts.auto.matches.map((m) => m.id),
    flipped.auto.matches.map((m) => m.id.split('-').reverse().join('-')),
  )
})
test('Auto avoids an avoidable C / 6 island even when the base must grow', () => {
  const p = { ...initial, front: 'CA', side: 'A6A' }
  const auto = build(lib, font, p)
  const classic = build(lib, font, { ...p, distribution: 'classic' })
  assert.equal(classic.floating, 1)
  assert.equal(auto.floating, 0)
  assert.ok(auto.layouts.auto.area > auto.layouts.classic.area)
  assert.equal(auto.layouts.auto.matches[1].front, 'A')
})

function check(solid: Manifold) {
  const mesh = solid.getMesh()
  return inspectMesh(mesh.vertProperties, mesh.triVerts, 1)
}
test('a grounded box has the expected contact polygon and balance margin', () => {
  const box = M.cube([10, 8, 2])
  try {
    const report = check(box)
    assert.equal(report.bedArea, 80)
    assert.equal(report.margin, 4)
    assert.equal(report.overhang, 0)
    const layers = scanLayers(box, 0.2, 0.4)
    assert.equal(layers.layers, 10)
    assert.equal(layers.unsupported, 0)
    assert.equal(layers.thin, 0)
    assert.throws(() => scanLayers(box, 0, 0.4))
    const left = attachmentPoints(box, 'left', 1)[0],
      right = attachmentPoints(box, 'right', 1)[0]
    assert.ok(left[0] < 2 && right[0] > 8)
    assert.equal(left[1], right[1])
  } finally {
    box.delete()
  }
})
test('unstable cantilever, overhang area and narrow islands', () => {
  const leg = M.cube([1, 1, 2])
  const beam = M.cube([10, 1, 1])
  const top = beam.translate(0, 0, 2)
  const shape = leg.add(top)
  const thin = M.cube([0.3, 1, 1])
  const floating = thin.translate(3, 3, 1)
  const separated = leg.add(floating)
  try {
    const r = check(shape)
    assert.ok(r.margin! < 0)
    assert.equal(r.overhang, 9)
    const layers = scanLayers(separated, 0.2, 0.4)
    assert.equal(layers.thin, 5)
    assert.equal(layers.unsupported, 1)
    assert.equal(layers.firstUnsupported, 1.1)
    assert.equal(scanLayers(separated, 0.2, 0.25).thin, 0)
  } finally {
    for (const m of [leg, beam, top, shape, thin, floating, separated]) m.delete()
  }
})
test('layer contacts away from the middle of a region keep their exact result', () => {
  const base = M.cube([10, 10, 1])
  const outer = M.cylinder(1, 5, 5, 32),
    hole = M.cylinder(3, 4, 4, 32, true)
  const ring = outer.subtract(hole)
  const block = M.cube([10, 10, 1])
  const cases: [Manifold, [number, number, number], number][] = [
    [block, [9.99, 0, 1], 0], // a sliver of overlap far from both centers
    [block, [10, 0, 1], 1], // a shared edge without area
    [ring, [5, 5, 1], 0],
    [ring, [14.5, 5, 1], 0],
    [ring, [15.5, 5, 1], 1],
  ]
  try {
    for (const [part, offset, unsupported] of cases) {
      const top = part.translate(offset)
      const solid = base.add(top)
      try {
        const scan = scanLayers(solid, 0.2, 0.4)
        assert.equal(scan.unsupported, unsupported, offset.join())
        assert.equal(!!scan.map, !!unsupported)
        assert.equal(scan.thin, 0)
        // The 1 mm wall of the ring cannot hold a line wider than itself.
        assert.equal(scanLayers(solid, 0.2, 1.2).thin, part === ring ? 5 : 0)
      } finally {
        top.delete()
        solid.delete()
      }
    }
  } finally {
    for (const m of [base, outer, hole, ring, block]) m.delete()
  }
})
test('A / B center reaches the crossbar, Auto anchors both low feet with less volume than a pad', () => {
  function sample(supportType: Support) {
    let starts = -1
    const model = build(
      lib,
      font,
      { ...initial, front: 'A', side: 'B', supports: true, supportType },
      (solid) => {
        try {
          starts = scanLayers(solid, 0.2, 0.4).unsupported
        } finally {
          solid.delete()
        }
      },
    )
    assert.equal(model.parts, 1)
    return { starts, volume: model.volume, ...model.anchors[0] }
  }
  const auto = sample('auto'),
    center = sample('center'),
    left = sample('left'),
    right = sample('right'),
    pad = sample('pad')
  assert.equal(auto.posts, 2)
  assert.equal(center.posts, 1)
  assert.ok(center.height > auto.height)
  assert.deepEqual([auto.starts, center.starts, left.starts, right.starts, pad.starts], [0, 2, 1, 1, 0])
  assert.ok(auto.volume < pad.volume)
})
test('per-pair settings apply only to the intended repeated letter', () => {
  const p = {
    ...initial,
    front: 'AAA',
    side: 'BBB',
    supports: true,
    overrides: { '1-1': 'center', '2-2': 'none' } as const,
  }
  const model = build(lib, font, p)
  assert.deepEqual(
    model.anchors.map((a) => a.posts),
    [2, 1, 0],
  )
  assert.equal(model.parts, 1)
  assert.equal(model.floating, 0)
})

test('Auto catches a midair branch in HOLA / MEXICO that feet alone miss', () => {
  let feet = 0
  for (const supportType of ['feet', 'auto'] as const) {
    const p = {
      ...initial,
      front: 'HOLA',
      side: 'MEXICO',
      height: 22,
      spacing: 2,
      supports: true,
      supportType,
    }
    const m = build(lib, font, p, (solid) => {
      try {
        const scan = scanLayers(solid, 0.2, 0.4)
        assert.equal(scan.unsupported, supportType === 'auto' ? 0 : 1)
        assert.equal(!!scan.map, supportType === 'feet')
        assert.equal(scan.thin, 0)
      } finally {
        solid.delete()
      }
    })
    const count = m.anchors.reduce((sum, a) => sum + a.posts, 0)
    if (supportType === 'feet') feet = count
    else assert.equal(count, feet + 1)
    assert.equal(m.parts, 1)
  }
})
