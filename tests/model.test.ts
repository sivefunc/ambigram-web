import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { testFont } from './testFont'
import Module, { type Vec2 } from 'manifold-3d'
import { strFromU8, unzipSync } from 'fflate'
import { corpus, islands } from './cases'
import { build, type Joints } from '../src/geometry'
import { initial, clean, fonts, type Shape, type Model } from '../src/model'
import { layout, glyphReader, pairs } from '../src/layout'
import { encode, decimal } from '../src/export'

const baselines: Record<string, number[]> = JSON.parse(readFileSync('tests/golden.json', 'utf8'))
const lib = await Module()
lib.setup()
const faces = Object.fromEntries(
  (Object.keys(fonts) as (keyof typeof fonts)[]).map((name) => [name, testFont(name)]),
)
function testFace(font: Shape['font']) {
  if (typeof font !== 'string') throw Error('A fixture ID is required')
  return faces[font]
}
function make(p: Partial<Shape> = {}) {
  const options = { ...initial, ...p }
  return build(lib, testFace(options.font), options)
}
function closed(m: Model) {
  const { indices: f, positions: p } = m
  const n = p.length / 3,
    edges = new Set<number>()
  assert.ok(m.volume > 0 && m.size.every((x) => Number.isFinite(x) && x > 0))
  assert.ok(f.length > 0 && f.length % 3 === 0)
  assert.ok(p.every(Number.isFinite))
  // Absolute projected area remains stable when float32 rounding rotates
  // the normal of a near-zero-area sliver.
  const projected = [
    [0, 0],
    [0, 0],
  ]
  const coords = new Set<string>()
  for (let i = 0; i < p.length; i += 3) coords.add(p.slice(i, i + 3).join(','))
  assert.equal(coords.size, n, 'welding coincident STL vertices would change topology')
  for (let i = 0; i < f.length; i += 3) {
    const a = 3 * f[i],
      b = 3 * f[i + 1],
      c = 3 * f[i + 2]
    const x = p[b] - p[a],
      y = p[b + 1] - p[a + 1],
      z = p[b + 2] - p[a + 2]
    const u = p[c] - p[a],
      w = p[c + 1] - p[a + 1],
      q = p[c + 2] - p[a + 2]
    const nx = y * q - z * w,
      ny = z * u - x * q,
      nz = x * w - y * u
    const norm = Math.hypot(nx, ny, nz)
    assert.ok(norm > 0, 'nondegenerate triangle')
    const color = m.materials[i / 3]
    assert.ok(color === 0 || color === 1 || color === 2)
    if (color < 2) {
      projected[color][0] += Math.abs(ny)
      projected[color][1] += Math.abs(nx)
    }
    for (let j = 0; j < 3; j++) {
      const v = f[i + j],
        u = f[i + ((j + 1) % 3)]
      assert.ok(v < n && u < n && v !== u)
      assert.ok(!edges.has(v * n + u), 'duplicate directed edge')
      edges.add(v * n + u)
    }
  }
  for (const i of [0, 1]) {
    assert.ok(projected[i][i] > 0)
    assert.ok(
      projected[i][1 - i] < projected[i][i] * 0.00001,
      'less than 0.001% projected area in the other color',
    )
  }
  for (const key of edges) assert.ok(edges.has((key % n) * n + Math.floor(key / n)), 'open boundary')
}

test('input limits and empty words', () => {
  assert.equal(clean('ex!ample 1234567'), 'EXAMPLE 1234')
  assert.throws(() => make({ front: '   ' }), /both words/)
})

test('all length ratios preserve order and include every glyph', () => {
  const read = glyphReader(faces.montserrat, 30)
  for (let a = 1; a <= 12; a++)
    for (let b = 1; b <= 12; b++) {
      const words = [a, b].map((n) => layout('IW'.repeat(6).slice(0, n), read, 3, 30))
      const result = pairs(words[0], words[1])
      assert.equal(result.length, Math.max(a, b))
      for (const i of [0, 1]) assert.deepEqual([...new Set(result.map((pair) => pair[i]))], words[i])
    }
})

test('spacing measures visible edges and adds width for each literal space', () => {
  const letters = layout('  WIIM  W ', glyphReader(faces['archivo-black'], 20), 3, 20)
  const gaps = letters
    .slice(1)
    .map((b, i) => b.center - letters[i].center - (b.width + letters[i].width) / 2)
  assert.deepEqual(
    gaps.map((v) => +v.toFixed(5)),
    [3, 3, 3, 25],
  )
})

