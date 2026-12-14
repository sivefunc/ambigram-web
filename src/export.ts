import { paint } from './paint'
import { zipSync, strToU8 } from 'fflate'
import type { Design, Model } from './model'

export const formats = {
  '3mf': ['3MF', 'Color surfaces · millimeters'],
  stl: ['Binary STL', 'Single material · millimeters'],
  obj: ['OBJ + MTL', 'Mesh and color files · ZIP'],
  svg: ['SVG views', 'Two flat silhouettes · ZIP'],
} as const
export type Format = keyof typeof formats
// Meshes hold 32-bit floats. Write the fewest decimals that read back as the same value.
export function decimal(v: number) {
  for (let scale = 1e3; scale <= 1e8; scale *= 10) {
    const short = Math.round(v * scale) / scale
    if (Math.fround(short) === v) return String(short)
  }
  return String(v)
}
// The default level takes up to twice as long to save another 3%.
const compression = { level: 4 } as const
function stl({ positions: v, indices: f }: Model) {
  const bytes = new Uint8Array(84 + (50 * f.length) / 3)
  const data = new DataView(bytes.buffer)
  bytes.set(strToU8('Ambigram, millimeters, Z up'))
  data.setUint32(80, f.length / 3, true)
  let n = 84
  const write = (a: number) => {
    data.setFloat32(n, a, true)
    n += 4
  }
  for (let i = 0; i < f.length; i += 3) {
    const a = 3 * f[i],
      b = 3 * f[i + 1],
      c = 3 * f[i + 2]
    const x = v[b] - v[a],
      y = v[b + 1] - v[a + 1],
      z = v[b + 2] - v[a + 2]
    const u = v[c] - v[a],
      w = v[c + 1] - v[a + 1],
      q = v[c + 2] - v[a + 2]
    const nx = y * q - z * w,
      ny = z * u - x * q,
      nz = x * w - y * u
    const l = Math.hypot(nx, ny, nz) || 1
    write(nx / l)
    write(ny / l)
    write(nz / l)
    for (const k of [a, b, c]) {
      write(v[k])
      write(v[k + 1])
      write(v[k + 2])
    }
    n += 2
  }
  return bytes
}
function threeMF(mesh: Model, d: Design) {
  const { positions: v, indices: f } = mesh
  const { materials: m, colors, names } = paint(mesh, d)
  const xml = '<?xml version="1.0" encoding="UTF-8"?>'
  let model =
    xml +
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><basematerials id="1">'
  colors.forEach((c, i) => {
    model += '<base name="' + names[i] + '" displaycolor="' + c.toUpperCase() + '"/>'
  })
  model += '</basematerials><object id="2" type="model" pid="1" pindex="0"><mesh><vertices>'
  for (let i = 0; i < v.length; i += 3)
    model +=
      '<vertex x="' + decimal(v[i]) + '" y="' + decimal(v[i + 1]) + '" z="' + decimal(v[i + 2]) + '"/>'
  model += '</vertices><triangles>'
  for (let i = 0; i < f.length; i += 3)
    model +=
      '<triangle v1="' +
      f[i] +
      '" v2="' +
      f[i + 1] +
      '" v3="' +
      f[i + 2] +
      '" pid="1" p1="' +
      m[i / 3] +
      '"/>'
  model += '</triangles></mesh></object></resources><build><item objectid="2"/></build></model>'
  const files = {
    '[Content_Types].xml': strToU8(
      xml +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      xml +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    ),
    '3D/3dmodel.model': strToU8(model),
  }
  return zipSync(files, compression)
}
function obj(mesh: Model, d: Design) {
  const { positions: v, indices: f } = mesh
  const { materials: m, colors, names } = paint(mesh, d)
  let s = '# Ambigram, millimeters, Z up\nmtllib colors.mtl\n'
  for (let i = 0; i < v.length; i += 3)
    s += 'v ' + decimal(v[i]) + ' ' + decimal(v[i + 1]) + ' ' + decimal(v[i + 2]) + '\n'
  for (let i = 0; i < f.length; i += 3) {
    if (m[i / 3] !== m[i / 3 - 1]) s += 'usemtl ' + names[m[i / 3]] + '\n'
    s += 'f ' + (f[i] + 1) + ' ' + (f[i + 1] + 1) + ' ' + (f[i + 2] + 1) + '\n'
  }
  const mtl = colors
    .map(
      (c, i) =>
        'newmtl ' +
        names[i] +
        '\nKd ' +
        c
          .slice(1)
          .match(/../g)!
          .map((x) => parseInt(x, 16) / 255)
          .join(' ') +
        '\n',
    )
    .join('\n')
  return zipSync({ 'ambigram.obj': strToU8(s), 'colors.mtl': strToU8(mtl) }, compression)
}
export function svg(m: Model, d: Design, i: number) {
  const w = m.size[i],
    h = m.size[2]
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    'mm" height="' +
    h +
    'mm" viewBox="' +
    [-w / 2, -h, w, h].join(' ') +
    '"><path fill-rule="evenodd" fill="' +
    d.colors[i] +
    '" d="' +
    m.views[i] +
    '"/></svg>'
  )
}
export function encode(format: Format, m: Model, d: Design) {
  switch (format) {
    case 'stl':
      return stl(m)
    case '3mf':
      return threeMF(m, d)
    case 'obj':
      return obj(m, d)
    case 'svg':
      return zipSync({ 'front.svg': strToU8(svg(m, d, 0)), 'side.svg': strToU8(svg(m, d, 1)) })
  }
}
export function download(format: Format, m: Model, d: Design, name: string) {
  const data = encode(format, m, d)
  const link = document.createElement('a')
  link.download =
    (name === 'Untitled design' ? d.front.trim() + '-' + d.side.trim() : name).replaceAll(' ', '_') +
    (format === 'svg' || format === 'obj' ? '-' + format + '.zip' : '.' + format)
  link.href = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/octet-stream' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
