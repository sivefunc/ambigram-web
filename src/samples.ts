import { blankMark, initial, type Design } from './model'

// Only the website preview is baked. Editing a sample uses the same design
// parameters and geometry worker as an ordinary project.
export const featured = 2
const common: Design = { ...initial, lift: 0, supports: true, autoDiameter: true, base: 'capsule' }
export const samples: Design[] = [
  { ...common, front: 'SUN', side: 'SKY', colors: ['#ef532a', '#294cc3', '#fff0d6'], thickness: 6 },
  {
    ...common,
    front: 'L♥VE',
    side: 'AMOR',
    base: 'ellipse',
    colors: ['#d84632', '#14634f', '#fff0d6'],
    font: 'inter',
  },
  {
    ...common,
    front: 'VIVA',
    side: 'VENEZUELA',
    height: 26,
    spacing: 2,
    font: 'barlow-condensed',
    colors: ['#d84632', '#14634f', '#fff0d6'],
  },
]

// A taller rim makes the physical cuts easy to compare in the gallery.
export const finishes: Design[] = (['fluted', 'dots', 'diamonds', 'smooth'] as const).map((texture) => ({
  ...samples[1],
  base: 'capsule',
  thickness: 12,
  texture,
  engraving: { ...blankMark, text: 'For you ♥', size: 4.5 },
}))
export const collection: Design[] = [
  {
    ...samples[1],
    base: 'capsule',
    texture: 'fluted',
    letterTexture: 'pleats',
    thickness: 8,
    relief: 0.55,
    pitch: 4,
    colors: ['#ca2142', '#f58a85', '#ffd8bd'],
    accentColor: '#ad2938',
    engraving: { ...blankMark, text: 'Para ti ♥', size: 3.6 },
  },
  {
    ...samples[0],
    colors: ['#ffc326', '#193784', '#e9effb'],
    accentColor: '#4062ae',
    letterTexture: 'ripple',
    texture: 'dots',
    topTexture: 'along',
    pitch: 4,
    relief: 0.55,
    thickness: 8,
  },
  {
    ...common,
    front: 'SOL',
    side: 'LUNA',
    font: 'inter',
    base: 'octagon',
    colors: ['#fff1c8', '#6834ab', '#bb97e0'],
    texture: 'diamonds',
    accentColor: '#542780',
    postTexture: 'reeds',
    supportColor: '#ffc13a',
    lift: 3,
    diameter: 3.8,
    autoDiameter: false,
    thickness: 7,
  },
]
export const examples = [...samples, ...finishes, ...collection]
