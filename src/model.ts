import { normalizeSymbols } from './symbols'
export const fonts = {
  inter: { name: 'Inter Black', weight: 900, group: 'Recommended' },
  'ibm-plex-sans': { name: 'IBM Plex Sans Bold', weight: 700, group: 'Recommended' },
  'archivo-black': { name: 'Archivo Black', weight: 400, group: 'Recommended' },
  montserrat: { name: 'Montserrat Black', weight: 900, group: 'Recommended' },
  poppins: { name: 'Poppins Black', weight: 900, group: 'Recommended' },
  'dm-sans': { name: 'DM Sans Black', weight: 900, group: 'Sans serif' },
  lato: { name: 'Lato Black', weight: 900, group: 'Sans serif' },
  lexend: { name: 'Lexend Black', weight: 900, group: 'Sans serif' },
  nunito: { name: 'Nunito Black', weight: 900, group: 'Sans serif' },
  raleway: { name: 'Raleway Black', weight: 900, group: 'Sans serif' },
  roboto: { name: 'Roboto Black', weight: 900, group: 'Sans serif' },
  rubik: { name: 'Rubik Black', weight: 900, group: 'Sans serif' },
  'space-grotesk': { name: 'Space Grotesk Bold', weight: 700, group: 'Sans serif' },
  anton: { name: 'Anton', weight: 400, group: 'Condensed' },
  'barlow-condensed': { name: 'Barlow Condensed ExtraBold', weight: 800, group: 'Condensed' },
  'bebas-neue': { name: 'Bebas Neue', weight: 400, group: 'Condensed' },
  oswald: { name: 'Oswald Bold', weight: 700, group: 'Condensed' },
  'alfa-slab-one': { name: 'Alfa Slab One', weight: 400, group: 'Display & slab' },
  bungee: { name: 'Bungee', weight: 400, group: 'Display & slab' },
  'roboto-slab': { name: 'Roboto Slab Black', weight: 900, group: 'Display & slab' },
  'russo-one': { name: 'Russo One', weight: 400, group: 'Display & slab' },
}
export type Preset = keyof typeof fonts
export type RemoteFace = { id: string; family: string; weight: number }
export type Typeface = Preset | RemoteFace
export const distributions = {
  auto: ['Auto', 'Minimizes floating pieces first, then base area.'],
  optical: ['By width', 'Aligns the centers of the ink, including space between words.'],
  balanced: ['Balanced', 'Spreads repeated letters evenly by count.'],
  classic: ['Classic', 'Gives the extra letters to the first groups.'],
} as const
export type Distribution = keyof typeof distributions
export const supportTypes = {
  auto: 'Auto',
  feet: 'Feet only',
  center: 'Center post',
  left: 'Left corner',
  right: 'Right corner',
  pad: 'Full pad',
  none: 'No support',
}
export type Support = keyof typeof supportTypes
export type Match = { id: string; front: string; side: string }
export type Comparison = { matches: Match[]; area: number }
export const ridges = { smooth: 'Smooth', ripple: 'Ripple', pleats: 'Pleats', reeds: 'Reeds' }
export const grooves = { smooth: 'Smooth', along: 'Lines', across: 'Across', grid: 'Grid' }
export const textures = { smooth: 'Smooth', fluted: 'Fluted', dots: 'Dots', diamonds: 'Diamonds' }
export const baseTypes = ['rectangle', 'ellipse', 'circle', 'capsule', 'octagon', 'none'] as const
export type LetterEdit = { scale: number; x: number; y: number; front?: string; side?: string }
export const plainLetter: LetterEdit = { scale: 100, x: 0, y: 0 }
export type Engraving = {
  text: string
  surface: 'rim' | 'top' | 'bottom'
  size: number
  depth: number
  x: number
  y: number
  rotation: number
  free?: boolean
}
export const blankMark: Engraving = {
  text: '',
  surface: 'rim',
  size: 3,
  depth: 0.5,
  x: 0,
  y: 0,
  rotation: 0,
}
export const maxLabels = 8
export const labelsOf = (d: Shape) => [d.engraving, ...(d.labels ?? [])]
export function withLabels(labels: Engraving[]) {
  return { engraving: labels[0] ?? blankMark, labels: labels.slice(1) }
}
export function autoDiameter(height: number) {
  return Math.min(5, Math.max(1.2, Math.round(height * 0.75) / 10))
}
export type Shape = {
  front: string
  side: string
  font: Typeface
  height: number
  spacing: number
  base: (typeof baseTypes)[number]
  letterTexture?: keyof typeof ridges
  postTexture?: keyof typeof ridges
  topTexture?: keyof typeof grooves
  pitch?: number
  relief?: number
  texture?: keyof typeof textures
  padding: number
  engraving: Engraving
  labels?: Engraving[]
  autoDiameter?: boolean
  letters: Record<string, LetterEdit>
  thickness: number
  distribution: Distribution
  supports: boolean
  supportType: Support
  overrides: Record<string, Support>
  lift: number
  diameter: number
}
export type Colors = [string, string, string]
export type Design = Shape & { colors: Colors; supportColor?: string; accentColor?: string }
export const initial: Design = {
  front: 'FORM',
  side: 'TYPE',
  font: 'archivo-black',
  height: 32,
  spacing: 3,
  base: 'rectangle',
  padding: 0,
  engraving: blankMark,
  letters: {},
  thickness: 5,
  distribution: 'auto',
  supports: false,
  supportType: 'auto',
  overrides: {},
  lift: 4,
  diameter: 2.4,
  colors: ['#ff582b', '#3459ea', '#f5f3ed'],
}
export const maxLength = 12
export const clean = (s: string) =>
  normalizeSymbols(s)
    .toUpperCase()
    .replace(/[^A-Z0-9 ♥★⚡✿◆☾]/g, '')
    .slice(0, maxLength)
