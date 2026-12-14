import { inspectComponents } from './sections'
import { scanLayers } from './print'
import Module, { type Manifold } from 'manifold-3d'
import wasm from 'manifold-3d/manifold.wasm?url'
import { parse, type Font } from 'opentype.js'
import type { Shape, PairBounds } from './model'
import { faceKey } from './fontCatalog'
import { build, type Joints } from './geometry'

const kernel = Module(import.meta.env.MODE === 'offline' ? undefined : { locateFile: () => wasm }).then(
  (lib) => {
    lib.setup()
    return lib
  },
)
const cache = new Map<string, Font>()
const joints: Joints = new Map()
let latest = 0
let current: { key: string; solid: Manifold; inspect: ReturnType<typeof inspectComponents> } | undefined
self.onmessage = async ({
  data,
}: {
  data:
    | { key: string; shape: Shape; url: string }
    | { key: string; section: number; z?: number; index: number; pair: number }
    | { key: string; scan: number; step: number; width: number; pairs: PairBounds[] }
}) => {
  if ('section' in data) {
    const { section, key, z, index } = data
    try {
      if (current?.key !== key) throw Error('The model changed. Reopen Layers.')
      if (z === undefined) {
        const base = current.inspect.pairBase(data.pair)
        self.postMessage(
          { section, joints: current.inspect.joints(), base },
          { transfer: base ? [base.buffer] : [] },
        )
      } else {
        const slice = current.inspect.slice(z, index, data.pair)
        self.postMessage({ section, slice }, { transfer: slice.caps.map((c) => c.buffer) })
      }
    } catch (error) {
      self.postMessage({ section, error: String(error) })
    }
    return
  }
  if ('scan' in data) {
    const { key, scan, step, width } = data
    try {
      if (current?.key !== key) throw Error('Model changed. Run again.')
      self.postMessage({ key, scan, report: scanLayers(current.solid, step, width, data.pairs) })
    } catch (e) {
      self.postMessage({ key, scan, error: String(e) })
    }
    return
  }
  const { key, shape } = data
  const job = ++latest
  try {
    const id = faceKey(shape.font)
    let font = cache.get(id)
    if (!font) {
      const res = await fetch(data.url)
      if (!res.ok) throw Error('Unable to load the typeface.')
      font = parse(await res.arrayBuffer())
      if (cache.size >= 8) cache.delete(cache.keys().next().value!)
      cache.set(id, font)
    }
    const lib = await kernel
    if (job !== latest) return
    current?.inspect.dispose()
    current?.solid.delete()
    current = undefined
    let solid: Manifold
    const model = build(
      lib,
      font,
      shape,
      (s) => {
        solid = s
      },
      (pieces) => {
        current = { key, solid, inspect: inspectComponents(lib, pieces) }
      },
      joints,
    )
    self.postMessage(
      { key, model },
      {
        transfer: [
          model.indices.buffer,
          model.positions.buffer,
          model.materials.buffer,
          model.facePairs.buffer,
          model.facePosts.buffer,
          ...(model.mark
            ? [
                ...model.marks.map((m) => m.ink.buffer),
                model.mark.blank.vertices.buffer,
                model.mark.blank.indices.buffer,
              ]
            : []),
        ],
      },
    )
  } catch (e) {
    if (job === latest) self.postMessage({ key, error: String(e) })
  }
}
