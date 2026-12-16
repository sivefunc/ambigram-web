import { test } from 'node:test'
import { buildCollection } from '../scripts/collection'
import assert from 'node:assert/strict'
import { strFromU8, unzipSync } from 'fflate'
import Module from 'manifold-3d'
import { build } from '../src/geometry'
import { scanLayers } from '../src/print'
import { testFont } from './testFont'
import { islandAnchor } from '../src/supports'
import { postRadius, postReach } from '../src/texture'
import { autoDiameter, blankMark, clean, geometry, plainLetter, type Design } from '../src/model'
import { readProject, projectJSON, defaults } from '../src/project'
import { paint } from '../src/paint'
import { downloads, examples } from '../src/samples'
import { encode } from '../src/export'
import { clampLabel } from '../src/placement'
import { cleanLabel, symbols } from '../src/symbols'
const lib = await Module()
lib.setup()
const base = defaults.design
const font = testFont(base.font)
test('downloaded projects reopen the studio designs with their 3MF colors', async () => {
  const files = unzipSync(await buildCollection())
  for (const design of downloads) {
    const name = design.front.replace('♥', 'O') + '-' + design.side
    assert.deepEqual(readProject(strFromU8(files[name + '.ambigram.json'])).design, design)
    const model = strFromU8(unzipSync(files[name + '.3mf'])['3D/3dmodel.model'])
    assert.ok(model.includes('<mesh>'))
    for (const color of [...design.colors, design.accentColor, design.supportColor]) {
      if (color) assert.ok(model.includes(color.toUpperCase()), name + ' missing ' + color)
    }
  }
})
test('printable emoji occupy one position with any font and stay in the shared file', () => {
  assert.equal(clean('i❤️u ⭐🌙'), 'I♥U ★☾')
  assert.equal(cleanLabel('Hello 💜🌸🔶'), 'Hello ♥✿◆')
  for (const char of Object.keys(symbols)) {
    const design = { ...base, front: char, side: 'B', engraving: { ...blankMark, text: 'Hi ' + char } }
    const m = build(lib, font, design)
    assert.equal(m.floating, 0)
    assert.equal(m.parts, 1)
    assert.ok(m.mark?.ink.length)
    assert.deepEqual(readProject(projectJSON({ ...defaults, design })).design, design)
  }
})
for (const [i, d] of examples.entries()) {
  test(
    'Gallery ' + i + ' ' + d.front + ' has no unsupported starts or thin regions at the default profile',
    () => {
      const m = build(lib, testFont(d.font), d, (solid) => {
        try {
          const r = scanLayers(solid, 0.2, 0.4)
          assert.equal(r.unsupported, 0)
          assert.equal(r.thin, 0)
        } finally {
          solid.delete()
        }
      })
      assert.equal(m.parts, 1)
      assert.equal(m.floating, 0)
    },
  )
}
test('zero lift seats the S with one internal post and no pedestal, removing an unsupported start', () => {
  const d: Design = {
    ...base,
    front: 'S',
    side: 'E',
    height: 59,
    supportColor: '#aa8800',
    font: { id: 'advent-pro', family: 'Advent Pro', weight: 900 },
  }
  const advent = testFont('advent-pro')
  for (const supports of [true, false]) {
    const m = build(lib, advent, { ...d, supports }, (solid) => {
      try {
        const scan = scanLayers(solid, 0.2, 0.4)
        assert.equal(scan.unsupported, supports ? 0 : 1)
      } finally {
        solid.delete()
      }
    })
    assert.equal(m.anchors[0].posts, supports ? 1 : 0)
    assert.equal(m.anchors[0].branches, m.anchors[0].posts)
    if (supports) {
      const painted = paint(m, d)
      for (const [i, v] of painted.materials.entries()) assert.equal(v === 3, !!m.facePosts[i])
      assert.match(
        strFromU8(unzipSync(encode('3mf', m, d))['3D/3dmodel.model']),
        /Supports" displaycolor="#AA8800"/,
      )
      assert.match(strFromU8(unzipSync(encode('obj', m, d))['ambigram.obj']), /usemtl Supports/)
      assert.deepEqual(geometry(d), geometry({ ...d, supportColor: '#113377' }))
      assert.deepEqual(readProject(projectJSON({ ...defaults, design: d })).design, d)
    }
  }
})
test('adaptive diameter follows scaled pair height and retains manual sizes', () => {
  assert.equal(autoDiameter(12), 1.2)
  assert.equal(autoDiameter(108), 5)
  const d = {
    ...base,
    height: 32,
    front: 'AA',
    side: 'BB',
    lift: 3,
    letters: { '1-1': { ...plainLetter, scale: 150 } },
  }
  const sizes = (d: Design) => build(lib, font, d).anchors.map((a) => a.diameter)
  assert.deepEqual(sizes(d), [2.4, 3.6])
  assert.deepEqual(sizes({ ...d, diameter: 2, autoDiameter: false }), [2, 2])
})
test('an elevated island finds the nearest lower stroke and falls back to the plate over a gap', () => {
  const lower = lib.Manifold.cube([10, 10, 5])
  try {
    assert.equal(islandAnchor(lower, [5, 6, 9], 9).from, 5)
    assert.equal(islandAnchor(lower, [15, 6, 9], 9).from, undefined)
  } finally {
    lower.delete()
  }
})
test('three independent inscriptions hug the real edge, include a rim and round-trip with the project', () => {
  for (const shape of ['ellipse', 'rectangle', 'circle', 'capsule', 'octagon'] as const) {
    const design: Design = {
      ...base,
      base: shape,
      engraving: { ...blankMark, free: true, text: 'Hello', surface: 'top', rotation: 20, x: 99, y: 0 },
      labels: [
        { ...blankMark, free: true, text: '♥', surface: 'bottom', x: -100, y: 80 },
        { ...blankMark, text: 'Made by J', x: 30 },
      ],
    }
    const m = build(lib, font, design)
    assert.deepEqual(new Set(m.recesses.map((r) => r[2])), new Set([0, 1, 2]))
    assert.equal(m.marks.length, 3)
    for (const mark of m.marks.slice(0, 2)) {
      const [x, y] = mark.offset
      assert.ok(mark.limits.every(([a, b, d]) => a * x + b * y <= d + 1e-5))
      assert.deepEqual(clampLabel(x, y, mark.limits), [x, y])
    }
    const first = m.marks[0]
    assert.ok(first.offset[0] / first.travel[0] > 0.8, shape)
    assert.deepEqual(readProject(projectJSON({ ...defaults, design })).design, design)
    assert.throws(() =>
      readProject(
        projectJSON({ ...defaults, design: { ...design, labels: [{ ...blankMark, x: 999 }] } }),
      ),
    )
  }
})
test('rim textures remove real volume while preserving bed contact and wrapped inscriptions', () => {
  for (const shape of ['ellipse', 'rectangle', 'circle', 'capsule', 'octagon'] as const) {
    for (const thickness of [2, 8]) {
      const d: Design = {
        ...base,
        front: 'A',
        side: 'B',
        thickness,
        base: shape,
        engraving: { ...blankMark, text: 'Love', x: 99 },
        labels: [{ ...blankMark, text: '♥', x: 0 }],
      }
      function measure(design: Design) {
        let volume = 0,
          bed = 0
        const m = build(lib, font, design, (solid) => {
          const slice = solid.slice(0.01)
          try {
            volume = solid.volume()
            bed = slice.area()
          } finally {
            slice.delete()
            solid.delete()
          }
        })
        assert.equal(m.parts, 1)
        assert.equal(m.floating, 0)
        assert.deepEqual(new Set(m.recesses.map((r) => r[2])), new Set([0, 1]))
        assert.deepEqual(readProject(projectJSON({ ...defaults, design })).design, design)
        return { volume, bed }
      }
      const smooth = measure(d)
      for (const texture of ['dots', 'diamonds', 'fluted'] as const) {
        const cut = measure({ ...d, texture })
        assert.ok(cut.volume < smooth.volume - 0.1, shape + texture)
        assert.ok(Math.abs(cut.bed - smooth.bed) < 0.001, shape + texture + ' bed')
      }
    }
  }
  assert.throws(() =>
    readProject(
      projectJSON({ ...defaults, design: { ...base, texture: 'invalid' as Design['texture'] } }),
    ),
  )
})