export function geometry(design: Design): Shape {
  const { colors: _, supportColor: _supportColor, accentColor: _accentColor, ...shape } = design
  const letters: Shape['letters'] = {}
  for (const [id, { scale, x, y }] of Object.entries(shape.letters))
    if (scale !== 100 || x || y) letters[id] = { scale, x, y }
  return { ...shape, letters, front: shape.front.trim(), side: shape.side.trim() }
}
export type MarkSurface = {
  index: number
  size: number
  angle: number
  offset: [number, number]
  limits: [number, number, number][]
  ring: [number, number, number][]
  center: [number, number]
  travel: [number, number]
  width: number
  ink: Float32Array
  blank: { vertices: Float32Array; indices: Uint32Array }
}
export interface Model {
  mark?: MarkSurface
  marks: MarkSurface[]
  accents: [number, number][]
  facePosts: Uint16Array
  layouts: Record<Distribution, Comparison>
  anchors: {
    posts: number
    floating: number
    height: number
    branches: number
    diameter: number
    // Smallest diameter, in mm, of a post narrowed to fit a thin stroke.
    narrowest?: number
  }[]
  pairBounds: PairBounds[]
  facePairs: Uint8Array
  pairIds: string[]
  markSize: number
  rimAngle: number
  recesses: [number, number, number][]
  overlap: boolean
  print: PrintReport
  positions: Float32Array
  indices: Uint32Array
  materials: Uint8Array
  size: [number, number, number]
  angle: number
  parts: number
  floating: number
  volume: number
  views: [string, string]
}

export type PrintReport = { margin: number | null; overhang: number; bedArea: number }
export type PairBounds = [number, number, number, number]
export type LayerMap = { bounds: string; outline: string; previous: string; problem: string }
export type LayerReport = {
  map?: LayerMap
  thinMap?: LayerMap
  thinPairs: number[]
  unsupportedPairs: number[]
  layers: number
  step: number
  width: number
  unsupported: number
  firstUnsupported: number | null
  thin: number
  firstThin: number | null
}
