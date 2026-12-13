import * as T from 'three'
import type { Model } from './model'
import type { Slice } from './sections'

export const sliceColors = ['#c2c7d3', '#4866da', '#00a18a', '#ff7226']
export type Cut = { slice: Slice; ghost: boolean; detail: boolean; base?: Float32Array }

// Keep the full mesh intact. The section view has its own materials and can
// discard the upper half on the GPU while the worker supplies the exact cut faces.
export function cutaway(
  scene: T.Scene,
  m: Model,
  geometry: T.BufferGeometry,
  { slice: first, base }: Cut,
) {
  const pair = first.pair,
    index = first.index
  const group = new T.Group()
  const positions = geometry.getAttribute('position'),
    normals = geometry.getAttribute('normal')
  const xyz: number[] = [],
    ns: number[] = [],
    rgb: number[] = []
  const colors = sliceColors.map((c) => new T.Color(c)),
    other = new T.Color('#80b9b8')
  if (pair >= 0 && base) {
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3(),
      normal = new T.Vector3()
    const color = colors[0]
    for (let i = 0; i < base.length; i += 9) {
      T.Triangle.getNormal(
        a.fromArray(base, i),
        b.fromArray(base, i + 3),
        c.fromArray(base, i + 6),
        normal,
      )
      for (let j = i; j < i + 9; j += 3) {
        xyz.push(base[j], base[j + 1], base[j + 2])
        ns.push(normal.x, normal.y, normal.z)
        rgb.push(color.r, color.g, color.b)
      }
    }
  }
  for (let f = 0; f < m.facePairs.length; f++) {
    if (pair >= 0 && m.facePairs[f] !== pair + 1) continue
    const post = m.facePosts[f] - 1
    const color =
      post >= 0 ? (index < 0 || post === index ? colors[2] : other) : colors[m.facePairs[f] ? 1 : 0]
    for (let i = f * 3; i < f * 3 + 3; i++) {
      xyz.push(positions.getX(i), positions.getY(i), positions.getZ(i))
      ns.push(normals.getX(i), normals.getY(i), normals.getZ(i))
      rgb.push(color.r, color.g, color.b)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(ns, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.computeBoundingBox()
  const bounds = geo.boundingBox!,
    center = bounds.getCenter(new T.Vector3()),
    size = bounds.getSize(new T.Vector3())
  const lower = new T.Plane(new T.Vector3(0, 0, -1)),
    upper = new T.Plane(new T.Vector3(0, 0, 1))
  const solid = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, clippingPlanes: [lower] }),
  )
  const ghost = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.115,
      depthWrite: false,
      clippingPlanes: [upper],
    }),
  )
  const plate = new T.PlaneGeometry(size.x + 4, size.y + 4)
  const guide = new T.Mesh(
    plate,
    new T.MeshBasicMaterial({
      color: '#4985e7',
      opacity: 0.065,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  const outline = new T.LineSegments(
    new T.EdgesGeometry(plate),
    new T.LineBasicMaterial({ color: '#7092ce', transparent: true, opacity: 0.68 }),
  )
  group.add(solid, ghost, guide, outline)
  const faces = sliceColors.map((color, i) => {
    const face = new T.Mesh(
      new T.BufferGeometry(),
      new T.MeshBasicMaterial({
        color,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetUnits: -2 - i * 2,
        polygonOffsetFactor: -1,
      }),
    )
    face.renderOrder = i + 1
    group.add(face)
    return face
  })
  scene.add(group)
  return {
    pair,
    index,
    positions: geo.getAttribute('position').array,
    update({ slice, ghost: show }: Cut) {
      lower.constant = slice.z
      upper.constant = -slice.z
      ghost.visible = show
      guide.position.set(center.x, center.y, slice.z)
      outline.position.copy(guide.position)
      faces.forEach((face, i) => {
        face.geometry.dispose()
        face.geometry = new T.BufferGeometry()
        face.geometry.setAttribute('position', new T.BufferAttribute(slice.caps[i], 3))
        face.visible = slice.caps[i].length > 0
      })
    },
    dispose() {
      group.removeFromParent()
      geo.dispose()
      solid.material.dispose()
      ghost.material.dispose()
      for (const obj of [outline, guide, ...faces]) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    },
  }
}
