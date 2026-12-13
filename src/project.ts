import { featured, examples, namedExamples } from './samples'
import { initial, type Design } from './model'
import { restoreDesign } from './savedDesign'

export const layerHeights = [0.1, 0.15, 0.2, 0.25, 0.3]
export const lineWidths = [0.25, 0.4, 0.45, 0.5, 0.6, 0.8]
export type Profile = { layerHeight: number; lineWidth: number }
export type ViewSettings = {
  mode: '2D' | '3D'
  grid: boolean
  panX?: number
  panY?: number
  azimuth: number
  elevation: number
  zoom: number
}
export type Project = { name: string; design: Design; print: Profile; view: ViewSettings }
export const defaults: Project = {
  name: 'Untitled design',
  design: featured,
  print: { layerHeight: 0.2, lineWidth: 0.4 },
  view: { mode: '3D', grid: true, azimuth: 0.36, elevation: 0.4, zoom: 1 },
}
export const fileLimit = 128 * 1024

function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
function isProfile(v: unknown): v is Profile {
  return (
    record(v) &&
    typeof v.layerHeight === 'number' &&
    layerHeights.includes(v.layerHeight) &&
    typeof v.lineWidth === 'number' &&
    lineWidths.includes(v.lineWidth)
  )
}
function within(value: unknown, lo: number, hi: number) {
  return typeof value === 'number' && value >= lo && value <= hi
}
function isView(v: unknown): v is ViewSettings {
  return (
    record(v) &&
    (v.mode === '2D' || v.mode === '3D') &&
    typeof v.grid === 'boolean' &&
    (v.panX === undefined || within(v.panX, -1, 1)) &&
    (v.panY === undefined || within(v.panY, -1, 1)) &&
    within(v.zoom, 0.42, 5) &&
    within(v.elevation, -1.57, 1.57) &&
    within(v.azimuth, -2 * Math.PI, 2 * Math.PI)
  )
}
const example =
  typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('example')
const sample =
  example === 'viva' || example === 'amor'
    ? namedExamples[example]
    : example !== null && /^\d+$/.test(example)
      ? examples[+example]
      : undefined
// Keep existing local drafts after the rename. The old example 2 keeps its
// own storage slot. A direct visit with that URL still opens the saved draft.
export const storageKey = (field: string) =>
  'ambiform:' + (sample ? 'example-' + example + ':' : '') + field
export function localProject(): Project {
  const p = sample
    ? { ...defaults, design: sample, name: sample.front + ' / ' + sample.side }
    : { ...defaults }
  try {
    const saved = localStorage.getItem(storageKey('1'))
    if (saved) p.design = restoreDesign(JSON.parse(saved))
    p.name = localStorage.getItem(storageKey('name')) || p.name
    const print = JSON.parse(localStorage.getItem(storageKey('print')) || 'null')
    if (isProfile(print)) p.print = print
  } catch {
    /* Storage can be disabled. */
  }
  return p
}
export function projectJSON({ name, design, print, view }: Project) {
  return JSON.stringify({ format: 'ambigram', version: 1, name, design, print, view }, null, 2) + '\n'
}

// Local storage tolerates retired values. A shared file must reproduce its
// settings exactly, so reject invalid fields before making any editor changes.
export function readProject(text: string): Project {
  if (text.length > fileLimit) throw Error('Choose an Ambigram JSON file under 128 KB.')
  let p: unknown
  try {
    p = JSON.parse(text)
  } catch {
    throw Error('This file is not valid JSON. Export a fresh copy from Ambigram.')
  }
  if (!record(p) || (p.format !== 'ambiform' && p.format !== 'ambigram'))
    throw Error('Choose a project saved with Export → Project JSON.')
  if (p.version !== 1)
    throw Error(
      'This project version is not supported. Open it in the version of Ambigram that saved it.',
    )
  const { name, design: raw, print, view } = p
  if (typeof name !== 'string' || !name.trim() || name.length > 50)
    throw Error('The project needs a name of 1–50 characters.')
  if (!isProfile(print)) throw Error('Check the layer height and line width in this project.')
  if (!isView(view)) throw Error('The project has invalid camera settings.')
  if (!record(raw)) throw Error('Design settings are missing.')
  const d = restoreDesign(raw)
  for (const field of [
    ...Object.keys(initial),
    'supportColor',
    'autoDiameter',
    'texture',
    'letterTexture',
    'postTexture',
    'pitch',
    'relief',
    'topTexture',
    'accentColor',
    'labels',
  ] as (keyof Design)[]) {
    if (!(field in raw) && ['letters', 'engraving', 'padding'].includes(field)) continue
    const value = raw[field]
    if (field === 'font' && record(value) && typeof d.font !== 'string') {
      const { id, family, weight } = d.font
      if (!family.trim() || family.length > 120 || id.length > 120 || Object.keys(value).length !== 3)
        throw Error('Invalid font description.')
      d.font = { id, family, weight }
    } else if (JSON.stringify(value) !== JSON.stringify(d[field]))
      throw Error('Missing or invalid design setting “' + field + '”.')
  }
  for (const [key, min, max] of [
    ['height', 12, 60],
    ['spacing', 0.5, 12],
    ['thickness', 2, 14],
    ['diameter', 1, 5],
    ['lift', 0, 10],
  ] as const) {
    if (!within(d[key], min, max)) throw Error('Set ' + key + ' between ' + min + ' and ' + max + ' mm.')
  }
  for (const id of [...Object.keys(d.overrides), ...Object.keys(d.letters)]) {
    const [a, b] = id.split('-').map(Number)
    if (
      id !== a + '-' + b ||
      a >= d.front.replaceAll(' ', '').length ||
      b >= d.side.replaceAll(' ', '').length
    )
      throw Error('A support refers to a letter outside these words.')
  }
  return {
    name,
    design: d,
    print: { layerHeight: print.layerHeight, lineWidth: print.lineWidth },
    view: {
      mode: view.mode,
      ...(view.panX !== undefined ? { panX: view.panX } : {}),
      ...(view.panY !== undefined ? { panY: view.panY } : {}),
      grid: view.grid,
      azimuth: view.azimuth,
      elevation: view.elevation,
      zoom: view.zoom,
    },
  }
}

export function saveProject(p: Project) {
  const link = document.createElement('a')
  const stem =
    p.name === defaults.name
      ? [p.design.front, p.design.side].filter(Boolean).join('-') || 'Ambigram'
      : p.name
  link.download = stem.replace(/[^a-zA-Z0-9._-]+/g, '_') + '.ambigram.json'
  link.href = URL.createObjectURL(new Blob([projectJSON(p)], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
