import { cleanLabel } from './symbols'
import {
  textures,
  grooves,
  ridges,
  baseTypes,
  maxLabels,
  type LetterEdit,
  type Engraving,
  clean,
  distributions,
  fonts,
  initial,
  supportTypes,
  type Design,
  type Typeface,
} from './model'
import { weights } from './fontCatalog'

function known<T extends object>(options: T, key: unknown): key is keyof T {
  return typeof key === 'string' && Object.hasOwn(options, key)
}

function isFace(value: unknown): value is Typeface {
  if (known(fonts, value)) return true
  if (!value || typeof value !== 'object') return false
  const face = value as Record<string, unknown>
  return (
    typeof face.id === 'string' &&
    /^[a-z0-9-]+$/.test(face.id) &&
    typeof face.family === 'string' &&
    typeof face.weight === 'number' &&
    Object.hasOwn(weights, face.weight)
  )
}

// Settings survive editor updates. Recover each field separately so a retired
// option (e.g. 'compact', now covered by Auto) never prevents the editor mounting.
export function restoreDesign(value: unknown): Design {
  if (!value || typeof value !== 'object') return initial
  const saved = value as Record<string, unknown>
  const d: Design = { ...initial, overrides: {} }
  for (const key of ['front', 'side'] as const) {
    const text = saved[key]
    if (typeof text === 'string') d[key] = clean(text)
  }
  if (isFace(saved.font)) d.font = saved.font
  if (known(distributions, saved.distribution)) d.distribution = saved.distribution
  if (known(textures, saved.texture)) d.texture = saved.texture
  if (baseTypes.includes(saved.base as Design['base'])) d.base = saved.base as Design['base']
  const range = (n: unknown, lo: number, hi: number) => typeof n === 'number' && n >= lo && n <= hi
  if (known(ridges, saved.letterTexture)) d.letterTexture = saved.letterTexture
  if (known(ridges, saved.postTexture)) d.postTexture = saved.postTexture
  if (known(grooves, saved.topTexture)) d.topTexture = saved.topTexture
  if (range(saved.pitch, 3, 10)) d.pitch = saved.pitch as number
  if (range(saved.relief, 0.15, 0.65)) d.relief = saved.relief as number
  if (range(saved.padding, 0, 30)) d.padding = saved.padding as number
  function isMark(mark: Engraving) {
    return !!(
      mark &&
      typeof mark.text === 'string' &&
      mark.text.length <= 48 &&
      cleanLabel(mark.text) === mark.text &&
      ['top', 'bottom', 'rim'].includes(mark.surface) &&
      range(mark.size, 1, 15) &&
      range(mark.depth, 0.2, 1.5) &&
      range(mark.x, -100, 100) &&
      range(mark.y, -100, 100) &&
      range(mark.rotation, -180, 180) &&
      (mark.free === undefined || typeof mark.free === 'boolean') &&
      Object.keys(mark).every((k) =>
        ['size', 'text', 'rotation', 'depth', 'surface', 'x', 'y', 'free'].includes(k),
      )
    )
  }
  if (isMark(saved.engraving as Engraving)) d.engraving = saved.engraving as Engraving
  if (Array.isArray(saved.labels)) d.labels = saved.labels.slice(0, maxLabels - 1).filter(isMark)
  if (typeof saved.autoDiameter === 'boolean') d.autoDiameter = saved.autoDiameter
  d.letters = {}
  const color = (c: unknown) => c === undefined || (typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c))
  if (typeof saved.accentColor === 'string' && color(saved.accentColor))
    d.accentColor = saved.accentColor
  if (typeof saved.supportColor === 'string' && color(saved.supportColor))
    d.supportColor = saved.supportColor
  if (saved.letters && typeof saved.letters === 'object')
    for (const [id, item] of Object.entries(saved.letters)) {
      const l = item as LetterEdit
      if (
        l &&
        /^\d+-\d+$/.test(id) &&
        range(l.scale, 40, 180) &&
        range(l.x, -40, 40) &&
        range(l.y, -40, 40) &&
        color(l.front) &&
        color(l.side) &&
        Object.keys(l).every((k) => ['scale', 'x', 'y', 'front', 'side'].includes(k))
      )
        d.letters[id] = l
    }
  if (typeof saved.supports === 'boolean') d.supports = saved.supports
  for (const key of ['height', 'spacing', 'thickness', 'diameter', 'lift'] as const) {
    const n = saved[key]
    if (typeof n === 'number' && Number.isFinite(n) && (n > 0 || (key === 'lift' && n === 0))) d[key] = n
  }
  if (known(supportTypes, saved.supportType)) d.supportType = saved.supportType
  else if (d.supports && saved.supportType == null) {
    // Before per-pair posts, the switch enabled shallow pads.
    d.supportType = 'pad'
    d.lift = Math.min(2, d.height * 0.055)
  }
  if (saved.overrides && typeof saved.overrides === 'object') {
    for (const [id, method] of Object.entries(saved.overrides)) {
      if (/^\d+-\d+$/.test(id) && known(supportTypes, method)) d.overrides[id] = method
    }
  }
  if (
    Array.isArray(saved.colors) &&
    saved.colors.length === 3 &&
    saved.colors.every((c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c))
  )
    d.colors = saved.colors as Design['colors']
  return d
}
