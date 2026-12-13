import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import Module from 'manifold-3d'
import { build } from '../src/geometry'
import { testFont } from './testFont'
import { baseTypes, initial, geometry, plainLetter } from '../src/model'
import { encode } from '../src/export'
import { paint } from '../src/paint'
import { readProject, projectJSON, defaults } from '../src/project'
import { inspectComponents } from '../src/sections'

const lib = await Module()
lib.setup()
const font = testFont(initial.font)
const studio = readProject(readFileSync('tests/fixtures/projects/Studio.ambiform.json', 'utf8'))

test('individual repeated letters own separate materials, kept in 3MF and OBJ', () => {
  const d = studio.design
  const mesh = build(lib, font, geometry(d))
  const result = paint(mesh, d)
  assert.deepEqual(new Set(result.materials), new Set([0, 1, 2, 3, 4]))
  for (const [i, id] of result.materials.entries())
    if (id !== 2) assert.equal(mesh.facePairs[i], id > 2 ? 2 : 1)
  const data = strFromU8(unzipSync(encode('3mf', mesh, d))['3D/3dmodel.model'])
  assert.match(data, /Front_2" displaycolor="#00AA77"/)
  assert.match(data, /p1="4"/)
  const obj = unzipSync(encode('obj', mesh, d))
  assert.match(strFromU8(obj['ambigram.obj']), /usemtl Front_2/)
  assert.match(strFromU8(obj['colors.mtl']), /newmtl Side_2/)
  assert.deepEqual(
    geometry({ ...d, letters: { '0-0': { ...plainLetter, front: '#123456' } } }),
    geometry({ ...d, letters: {} }),
  )
})

test('moving one pair moves its feet and preserves the other pair', () => {
  const d = studio.design
  const before = build(lib, font, { ...d, letters: {} })
  const after = build(lib, font, d)
  const width = ([l, , r]: number[]) => r - l
  const center = ([l, , r]: number[]) => (r + l) / 2
  const gap = ({ pairBounds: b }: typeof before) => center(b[1]) - center(b[0])
  assert.ok(Math.abs(width(before.pairBounds[0]) - width(after.pairBounds[0])) < 0.001)
  assert.ok(Math.abs(width(before.pairBounds[1]) * 1.1 - width(after.pairBounds[1])) < 0.001)
  assert.ok(
    Math.abs(gap(after) - gap(before) - 3 * Math.cos(after.angle) - 2 * Math.sin(after.angle)) < 0.001,
  )
  assert.equal(after.parts, 1)
  assert.equal(after.floating, 0)
})
for (const base of baseTypes) {
  if (base === 'none') continue
  test(base + ' engraving removes material on all three surfaces', () => {
    const d = { ...studio.design, base, engraving: initial.engraving }
    const blank = build(lib, font, d)
    for (const surface of ['top', 'bottom', 'rim'] as const) {
      const mesh = build(lib, font, {
        ...d,
        engraving: { ...d.engraving, text: 'Made by @X', surface, x: 57, y: -80, rotation: 20 },
      })
      assert.equal(mesh.parts, 1)
      assert.ok(mesh.markSize > 0 && mesh.recesses.length > 0 && mesh.mark?.ink.length)
      assert.ok(blank.volume - mesh.volume > 1)
      assert.equal(mesh.floating, 0)
      if (base === 'circle') assert.ok(Math.abs(mesh.size[0] - mesh.size[1]) < 0.001)
    }
  })
}
test('59 mm ESIS example has three double-ended branch joints in the last letter', () => {
  const { design } = readProject(
    readFileSync('tests/fixtures/projects/ESIS-ELEC-59mm.ambiform.json', 'utf8'),
  )
  let api: ReturnType<typeof inspectComponents> | undefined
  const m = build(lib, testFont('advent-pro'), design, undefined, (pieces) => {
    api = inspectComponents(lib, pieces)
  })
  assert.ok(api)
  try {
    assert.deepEqual(
      m.size.map((v) => +v.toFixed(1)),
      [215.2, 205.2, 74.4],
    )
    const list = api.joints()
    assert.equal(list.length, 8)
    const branches = list.filter((j) => j.kind === 'Branch' && j.pair === 3)
    assert.equal(branches.length, 3)
    for (const joint of branches) {
      assert.equal(joint.bands.length, 2)
      const [[a, b], [c, d]] = joint.bands
      assert.ok(joint.volume > 3.9 && joint.volume < 6.2)
      assert.ok(d - c > 0.74 && d - c < 1.01)
      const i = list.indexOf(joint)
      for (const z of [(a + b) / 2, (c + d) / 2]) {
        const slice = api.slice(z, i)
        assert.ok(
          slice.area > 0 && slice.area <= slice.supportArea && slice.supportArea < Math.PI * 1.2 ** 2,
        )
        assert.ok(slice.caps.slice(1).every((positions) => positions.length > 0))
        const isolated = api.slice(z, i, 3)
        assert.equal(isolated.caps[0].length, 0)
        assert.ok(isolated.target)
        const cap = isolated.caps[3]
        let surface = 0
        for (let j = 0; j < cap.length; j += 9) {
          const [x, y, h, u, v, , r, s] = cap.subarray(j, j + 9)
          assert.ok(Math.abs(h - z) < 1e-4)
          assert.ok(Math.hypot(x - isolated.target[0], y - isolated.target[1]) < 1.201)
          surface += Math.abs((u - x) * (s - y) - (v - y) * (r - x)) / 2
        }
        assert.ok(Math.abs(surface - slice.area) < 0.0001)
      }
      assert.equal(api.slice((b + c) / 2, i).area, 0)
    }
    assert.ok(list[0].baseVolume > 1)
    assert.ok(api.slice(0.1, -1).caps[0].length)
  } finally {
    api.dispose()
  }
})
test('unassisted layers also work with no plate or posts', () => {
  build(lib, font, { ...initial, base: 'none' }, undefined, (parts) => {
    const api = inspectComponents(lib, parts)
    try {
      assert.deepEqual(api.joints(), [])
      assert.equal(api.pairBase(0), undefined)
      assert.equal(api.slice(0.1, -1, 0).caps[0].length, 0)
      const s = api.slice(12, -1)
      assert.ok(s.caps[1].length)
      assert.equal(s.caps[0].length + s.caps[2].length + s.caps[3].length, 0)
    } finally {
      api.dispose()
    }
  })
})
test('shared projects restore the camera, colors, transforms and engraving and reject invalid edits', () => {
  const p = { ...studio, view: { ...defaults.view, panX: -0.3, panY: 0.1 } }
  assert.deepEqual(readProject(projectJSON(p)), p)
  for (const bad of [
    { padding: -4 },
    { engraving: { ...p.design.engraving, depth: 10 } },
    { letters: { '0-0': { ...plainLetter, scale: 0 } } },
    { letters: { '1-1': { ...plainLetter, front: 'bad' } } },
  ]) {
    assert.throws(() =>
      readProject(JSON.stringify({ ...JSON.parse(projectJSON(p)), design: { ...p.design, ...bad } })),
    )
  }
})

test('S × E shows both post ends and a cropped base that follows the selected pair', () => {
  const { design } = readProject(
    readFileSync('tests/fixtures/projects/SESISDSD-ELEC.ambiform.json', 'utf8'),
  )
  let api: ReturnType<typeof inspectComponents> | undefined
  const m = build(lib, testFont('advent-pro'), design, undefined, (parts) => {
    api = inspectComponents(lib, parts)
  })
  assert.ok(api)
  try {
    assert.equal(m.parts, 1)
    assert.equal(m.floating, 0)
    const [foot, inner] = api.joints()
    assert.deepEqual(foot.baseBand, [13.75, 14])
    assert.equal(inner.baseBand, undefined)
    assert.deepEqual(
      inner.bands.map(([a, b]) => +(b - a).toFixed(2)),
      [2.81, 1.65],
    )
    assert.equal(+inner.volume.toFixed(2), 46.41)
    const cropped = api.pairBase(0)!
    const coord = (axis: number) => cropped.filter((_, i) => i % 3 === axis)
    assert.equal(Math.max(...coord(2)), design.thickness)
    assert.equal(Math.min(...coord(2)), 0)
    const left = Math.min(...coord(0)),
      right = Math.max(...coord(0))
    assert.ok(right < 0 && right - left < m.size[0] / 4)
    const seat = api.slice(13.9, 0, 0)
    assert.ok(seat.area > 19 && Math.abs(seat.area - seat.supportArea) < 1e-5)
    assert.ok(seat.caps[0].length && seat.caps[3].length)
    for (let i = 0; i < seat.caps[0].length; i += 3)
      assert.ok(seat.caps[0][i] >= left - 0.001 && seat.caps[0][i] <= right + 0.001)
    assert.equal(api.slice(14.1, 0, 0).area, 0)
    assert.ok(api.slice(48.9, 1, 0).area > 0)
    assert.equal(api.slice(54, 1, 0).area, 0)
    assert.ok(api.slice(60.3, 1, 0).area > 0)
    assert.equal(api.slice(74.41, 1, 0).area, 0)
    assert.ok(api.pairBase(7)!.every((x, i) => i % 3 !== 0 || x > 0))
    assert.deepEqual(api.pairBase(0), cropped)
  } finally {
    api.dispose()
  }
})
