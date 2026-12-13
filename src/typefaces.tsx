import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Cloud, Search } from 'lucide-react'
import type { Design, Typeface } from './model'
import { faceKey, fetchCatalog, fontName, selectFace, weights, type Family } from './fontCatalog'
import { fontUrl, included, isIncluded, recentFonts } from './fontFiles'

type Props = { design: Design; choose: (id: Typeface) => void }

// Only preview work queues here. Selecting a face bypasses the queue.
let activeDownloads = 0
const waiting = new Set<() => void>()
function schedule(load: () => Promise<void>) {
  function next() {
    waiting.delete(next)
    activeDownloads++
    load().finally(() => {
      activeDownloads--
      waiting.values().next().value?.()
    })
  }
  if (activeDownloads < 6) next()
  else waiting.add(next)
  return () => waiting.delete(next)
}

function Sample({ font, design, choose }: Props & { font: Typeface }) {
  const button = useRef<HTMLButtonElement>(null)
  const [status, setStatus] = useState<'waiting' | 'ready' | 'failed'>('waiting')
  const key = faceKey(font)
  const preview = 'preview-' + key
  const active = key === faceKey(design.font)
  useEffect(() => {
    let face: FontFace | undefined,
      disposed = false
    const controller = new AbortController()
    // Start near the viewport after fast scrolling or typing has settled.
    let timer: number, cancel: (() => void) | undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer)
        cancel?.()
        if (!entry.isIntersecting) return
        timer = window.setTimeout(
          () => {
            cancel = schedule(async () => {
              observer.disconnect()
              try {
                const url = await fontUrl(font, controller.signal)
                if (disposed) return
                face = await new FontFace(preview, 'url("' + url + '")').load()
                if (disposed) return
                document.fonts.add(face)
                setStatus('ready')
              } catch {
                if (!disposed) setStatus('failed')
              }
            })
          },
          isIncluded(font) ? 0 : 55,
        )
      },
      { root: button.current!.closest('.fontList'), rootMargin: '160px 0px' },
    )
    observer.observe(button.current!)
    return () => {
      disposed = true
      controller.abort()
      clearTimeout(timer)
      cancel?.()
      observer.disconnect()
      if (face) document.fonts.delete(face)
    }
  }, [key])
  return (
    <button
      type="button"
      className={design.front.length + design.side.length > 12 ? 'long' : ''}
      ref={button}
      aria-label={fontName(font)}
      aria-pressed={active}
      onClick={() => choose(font)}
    >
      <span className="fontName">
        {fontName(font)}
        {active && <Check size={16} />}
      </span>
      {status === 'ready' ? (
        <span className="fontSample" style={{ fontFamily: preview }} aria-hidden="true">
          {[design.front.trim() || 'ABC', design.side.trim() || '123'].map((word, i) => (
            <span key={i} style={{ color: design.colors[i] }}>
              {word}
            </span>
          ))}
        </span>
      ) : (
        <span className="fontPending">
          {status === 'failed' ? (
            'Preview unavailable'
          ) : (
            <span className="shimmer" aria-label="Loading preview" />
          )}
        </span>
      )}
    </button>
  )
}

// Render only the viewport and two spare rows on each side. The spacer
// reserves the full scroll range so the scrollbar never jumps as fonts load.
function CatalogGrid({ fonts, design, choose }: Props & { fonts: Typeface[] }) {
  const grid = useRef<HTMLDivElement>(null)
  const long = design.front.length + design.side.length > 12
  const row = long ? 126 : 96
  // The spacer and rendered rows must change columns in the same commit.
  // Temporary overflow would otherwise move the bottom while resizing.
  const restore = useRef<number | null>(null)
  const [range, setWindow] = useState({ columns: 2, start: 0, end: 8 })
  useLayoutEffect(() => {
    const el = grid.current!
    const scroller = el.closest('.fontList')!
    let previous = 2
    function update() {
      const columns = matchMedia('(max-width:540px)').matches ? 1 : 2
      const top = scroller.getBoundingClientRect().top - el.getBoundingClientRect().top
      // Preserve the first visible item, or the end of the list, on a column change.
      if (columns !== previous) {
        const bottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
        restore.current = bottom
          ? Infinity
          : scroller.scrollTop + Math.max(0, top) * (previous / columns - 1)
        previous = columns
      }
      const start = Math.max(0, Math.floor(top / row) - 2)
      const end = Math.max(start, Math.ceil((top + scroller.clientHeight) / row) + 2)
      setWindow((prev) =>
        prev.columns === columns && prev.start === start && prev.end === end
          ? prev
          : { columns, start, end },
      )
    }
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    scroller.addEventListener('scroll', update, { passive: true })
    update()
    return () => {
      observer.disconnect()
      scroller.removeEventListener('scroll', update)
    }
  }, [row])
  const { start, end, columns } = range
  useLayoutEffect(() => {
    const scroller = grid.current!.closest('.fontList')!
    if (restore.current !== null) {
      scroller.scrollTop = Math.min(scroller.scrollHeight, restore.current)
      restore.current = null
    }
  }, [columns])
  return (
    <div role="group" aria-label="Google Fonts">
      <h3>Google Fonts</h3>
      <div
        ref={grid}
        style={{
          height: Math.ceil(fonts.length / columns) * row,
          position: 'relative',
          overflow: 'clip',
        }}
      >
        <div
          className="fontGrid virtual"
          style={{
            top: start * row,
            gridAutoRows: row - 10,
            gridTemplateColumns: 'repeat(' + columns + ',minmax(0,1fr))',
          }}
        >
          {fonts.slice(start * columns, end * columns).map((font) => (
            <Sample key={faceKey(font)} design={design} choose={choose} font={font} />
          ))}
        </div>
      </div>
    </div>
  )
}