test('textured post ridges stay inside the stroke they support', () => {
  for (const postTexture of ['reeds', 'pleats'] as const) {
    const d: Design = {
      ...base,
      front: 'O',
      side: 'C',
      lift: 0,
      supports: true,
      supportType: 'auto',
      autoDiameter: false,
      diameter: 2,
      postTexture,
    }
    build(lib, font, d, undefined, ({ base: plate, letters, posts }) => {
      try {
        const branches = posts.filter((post) => post.kind === 'Branch')
        assert.ok(branches.length)
        for (const { solid, pair } of branches) {
          const { min, max } = solid.boundingBox()
          for (const z of [min[2] + 0.02, max[2] - 0.02]) {
            const cap = solid.slice(z),
              stroke = letters[pair].slice(z),
              exposed = cap.subtract(stroke)
            try {
              assert.ok(exposed.area() < 0.001, `${postTexture} exposes ${exposed.area()} mm² at ${z}`)
            } finally {
              for (const section of [cap, stroke, exposed]) section.delete()
            }
          }
        }
      } finally {
        plate?.delete()
        for (const letter of letters) letter.delete()
        for (const post of posts) post.solid.delete()
      }
    })
  }
})

test('posts on thin strokes narrow or land lower instead of poking out', () => {
  // Before: C × Y and E × C hung the foot of a 2.4 mm post over a narrow
  // stroke by up to 2.1 mm². C × F capped a 0.3 mm ledge from above, and
  // G × M capped the knife-edge underside of a detached island.
  const cases = [
    ['barlow-condensed', 'C', 'Y'],
    ['poppins', 'E', 'C'],
    ['inter', 'M', 'Z'],
    ['archivo-black', 'C', 'F'],
    ['barlow-condensed', 'G', 'M'],
  ] as const
  let narrowed = 0
  for (const [face, front, side] of cases) {
    const d: Design = {
      ...base,
      font: face,
      front,
      side,
      height: 32,
      base: 'none',
      lift: 0,
      supports: true,
      supportType: 'auto',
      autoDiameter: true,
    }
    const model = build(lib, testFont(face), d, undefined, ({ letters, posts }) => {
      try {
        assert.ok(posts.length, face + ' ' + front + side + ' has no posts')
        for (const { solid, pair } of posts) {
          const { min, max } = solid.boundingBox()
          // A post standing on the bed only has to hide its cap.
          const ends = min[2] < 0.01 ? [max[2] - 0.02] : [min[2] + 0.02, max[2] - 0.02]
          for (const z of ends) {
            const cap = solid.slice(z),
              stroke = letters[pair].slice(z),
              exposed = cap.subtract(stroke)
            try {
              assert.ok(exposed.area() < 0.01, `${face} ${front}${side} exposes ${exposed.area()} mm²`)
            } finally {
              for (const section of [cap, stroke, exposed]) section.delete()
            }
          }
        }
      } finally {
        for (const letter of letters) letter.delete()
        for (const post of posts) post.solid.delete()
      }
    })
    assert.equal(model.parts, 1)
    narrowed += model.anchors.filter((a) => a.narrowest && a.narrowest < a.diameter).length
  }
  assert.ok(narrowed > 0)
})

