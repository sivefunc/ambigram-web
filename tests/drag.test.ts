import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import Module from 'manifold-3d'
import { readFileSync } from 'node:fs'
import { readProject } from '../src/project'
import { testFont } from './testFont'
import { build } from '../src/geometry'
import { beginMove, planarDelta, target } from '../src/drag'
import { perimeter } from '../src/engraving'

const lib = await Module()
lib.setup()
const { design } = readProject(readFileSync('tests/fixtures/projects/Studio.ambiform.json', 'utf8'))
const m = build(lib, testFont(design.font), design)

test('a grab stays under the cursor across camera rotations and below the plate', () => {
  for (const angle of [0, 0.5, 1.4])
    for (const az of [-2, 0, 1.5, 4])
      for (const el of [-1.57, 0.25, 1.57]) {
        const [x, y] = planarDelta(4, -3, az, el, angle)
        const c = Math.cos(az - angle),
          s = Math.sin(az - angle)
        assert.ok(Math.abs(x * c + y * s - 4) < 1e-8)
        assert.ok(Math.abs((y * c - x * s) * Math.sin(el) + 3) < 1e-8)
      }
  assert.deepEqual(planarDelta(2, 5, 0, 0, 0), [2, 0])
})
test('grabbing the second post moves that letter and its feet only, and cancel restores every vertex', () => {
  const geometry = new T.BufferGeometry()
  const v = new T.BufferAttribute(m.positions, 3)
  geometry.setAttribute('position', v)
  geometry.setIndex(new T.BufferAttribute(m.indices, 1))
  const mesh = new T.Mesh(geometry.toNonIndexed(), new T.MeshBasicMaterial())
  const attr = mesh.geometry.getAttribute('position')
  const original = attr.array.slice()
  const faceIndex = m.facePosts.findIndex((i, k) => i > 0 && m.facePairs[k] === 2)
  assert.ok(faceIndex >= 0)
  const grab = target(m, design, { faceIndex, point: new T.Vector3() } as T.Intersection, 0.1)
  assert.ok(grab && grab.id === '1-1' && grab.post >= 0)
  const drag = beginMove(grab, m, design, mesh, new T.Scene(), m.angle, 1.57)
  const drop = drag.move(6, 3, new T.Ray())
  assert.deepEqual(drop, { id: '1-1', x: 9, y: 1 })
  for (let i = 0; i < attr.count; i++) {
    const distance = Math.hypot(attr.getX(i) - original[i * 3], attr.getY(i) - original[i * 3 + 1])
    assert.ok(Math.abs(distance - (m.facePairs[Math.floor(i / 3)] === 2 ? Math.hypot(6, 3) : 0)) < 1e-4)
    assert.equal(attr.getZ(i), original[i * 3 + 2])
  }
  drag.reset()
  assert.deepEqual(attr.array, original)
  geometry.dispose()
  mesh.geometry.dispose()
  mesh.material.dispose()
})
test('rim positions wrap at the back and map to the real outline through curved ends', () => {
  assert.ok(m.mark)
  const edge = perimeter(m.mark.ring)
  for (const fraction of [-0.499, -0.27, -0.15, 0, 0.285, 0.499]) {
    const pos: [number, number, number] = [0, 0, 0]
    edge.bend(pos, edge.length * fraction, 0, 0)
    assert.ok(Math.abs(edge.nearest(pos[0], pos[1]) - edge.length * fraction) < 1e-6)
  }
  assert.ok(Math.abs(edge.wrap(edge.length * 0.99) + edge.length * 0.01) < 1e-6)
})