export function TypefacePicker({ design, choose }: Props) {
  const [query, search] = useState('')
  const [browse, setBrowse] = useState(false)
  const [catalog, setCatalog] = useState<Family[]>()
  const [weight, setWeight] = useState(0)
  const [failure, setFailure] = useState(false)
  const [retry, setRetry] = useState(0)
  const [message, setMessage] = useState('')
  const [applying, setApplying] = useState(false)
  const clean = query.trim().toLowerCase()
  const online = browse || !!clean
  useEffect(() => {
    if (!online || catalog) return
    let cancelled = false
    setFailure(false)
    const timer = setTimeout(
      () => {
        if (navigator.onLine === false) {
          setFailure(true)
          return
        }
        fetchCatalog()
          .then((f) => {
            if (!cancelled) setCatalog(f)
          })
          .catch(() => {
            if (!cancelled) setFailure(true)
          })
      },
      browse ? 0 : 300,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [online, browse, catalog, retry])
  const filter = (f: Typeface) => fontName(f).toLowerCase().includes(clean)
  const local = included.filter(filter)
  const saved = recentFonts().filter(filter)
  const remote = (catalog || [])
    .filter(
      (f) =>
        (!weight || f.weights.includes(weight)) &&
        [f.family, f.id, f.category].some((s) => s.toLowerCase().includes(clean)),
    )
    .map((f) => selectFace(f, weight))
  const existing = new Set([...local, ...saved].map(faceKey))
  const results = browse ? remote : remote.filter((f) => !existing.has(faceKey(f)))
  const total = browse ? results.length : local.length + saved.length + (online ? results.length : 0)
  const first = (!browse && (local[0] || saved[0])) || results[0]
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  async function apply(font: Typeface) {
    if (applying) return
    setMessage('')
    setApplying(true)
    try {
      await fontUrl(font)
      if (alive.current) choose(font)
    } catch {
      if (alive.current) {
        setApplying(false)
        setMessage('Download failed. Retry or choose an included font.')
      }
    }
  }
  function section(title: string, list: Typeface[]) {
    return list.length ? (
      <div role="group" aria-label={title}>
        <h3>{title}</h3>
        <div className="fontGrid">
          {list.map((font) => (
            <Sample key={faceKey(font)} design={design} choose={apply} font={font} />
          ))}
        </div>
      </div>
    ) : null
  }
  function switchTab(all: boolean) {
    setBrowse(all)
    search('')
    setWeight(0)

    setMessage('')
  }
  return (
    <>
      <div className="fontTabs">
        <button aria-pressed={!browse} onClick={() => switchTab(false)}>
          My fonts
        </button>
        <button aria-pressed={browse} onClick={() => switchTab(true)}>
          <Cloud size={16} />
          Google Fonts
        </button>
      </div>
      <div className="fontBar">
        <div className="fontSearch">
          <Search size={17} />
          <input
            type="search"
            aria-label="Search fonts"
            placeholder="Search Google Fonts"
            value={query}
            onChange={(e) => {
              search(e.target.value)

              setMessage('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && first) apply(first)
            }}
          />
          <span aria-live="polite">{total.toLocaleString()}</span>
        </div>
        {browse && (
          <select
            aria-label="Font weight"
            value={weight}
            onChange={(e) => {
              setWeight(+e.target.value)
            }}
          >
            <option value="0">Heaviest</option>
            {Object.entries(weights).map(([v, s]) => (
              <option key={v} value={v}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>
      {(applying || message) && (
        <div className="fontMessage" role="status">
          {message || 'Loading typeface…'}
        </div>
      )}
      <div className="fontList" key={[browse, clean, weight].join(':')}>
        {!browse && section('Recommended · built in', local)}
        {!browse && section('Recently used', saved)}
        {online &&
          (failure ? (
            <p>
              Google Fonts is unavailable.{' '}
              <button className="fontRetry" onClick={() => setRetry((n) => n + 1)}>
                Retry
              </button>
            </p>
          ) : !catalog ? (
            <div className="fontGrid placeholders" role="status" aria-label="Loading Google Fonts">
              {Array.from({ length: 12 }, (_, i) => (
                <div key={i}>
                  <span className="shimmer" />
                  <span className="shimmer" />
                </div>
              ))}
            </div>
          ) : total === 0 ? (
            <p>No matching fonts. Try another name or weight.</p>
          ) : (
            results.length > 0 && <CatalogGrid fonts={results} design={design} choose={apply} />
          ))}
        {!online && (
          <p className="fontHint">
            Browse Google Fonts for more styles. Selected fonts are saved on this device when storage is
            available.
          </p>
        )}
      </div>
    </>
  )
}
