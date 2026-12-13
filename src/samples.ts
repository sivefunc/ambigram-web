import { blankMark, initial, type Design } from './model'

// Only the website preview is baked. Editing a sample uses the same design
// parameters and geometry worker as an ordinary project.
export const featured = 1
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
    front: 'HOLA',
    side: 'MEXICO',
    height: 22,
    spacing: 2,
    base: 'octagon',
    colors: ['#057563', '#f26722', '#fff2d6'],
    engraving: { ...blankMark, text: 'Hecho con ♥', size: 2.8 },
  },
]

// A taller rim makes the physical cuts easy to compare in the gallery.
export const finishes: Design[] = (['fluted', 'dots', 'diamonds', 'smooth'] as const).map((texture) => ({
  ...samples[featured],
  base: 'capsule',
  thickness: 12,
  texture,
  engraving: { ...blankMark, text: 'For you ♥', size: 4.5 },
}))
export const examples = [...samples, ...finishes]
