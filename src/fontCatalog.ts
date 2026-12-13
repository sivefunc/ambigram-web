import { fonts, type Typeface, type RemoteFace, type Preset } from './model'

export const catalogURL = 'https://api.fontsource.org/v1/fonts?type=google&subsets=latin&styles=normal'
export type Family = { id: string; family: string; category: string; weights: number[] }
export const weights: Record<number, string> = {
  100: 'Thin',
  200: 'ExtraLight',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'SemiBold',
  700: 'Bold',
  800: 'ExtraBold',
  900: 'Black',
}
export function fontName(face: Typeface) {
  return typeof face === 'string'
    ? fonts[face].name
    : face.family + ' ' + (weights[face.weight] || face.weight)
}
export function faceKey(face: Typeface) {
  return typeof face === 'string' ? face + '-' + fonts[face].weight : face.id + '-' + face.weight
}
export function cdnUrl(face: Typeface) {
  const id = typeof face === 'string' ? face : face.id
  const weight = typeof face === 'string' ? fonts[face].weight : face.weight
  if (!/^[a-z0-9-]+$/.test(id) || !Object.hasOwn(weights, weight)) throw Error('Invalid font selection.')
  return 'https://cdn.jsdelivr.net/fontsource/fonts/' + id + '@5/latin-' + weight + '-normal.woff'
}
export function parseCatalog(entries: unknown): Family[] {
  if (!Array.isArray(entries)) throw Error('Invalid font catalog.')
  const families: Family[] = []
  for (const item of entries) {
    if (
      item?.type !== 'google' ||
      !item.subsets?.includes('latin') ||
      !item.styles?.includes('normal') ||
      typeof item.family !== 'string' ||
      typeof item.id !== 'string' ||
      !/^[a-z0-9-]+$/.test(item.id) ||
      !Array.isArray(item.weights)
    )
      continue
    const values = item.weights
      .filter((n: number) => Number.isInteger(n) && Object.hasOwn(weights, n))
      .sort((a: number, b: number) => b - a)
    if (values.length)
      families.push({
        id: item.id,
        family: item.family,
        category: String(item.category),
        weights: values,
      })
  }
  if (!families.length) throw Error('Empty font catalog.')
  return families.sort((a, b) => a.family.localeCompare(b.family, 'en'))
}
export function selectFace({ id, family, weights }: Family, weight = 0): Typeface {
  const face: RemoteFace = { id, family, weight: weight || weights[0] }
  if (Object.hasOwn(fonts, id) && fonts[id as Preset].weight === face.weight) return id as Preset
  return face
}
let pending: Promise<Family[]> | undefined
export function fetchCatalog() {
  pending ??= fetch(catalogURL, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(12000),
  })
    .then((res) => {
      if (!res.ok) throw Error('Font catalog unavailable.')
      return res.json()
    })
    .then(parseCatalog)
    .catch((err) => {
      pending = undefined
      throw err
    })
  return pending
}
