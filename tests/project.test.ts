import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'opentype.js'
import Module, { type Manifold } from 'manifold-3d'
import { defaults, projectJSON, readProject, type Project } from '../src/project'
import { build } from '../src/geometry'
import { scanLayers } from '../src/print'
import { branchSupports } from '../src/supports'
import { glyphReader } from '../src/layout'

test('project preserves all settings, precise camera and position-specific overrides', () => {
  const p: Project = {
    name: 'Viaje 1',
    design: {
      ...defaults.design,
      front: 'AAA',
      side: 'HI  SKY',
      overrides: { '1-2': 'right', '2-4': 'none' },
      distribution: 'classic',
      base: 'ellipse',
      supports: true,
      lift: 1.76,
      font: { id: 'advent-pro', family: 'Advent Pro', weight: 900 },
    },
    print: { layerHeight: 0.15, lineWidth: 0.45 },
    view: { mode: '2D', azimuth: -0.5, elevation: 1, zoom: 1.67, grid: false },
  }
  const text = projectJSON(p)
  assert.deepEqual(readProject(text), p)
  assert.ok(text.length < 1500)
  assert.deepEqual(readProject(projectJSON(defaults)), defaults)
})
test('invalid project files fail before state is applied', () => {
  const p = JSON.parse(projectJSON(defaults))
  for (const invalid of ['[', 'null', '{}', ' '.repeat(140000)])
    assert.throws(() => readProject(invalid))
  for (const field of [
    { version: 2 },
    { format: 'x' },
    { view: { ...p.view, zoom: 12 } },
    { print: { layerHeight: 0, lineWidth: 0.4 } },
  ])
    assert.throws(() => readProject(JSON.stringify({ ...p, ...field })))
  for (const bad of [
    { side: 'too long and lower case' },
    { font: { id: '//fake.com', family: 'x', weight: 400 } },
    { height: -1 },
    { diameter: 30 },
    { overrides: { '0-9': 'auto' } },
    { overrides: { '0-1': 'bad' } },
    { colors: [] },
    { distribution: 'constructor' },
    { supports: 1 },
  ]) {
    assert.throws(() => readProject(JSON.stringify({ ...p, design: { ...p.design, ...bad } })))
  }
})

const lib = await Module()
lib.setup()
const advent = parse(Uint8Array.from(readFileSync('tests/fixtures/fonts/advent-pro.woff')).buffer)
const example = readProject(readFileSync('tests/fixtures/projects/ESIS-ELEC.ambiform.json', 'utf8'))
test('ESIS / ELEC matches the screenshot, identifies the thin pairs and keeps all layer starts supported', () => {
  let solid: Manifold | undefined
  const m = build(lib, advent, example.design, (s) => (solid = s))
  assert.ok(solid)
  try {
    assert.deepEqual(
      m.size.map((x) => +x.toFixed(1)),
      [105.3, 101.4, 47.4],
    )
    assert.equal(m.parts, 1)
    assert.equal(m.floating, 0)
    assert.deepEqual(
      m.anchors.map((a) => a.branches),
      [0, 1, 0, 3],
    )
    const scan = scanLayers(solid, 0.2, 0.4, m.pairBounds)
    assert.equal(scan.unsupported, 0)
    assert.equal(scan.layers, 238)
    assert.equal(scan.firstThin, 23.5)
    assert.equal(scan.thin, 4)
    assert.deepEqual(scan.thinPairs.sort(), [1, 3])
    assert.ok(scan.thinMap?.problem)
  } finally {
    solid.delete()
  }
})
test('both caps of all four internal Advent Pro posts are inside the letter', () => {
  const read = glyphReader(advent, 32)
  const radius = example.design.diameter / 2
  function prism(char: string, angle: number) {
    const outline = lib.CrossSection.evenOdd(read(char).contours)
    const extruded = outline.extrude(80, 0, 0, [1, 1], true)
    try {
      return extruded.rotate(90, 0, angle)
    } finally {
      outline.delete()
      extruded.delete()
    }
  }
  for (const side of ['L', 'C']) {
    const a = prism('S', 0),
      b = prism(side, 90),
      piece = a.intersect(b)
    try {
      const posts = branchSupports(piece, radius)
      assert.equal(posts.length, side === 'L' ? 1 : 3)
      for (const {
        point: [x, y],
        top,
        bottom,
      } of posts) {
        for (const z of [top, bottom]) {
          assert.ok(z !== undefined)
          const cap = lib.CrossSection.circle(radius, 24)
          const at = cap.translate(x, y)
          const surface = piece.slice(z)
          const exposed = at.subtract(surface)
          try {
            assert.ok(exposed.area() < 0.00001)
          } finally {
            for (const r of [cap, at, surface, exposed]) r.delete()
          }
        }
      }
    } finally {
      a.delete()
      b.delete()
      piece.delete()
    }
  }
})
test('Barlow project resolves the four thin regions with the same print profile', async () => {
  const { testFont } = await import('./testFont')
  const p = readProject(readFileSync('tests/fixtures/projects/ESIS-ELEC-Barlow.ambiform.json', 'utf8'))
  assert.deepEqual(p.print, example.print)
  const m = build(lib, testFont(p.design.font), p.design, (s) => {
    try {
      const r = scanLayers(s, p.print.layerHeight, p.print.lineWidth)
      assert.equal(r.thin, 0)
      assert.equal(r.unsupported, 0)
    } finally {
      s.delete()
    }
  })
  assert.equal(m.parts, 1)
  assert.ok(m.print.overhang > 1)
})