// Compare the projected boundary of the actual Boolean result with the
// independently positioned font outlines. Area difference detects lost counters,
// missing letters, reversed views and extra strokes, regardless of triangulation.
function checkViews(m: Model, p: Shape) {
  const read = glyphReader(testFace(p.font), p.height)
  for (const [i, s] of [p.front, p.side].entries()) {
    const contours = layout(s, read, p.spacing, p.height).flatMap((g) =>
      g.contours.map((ring) => ring.map(([x, z]): Vec2 => [x + g.center, z])),
    )
    const wanted = lib.CrossSection.evenOdd(contours)
    const actual = lib.CrossSection.evenOdd(
      m.views[i]
        .split('Z')
        .filter(Boolean)
        .map((r) =>
          r
            .slice(1)
            .split('L')
            .map((v) => {
              const [x, y] = v.split(' ').map(Number)
              return [x, -y] as Vec2
            }),
        ),
    )
    const extra = actual.subtract(wanted),
      missing = wanted.subtract(actual)
    const ratio = (extra.area() + missing.area()) / wanted.area()
    for (const obj of [extra, missing, actual, wanted]) obj.delete()
    assert.ok(ratio < 0.001, 'projection error for ' + s + ': ' + ratio)
  }
}
for (const font of Object.keys(fonts) as (keyof typeof fonts)[]) {
  test('HOLA / MEXICO in ' + font, () => {
    const p = { ...initial, font, front: 'HOLA', side: 'MEXICO' }
    const model = make(p)
    closed(model)
    assert.equal(model.parts, 1)
    const letters = make({ ...p, base: 'none' })
    closed(letters)
    checkViews(letters, p)
  })
}
for (const { reason, ...spec } of corpus) {
  test(reason + ' · ' + spec.front + ' / ' + spec.side, () => {
    const p = {
      ...initial,
      distribution: 'balanced' as const,
      supportType: 'pad' as const,
      lift: 1.76,
      ...spec,
    }
    const m = make(p)
    const observed = [...m.size, m.volume]
    observed.forEach((v, i) => {
      const target = baselines[reason][i]
      assert.ok(Math.abs(v - target) < (i === 3 ? 0.001 * target : 0.02), 'dimensions or volume changed')
    })
    closed(m)
    assert.equal(m.floating, 0)
    assert.equal(m.parts, 1)
    assert.deepEqual([...new Set(m.materials)].sort(), [0, 1, 2])
    const plain = { ...p, base: 'none' as const, supports: false }
    const letters = make(plain)
    closed(letters)
    assert.equal(letters.parts, Math.max(...[p.front, p.side].map((s) => s.replaceAll(' ', '').length)))
    assert.equal(letters.size[2].toFixed(4), p.height.toFixed(4))
    checkViews(letters, plain)
  })
}
for (const font of Object.keys(islands) as (keyof typeof islands)[])
  for (const [front, side] of islands[font]) {
    test('permanent post anchors ' + front + ' / ' + side + ' in ' + font, () => {
      const p = { font, front, side }
      const twoIslands = (font === 'oswald' || font === 'space-grotesk') && front + side === 'G5'
      assert.equal(make(p).floating, twoIslands ? 2 : 1)
      const m = make({ ...p, supports: true })
      closed(m)
      assert.equal(m.floating, 0)
      assert.equal(m.parts, 1)
    })
  }

