import { fonts, type Preset, type Typeface } from './model'
import { faceKey, cdnUrl } from './fontCatalog'

// Only these assets ship. A remote WOFF is shared between the browser preview
// and the worker so the geometry uses precisely the outlines the user saw.
const files = import.meta.glob<string>('./fonts/*.woff', {
  eager: true,
  query: '?url',
  import: 'default',
})
export const included = (Object.keys(fonts) as Preset[]).filter((id) => files['./fonts/' + id + '.woff'])
export const isIncluded = (font: Typeface) => typeof font === 'string' && included.includes(font)
const storageKey = 'ambiform:recent-fonts:1'
type Saved = { font: Typeface; url: string }
function readSaved(): Saved[] {
  try {
    const saved: Saved[] = JSON.parse(localStorage.getItem(storageKey) || '[]')
    return saved.filter(
      (s) => s.url.startsWith('data:font/woff;base64,') && !isIncluded(s.font) && faceKey(s.font),
    )
  } catch {
    return []
  }
}
let saved = readSaved()
export const recentFonts = () => saved.map((s) => s.font)
type RequestEntry = { url: Promise<string>; controller: AbortController; readers: number; done: boolean }
const requests = new Map<string, RequestEntry>()

async function fetchWoff(font: Typeface, signal: AbortSignal) {
  const res = await fetch(cdnUrl(font), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  })
  if (!res.ok) throw Error('Font unavailable.')
  const bytes = await res.arrayBuffer()
  if (
    bytes.byteLength < 44 ||
    bytes.byteLength > 2000000 ||
    new DataView(bytes).getUint32(0) !== 0x774f4646
  )
    throw Error('Unsupported font file.')
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(new Blob([bytes], { type: 'font/woff' }))
  })
}
export async function fontUrl(font: Typeface, signal?: AbortSignal) {
  if (isIncluded(font)) return new URL(files['./fonts/' + font + '.woff'], document.baseURI).href
  const key = faceKey(font)
  const cached = saved.find((s) => faceKey(s.font) === key)
  if (cached) return cached.url
  let request = requests.get(key)
  if (!request) {
    const controller = new AbortController()
    const url = fetchWoff(font, controller.signal).catch(() => {
      if (requests.get(key) === request) requests.delete(key)
      throw Error('Could not load this font. Check your connection or choose an included font.')
    })
    request = { url, controller, readers: 0, done: false }
    if (requests.size >= 32) requests.delete(requests.keys().next().value!)
    requests.set(key, request)
  }
  // Release obsolete previews without canceling a shared download that is
  // still needed for a user selection or the geometry worker.
  const entry = request
  entry.readers++
  const release = () => {
    if (!--entry.readers && !entry.done) {
      entry.controller.abort()
      if (requests.get(key) === entry) requests.delete(key)
    }
  }
  signal?.addEventListener('abort', release, { once: true })
  try {
    return await entry.url
  } finally {
    entry.done = true
    signal?.removeEventListener('abort', release)
    if (!signal?.aborted) release()
  }
}
// Store only applied fonts, never the entire catalog or the words being previewed.
export function remember(font: Typeface, url: string) {
  if (
    isIncluded(font) ||
    (saved.length && faceKey(saved[0].font) === faceKey(font)) ||
    url.length > 300000
  )
    return
  saved = [{ font, url }, ...saved.filter((s) => faceKey(s.font) !== faceKey(font))].slice(0, 8)
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved))
  } catch {
    /* Storage is optional. */
  }
}