test('post radius inverts the reach of its ridges', () => {
  for (const relief of [0.15, 0.4, 0.65])
    for (const postTexture of ['reeds', 'pleats', 'smooth'] as const)
      for (const r of [0.6, 1.2, 2.5]) {
        const p = { ...base, postTexture, relief }
        assert.ok(Math.abs(postRadius(postReach(r, p), p) - r) < 1e-9)
      }
})

test('repeat and relief change real surfaces, while accent colors reuse the same mesh', () => {
  const d: Design = {
    ...base,
    front: 'A',
    side: 'B',
    lift: 3,
    postTexture: 'reeds',
    letterTexture: 'ripple',
    texture: 'fluted',
    topTexture: 'grid',
    pitch: 4,
    relief: 0.5,
    supportColor: '#22aacc',
    accentColor: '#334455',
    engraving: { ...blankMark, text: 'Hi', surface: 'top', rotation: 25, size: 2, x: 62, free: true },
  }
  const m = build(lib, font, d)
  const { materials, colors, names } = paint(m, d)
  const accent = names.indexOf('Inlay')
  assert.equal(m.parts, 1)
  assert.ok(m.accents.length > m.recesses.length)
  assert.equal(colors[accent], d.accentColor)
  for (const [a, b] of m.accents) {
    assert.ok(materials.slice(a, b).every((i) => i === accent))
    assert.ok(m.materials.slice(a, b).every((i) => i === 2))
  }
  assert.equal(m.marks.length, 1)
  assert.ok(m.facePosts.some(Boolean))
  assert.deepEqual(geometry(d), geometry({ ...d, accentColor: '#aaaaaa' }))
  assert.match(
    strFromU8(unzipSync(encode('3mf', m, d))['3D/3dmodel.model']),
    /Inlay" displaycolor="#334455"/,
  )
  assert.deepEqual(readProject(projectJSON({ ...defaults, design: d })).design, d)
  for (const change of [
    { pitch: 6 },
    { relief: 0.2 },
    { postTexture: 'smooth' },
    { topTexture: 'smooth' },
    { letterTexture: 'smooth' },
    { letterTexture: 'reeds', pitch: 3, relief: 0.65 },
  ] as const) {
    const altered = build(lib, font, { ...d, ...change })
    assert.equal(altered.parts, 1)
    assert.notEqual(altered.volume, m.volume)
  }
  for (const bad of [
    { pitch: 0 },
    { relief: 1 },
    { letterTexture: 'dots' },
    { accentColor: 'red' },
    { postTexture: 'x' },
    { topTexture: 'x' },
  ]) {
    assert.throws(() =>
      readProject(JSON.stringify({ ...JSON.parse(projectJSON(defaults)), design: { ...d, ...bad } })),
    )
  }
})