test('eight-letter words in IBM Plex Sans Bold', () => {
  const p = {
    ...initial,
    font: 'ibm-plex-sans' as const,
    front: 'AMBIGRAM',
    side: 'SCULPTOR',
    height: 16,
    spacing: 1,
    thickness: 2,
    supports: true,
  }
  const model = make(p)
  assert.equal(model.parts, 1)
  closed(model)
  const plain = { ...p, base: 'none' as const, supports: false }
  checkViews(make(plain), plain)
})
test('STL triangle coordinates and normals match the preview', () => {
  const m = make(),
    bytes = encode('stl', m, initial)
  const v = new DataView(bytes.buffer)
  const num = v.getUint32(80, true)
  assert.equal(num, m.indices.length / 3)
  assert.equal(bytes.length, 84 + num * 50)
  for (let i = 0; i < num; i++) {
    const get = (k: number) => v.getFloat32(84 + 50 * i + 4 * k, true)
    assert.ok(Math.abs(Math.hypot(get(0), get(1), get(2)) - 1) < 1e-6)
    for (let j = 0; j < 9; j++)
      assert.equal(get(j + 3), m.positions[3 * m.indices[3 * i + Math.floor(j / 3)] + (j % 3)])
  }
})
test('exported decimals are short and read back as the same 32-bit value', () => {
  for (const [value, text] of [
    [12.3, '12.3'],
    [-0.1, '-0.1'],
    [0, '0'],
    [60, '60'],
  ] as const)
    assert.equal(decimal(Math.fround(value)), text)
  for (const value of [1 / 3, -123.456789, 1e-7, 3.4e-12, 99999.99, 8388607.5])
    assert.equal(Math.fround(+decimal(Math.fround(value))), Math.fround(value))
})
test('3MF millimetres, topology and material indices survive packaging', () => {
  const m = make()
  const files = unzipSync(encode('3mf', m, initial))
  assert.ok(files['[Content_Types].xml'])
  assert.match(strFromU8(files['_rels/.rels']), /3D\/3dmodel.model/)
  const xml = strFromU8(files['3D/3dmodel.model'])
  assert.match(xml, /unit="millimeter"/)
  for (const color of initial.colors) assert.ok(xml.includes(color.toUpperCase()))
  const vertices = Array.from(xml.matchAll(/<vertex x="(\S+)" y="(\S+)" z="(\S+)"/g))
  assert.deepEqual(
    Float32Array.from(vertices.flatMap((v) => v.slice(1).map(Number))),
    Float32Array.from(m.positions),
  )
  const triangles = Array.from(
    xml.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)" pid="1" p1="(\d+)"/g),
  )
  assert.deepEqual(
    triangles.flatMap((t) => t.slice(1, 4).map(Number)),
    Array.from(m.indices),
  )
  assert.deepEqual(
    triangles.map((t) => +t[4]),
    Array.from(m.materials),
  )
})
test('OBJ links three materials and SVG contains both scaled silhouettes', () => {
  const m = make()
  const obj = unzipSync(encode('obj', m, initial)),
    svg = unzipSync(encode('svg', m, initial))
  const text = strFromU8(obj['ambigram.obj'])
  assert.ok(text.includes('mtllib colors.mtl'))
  assert.equal(text.match(/^f /gm)?.length, m.indices.length / 3)
  const vertices = Array.from(text.matchAll(/^v (\S+) (\S+) (\S+)$/gm))
  assert.deepEqual(
    Float32Array.from(vertices.flatMap((v) => v.slice(1).map(Number))),
    Float32Array.from(m.positions),
  )
  for (const [i, name] of ['Front', 'Side', 'Base'].entries()) {
    assert.ok(text.includes('usemtl ' + name))
    assert.ok(strFromU8(obj['colors.mtl']).includes('newmtl ' + name))
    if (i < 2) {
      const path = strFromU8(svg[name.toLowerCase() + '.svg'])
      assert.ok(path.includes(m.views[i]))
      assert.ok(path.includes(m.size[i] + 'mm'))
    }
  }
})

for (const { reason, ...spec } of corpus) {
  test('Auto closed geometry and projected spacing · ' + reason, () => {
    const p = { ...initial, ...spec }
    const model = make(p)
    closed(model)
    assert.equal(model.floating, 0)
    assert.equal(model.parts, 1)
    const plain = { ...p, base: 'none' as const, supports: false }
    checkViews(make(plain), plain)
  })
}
for (const supportType of ['auto', 'pad', 'left', 'right', 'center'] as const) {
  test('mixed joins remain watertight with ' + supportType, () => {
    const model = make({ front: 'ACW', side: 'B6I', supports: true, supportType })
    closed(model)
    assert.equal(model.parts, 1)
  })
}

test('reused letter intersections build the same solid as a fresh one after every edit', () => {
  // Repeated pairs share characters, so their faces must still belong to separate letters.
  const p: Shape = { ...initial, front: 'AMA', side: 'ANA', supports: true, lift: 2 }
  const edits: Partial<Shape>[] = [
    {},
    { letters: { '1-1': { scale: 100, x: 3, y: -2 } } },
    { letters: { '0-0': { scale: 140, x: 0, y: 0 } } },
    { thickness: 8, engraving: { ...initial.engraving, text: 'HOLA' } },
    { letterTexture: 'pleats', letters: { '2-2': { scale: 80, x: 1, y: 1 } } },
    { letterTexture: 'pleats', spacing: 5 },
    { height: 24 },
    { side: 'OSO' },
  ]
  // Order varies with the IDs of the source solids. Compare each face with its owners.
  const surface = ({ positions: v, indices: f, ...m }: Model) =>
    Array.from(m.materials, (material, i) => {
      const corners = [0, 1, 2].map((k) => v.slice(3 * f[3 * i + k], 3 * f[3 * i + k] + 3).join())
      const first = corners.indexOf([...corners].sort()[0])
      return [
        ...corners.slice(first),
        ...corners.slice(0, first),
        material,
        m.facePairs[i],
        m.facePosts[i],
      ].join(' ')
    }).sort()
  const saved: Joints = new Map()
  try {
    for (const edit of edits) {
      const shape = { ...p, ...edit }
      const fresh = build(lib, testFace(shape.font), shape)
      const reused = build(lib, testFace(shape.font), shape, undefined, undefined, saved)
      assert.deepEqual(surface(reused), surface(fresh))
      assert.deepEqual(reused.anchors, fresh.anchors)
    }
    // Only the letters of the last build stay in memory.
    assert.ok(saved.size > 0 && [...saved.keys()].every((key) => /"[OSAM]","[OSAM]"/.test(key)))
  } finally {
    for (const { joint, pieces } of saved.values()) for (const obj of [joint, ...pieces]) obj.delete()
  }
})
