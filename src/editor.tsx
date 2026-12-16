import { cleanLabel, symbols } from './symbols'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  PenLine,
  Smile,
  Plus,
  Trash2,
  ArrowDownUp,
  Check,
  ChevronDown,
  Info,
  Layers,
  SlidersHorizontal,
  Columns3,
  Type,
} from 'lucide-react'
import { fontName } from './fontCatalog'
import { storageKey, localProject, type Project, type ViewSettings } from './project'
import {
  autoDiameter,
  labelsOf,
  withLabels,
  maxLabels,
  textures,
  ridges,
  grooves,
  baseTypes,
  plainLetter,
  blankMark,
  type Engraving,
  type LetterEdit,
  distributions,
  supportTypes,
  type Model,
  type Support,
  clean,
  maxLength,
  type Design,
  type Colors,
} from './model'

export function IconButton({
  title,
  children,
  onClick,
  disabled = false,
  active = false,
}: {
  title: string
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  active?: boolean
}) {
  return (
    <button
      type="button"
      className={'icon ' + (active ? 'active' : '')}
      aria-label={title}
      title={title}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}
export function useHistory() {
  const [history, set] = useState<{ past: Project[]; current: Project; future: Project[] }>(() => ({
    past: [],
    current: localProject(),
    future: [],
  }))
  function importProject(project: Project, view: ViewSettings) {
    last.current.key = ''
    set((h) => ({ past: [...h.past.slice(-59), { ...h.current, view }], current: project, future: [] }))
  }
  function changeProject(changes: Partial<Pick<Project, 'name' | 'print'>>) {
    last.current.key = ''
    set((h) => ({ ...h, current: { ...h.current, ...changes } }))
  }
  const last = useRef({ key: '', time: 0 })
  const { past, current, future } = history
  function edit(changes: Partial<Design>, key = '') {
    const now = Date.now(),
      join = key && last.current.key === key && now - last.current.time < 700
    last.current = { key, time: now }
    set((h) => ({
      past: join ? h.past : [...h.past.slice(-59), h.current],
      current: {
        ...h.current,
        design: {
          ...h.current.design,
          ...changes,
          ...('front' in changes || 'side' in changes ? { overrides: {}, letters: {} } : {}),
        },
      },
      future: [],
    }))
  }
  function move(undo: boolean) {
    last.current.key = ''
    set(({ past, current, future }) =>
      undo
        ? past.length
          ? { past: past.slice(0, -1), current: past.at(-1)!, future: [current, ...future] }
          : { past, current, future }
        : future.length
          ? { past: [...past, current], current: future[0], future: future.slice(1) }
          : { past, current, future },
    )
  }
  useEffect(() => {
    try {
      localStorage.setItem(storageKey('1'), JSON.stringify(current.design))
      localStorage.setItem(storageKey('name'), current.name)
      localStorage.setItem(storageKey('print'), JSON.stringify(current.print))
    } catch {}
  }, [current])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if ((e.metaKey || e.ctrlKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
        e.preventDefault()
        move(e.key.toLowerCase() === 'z' && !e.shiftKey)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return {
    d: current.design,
    project: current,
    changeProject,
    importProject,
    edit,
    canUndo: !!past.length,
    canRedo: !!future.length,
    move,
  }
}
const palette = [
  '#d84632',
  '#eba940',
  '#fff0d6',
  '#97b974',
  '#14634f',
  '#13372f',
  '#6c9eb2',
  '#8e668a',
  '#ff582b',
  '#ff9741',
  '#ffca32',
  '#88c548',
  '#1cb794',
  '#19a6c8',
  '#3459ea',
  '#7846ec',
  '#d74eac',
  '#ed3755',
  '#823c2d',
  '#26282e',
  '#787f8f',
  '#ced0d6',
  '#f5f3ed',
  '#ffffff',
]
const schemes: Record<string, Colors> = {
  Valley: ['#d84632', '#14634f', '#fff0d6'],
  Guacamaya: ['#f3bf27', '#153fad', '#cf2a41'],
  'Rose milk': ['#ca2142', '#f58a85', '#ffd8bd'],
  Daylight: ['#ffc326', '#193784', '#e9effb'],
  Amethyst: ['#fff1c8', '#6834ab', '#bb97e0'],
  'Midnight mint': ['#4ce3ae', '#478dfb', '#192539'],
}
function Swatch({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (v: string) => void
}) {
  const [open, toggle] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) toggle(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', key)
    }
  }, [])
  return (
    <div className="swatch" ref={ref}>
      <button
        className="colorBtn"
        aria-label={label}
        aria-expanded={open}
        onClick={() => toggle(!open)}
        title={label}
      >
        <span style={{ background: value }} />
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="palette pop">
          <b>{label}</b>
          <div className="chips">
            {palette.map((c) => (
              <button
                key={c}
                title={c}
                aria-label={c}
                style={{ background: c }}
                onClick={() => {
                  change(c)
                  toggle(false)
                }}
              >
                {c === value && <Check size={16} />}
              </button>
            ))}
          </div>
          <label className="custom">
            Custom color <strong>{value.toUpperCase()}</strong>
            <input
              aria-label="Custom color"
              type="color"
              value={value}
              onChange={(e) => change(e.target.value)}
            />
          </label>
        </div>
      )}
    </div>
  )
}
function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = 'mm',
  change,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  change: (n: number) => void
}) {
  const [draft, set] = useState<string>()
  function commit() {
    if (draft?.trim() && Number.isFinite(+draft))
      change(Math.min(max, Math.max(min, +(Math.round(+draft / step) * step).toFixed(3))))
    set(undefined)
  }
  return (
    <div className="slider">
      <div className="line">
        <label htmlFor={label}>{label}</label>
        <div className="number">
          <input
            aria-label={label + ' in ' + unit}
            inputMode="decimal"
            value={draft ?? value}
            onFocus={(e) => e.target.select()}
            onChange={(e) => set(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
          {unit}
        </div>
      </div>
      <input
        id={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ backgroundSize: (100 * (value - min)) / (max - min) + '% 100%' }}
        onChange={(e) => change(+e.target.value)}
      />
    </div>
  )
}
function BaseIcon({ type }: { type: Design['base'] }) {
  return (
    <svg
      viewBox="0 0 42 27"
      width="40"
      height="27"
      stroke="currentColor"
      strokeLinejoin="round"
      fill="none"
      strokeWidth="1.45"
    >
      {type === 'rectangle' ? (
        <>
          <path d="M3 12 26 4l13 6v5l-23 8-13-6z" />
          <path fill="currentColor" opacity=".1" d="M3 12 26 4l13 6-23 8z" />
          <path d="m3 12 13 6 23-8M16 18v5" />
        </>
      ) : type === 'circle' ? (
        <>
          <ellipse cx="21" cy="11" rx="13" ry="8" />
          <path d="M8 11v4a13 8 0 0 0 26 0v-4" />
        </>
      ) : type === 'capsule' ? (
        <>
          <path d="M7 10 24 4c11-3 21 5 11 9l-17 6C7 22-3 14 7 10ZM3 14v4c0 3 8 7 15 5l17-6q4-1 4-5V9" />
        </>
      ) : type === 'octagon' ? (
        <>
          <path d="M3 11 21 4h10l8 4v5l-18 7H11l-8-4ZM3 16v4l8 4h10l18-7v-4M11 20v4m10-4v4" />
        </>
      ) : type === 'ellipse' ? (
        <>
          <ellipse fill="currentColor" fillOpacity=".08" cx="21" cy="11.5" rx="17.5" ry="6.8" />
          <path d="M3.5 11.5v4a17.5 6.8 0 0 0 35 0v-4" />
        </>
      ) : (
        <>
          <circle cx="21" cy="13.5" r="10" />
          <path d="M14 20.5 28 6.5" />
        </>
      )}
    </svg>
  )
}
type Change = ReturnType<typeof useHistory>['edit']
const methods = Object.entries(supportTypes).map(([id, name]) => (
  <option key={id} value={id}>
    {name}
  </option>
))
export function PairEdits({
  d,
  edit,
  model,
  id,
}: {
  d: Design
  edit: Change
  model: Model
  id: string
}) {
  const match = model.layouts[d.distribution].matches.find((m) => m.id === id)
  const anchor = model.anchors[model.pairIds.indexOf(id)]
  const letter = d.letters[id] ?? plainLetter
  if (!match) return null
  function modify(change: Partial<LetterEdit>) {
    edit(
      { letters: { ...d.letters, [id]: { ...letter, ...change } } },
      'pair' + id + Object.keys(change).join(),
    )
  }
  return (
    <div key={id}>
      <div className="line">
        <span>
          Position · {letter.x}, {letter.y} mm
        </span>
        <button
          className="textAction"
          onClick={() => {
            const letters = { ...d.letters }
            delete letters[id]
            const overrides = { ...d.overrides }
            delete overrides[id]
            edit({ letters, overrides })
          }}
        >
          Reset pair
        </button>
      </div>
      {(['front', 'side'] as const).map((field, k) => (
        <div className="line baseColor" key={field}>
          {k ? 'Side' : 'Front'} · {match[field]}
          <Swatch
            label={k ? 'Pair side color' : 'Pair front color'}
            value={letter[field] ?? d.colors[k]}
            change={(color) => modify({ [field]: color })}
          />
        </div>
      ))}
      <Slider
        label="Pair scale"
        unit="%"
        value={letter.scale}
        min={40}
        max={180}
        change={(scale) => modify({ scale })}
      />
      {d.supports && (
        <div className="anchors pairSupports">
          <label className="line">
            Support
            <select
              aria-label="Selected pair support"
              value={d.overrides[id] ?? ''}
              onChange={(e) => {
                const overrides = { ...d.overrides }
                if (e.target.value) overrides[id] = e.target.value as Support
                else delete overrides[id]
                edit({ overrides })
              }}
            >
              <option value="">Default · {supportTypes[d.supportType]}</option>
              {methods}
            </select>
          </label>
          {anchor && (
            <p className={'anchorInfo ' + (anchor.floating ? 'warning' : '')}>
              {anchor.floating
                ? 'A piece is floating. Try Auto.'
                : anchor.posts
                  ? anchor.posts +
                    (anchor.posts === 1 ? ' permanent post' : ' permanent posts') +
                    (anchor.branches ? ' including ' + anchor.branches + ' inside the letter.' : '.') +
                    ' Ø ' +
                    anchor.diameter +
                    (anchor.narrowest
                      ? ' mm, narrowed to ' + anchor.narrowest + ' mm on a thin stroke.'
                      : ' mm.')
                  : (d.overrides[id] ?? d.supportType) === 'pad' && d.lift > 0
                    ? 'Rests on a full pad.'
                    : 'Rests directly on the ' + (d.base === 'none' ? 'bed.' : 'base.')}
            </p>
          )}
        </div>
      )}
      <p className={'anchorInfo ' + (model?.overlap ? 'warning' : '')}>
        {model?.overlap
          ? 'Pair boundaries overlap. Check for merged letters.'
          : 'Drag the letter to move it or pull a corner to resize it.'}
      </p>
    </div>
  )
}

function Symbols({ id, insert }: { id: string; insert: (value: string) => void }) {
  const [open, show] = useState(false)
  const name = id === 'inscription' ? 'label' : id + ' word'
  return (
    <div
      className="symbols"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') show(false)
      }}
    >
      <button
        className="icon"
        aria-expanded={open}
        aria-label={'Insert symbol in ' + name}
        title="Insert a printable symbol"
        onClick={() => show(!open)}
      >
        <Smile size={17} />
      </button>
      {open && (
        <div className="pop">
          {Object.entries(symbols).map(([char, title]) => (
            <button
              key={char}
              title={title}
              aria-label={title}
              onClick={() => {
                const input = document.getElementById(id) as HTMLInputElement
                const start = input.selectionStart ?? input.value.length,
                  end = input.selectionEnd ?? start
                if (input.value.length - (end - start) < input.maxLength) {
                  insert(input.value.slice(0, start) + char + input.value.slice(end))
                  requestAnimationFrame(() => {
                    input.focus()
                    input.setSelectionRange(start + 1, start + 1)
                  })
                }
                show(false)
              }}
            >
              {char}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
type LabelSelection = { labelIndex: number; selectLabel: (i: number) => void }
function Engrave({
  d,
  edit,
  model,
  align,
  labelIndex,
  selectLabel,
}: LabelSelection & {
  d: Design
  edit: Change
  model?: Model
  align: (surface: Engraving['surface']) => void
}) {
  const labels = labelsOf(d)
  const m = labels[labelIndex],
    rim = m.surface === 'rim'
  const fitted = model?.marks.find((entry) => entry.index === labelIndex)?.size
  function mark(change: Partial<Engraving>) {
    const next = labels.slice()
    next[labelIndex] = { ...m, ...change }
    edit(withLabels(next), 'engrave' + labelIndex + Object.keys(change).join())
  }
  const input = (value: string) => mark({ text: cleanLabel(value), ...(!m.text ? { free: true } : {}) })
  return (
    <section className="engrave">
      <div className="line">
        <h2>
          <PenLine />
          Engraving
        </h2>
        <button
          className="addLabel"
          disabled={labels.length >= maxLabels}
          onClick={() => {
            const empty = labels.findIndex((item) => !item.text.trim())
            if (empty >= 0) {
              selectLabel(empty)
              requestAnimationFrame(() => document.getElementById('inscription')?.focus())
              return
            }
            const next = {
              ...blankMark,
              free: true,
              surface: m.surface,
              x: Math.ceil(labels.length / 2) * (rim ? 13 : 20) * (labels.length % 2 ? -1 : 1),
            }
            edit(withLabels([...labels, next]))
            selectLabel(labels.length)
            requestAnimationFrame(() => document.getElementById('inscription')?.focus())
          }}
        >
          <Plus size={14} />
          Add label
        </button>
      </div>
      <div className="field">
        <div className="line labelPicker">
          <select
            aria-label="Select label"
            value={labelIndex}
            onChange={(e) => selectLabel(+e.target.value)}
          >
            {labels.map((item, i) => (
              <option key={i} value={i}>
                {i + 1} · {item.text || 'New label'} · {item.surface}
              </option>
            ))}
          </select>
          <IconButton
            title="Delete label"
            disabled={labels.length === 1 && !m.text}
            onClick={() => {
              edit(withLabels(labels.filter((_, i) => i !== labelIndex)))
              selectLabel(Math.max(0, labelIndex - 1))
            }}
          >
            <Trash2 size={16} />
          </IconButton>
        </div>
        <div className="textbox">
          <input
            aria-label="Signature or handle"
            id="inscription"
            maxLength={48}
            value={m.text}
            placeholder="Made by @studio"
            onChange={(e) => input(e.target.value)}
          />
          <Symbols id="inscription" insert={input} />
        </div>
      </div>
      {m.text.trim() && (
        <>
          <div className="surfaces">
            {(['rim', 'top', 'bottom'] as const).map((surface, i) => (
              <button
                key={surface}
                aria-pressed={m.surface === surface}
                onClick={() => {
                  mark({ surface })
                  align(surface)
                }}
              >
                {['Outer rim', 'Top', 'Bottom'][i]}
              </button>
            ))}
          </div>
          <div className="line">
            <span>Position</span>
            <button className="textAction" onClick={() => align(m.surface)}>
              View surface
            </button>
          </div>
          <p className="anchorInfo">
            {rim
              ? 'Drag the text directly on the rim to move it around the base.'
              : m.surface === 'top'
                ? 'Top view hides the letters so you can drag the blue text. Orbit to check clearance.'
                : 'Drag the inscription on the model. Add base margin for more room.'}
          </p>
          {!rim && (
            <Slider
              label="Rotation"
              min={-180}
              max={180}
              unit="°"
              value={m.rotation}
              change={(rotation) => mark({ rotation })}
            />
          )}
          <Slider
            label="Text height"
            min={1}
            max={15}
            step={0.1}
            value={m.size}
            change={(size) => mark({ size })}
          />
          <Slider
            label="Cut depth"
            min={0.2}
            max={1.5}
            step={0.1}
            value={m.depth}
            change={(depth) => mark({ depth })}
          />
          <p className="anchorInfo">
            {!!fitted && 'Fitted height ' + +fitted.toFixed(2) + ' mm. '}
            {m.surface === 'top' ? 'Keep cuts clear of letters and supports. ' : ''}Check fine strokes in
            the slicer.
          </p>
        </>
      )}
    </section>
  )
}

function SurfaceFinishes({ d, edit }: { d: Design; edit: Change }) {
  const base = d.base !== 'none'
  const active =
    (d.letterTexture && d.letterTexture !== 'smooth') ||
    (d.supports && d.postTexture && d.postTexture !== 'smooth') ||
    (base && ((d.texture && d.texture !== 'smooth') || (d.topTexture && d.topTexture !== 'smooth')))
  function row(
    field: 'texture' | 'topTexture' | 'postTexture' | 'letterTexture',
    label: string,
    options: Record<string, string>,
  ) {
    return (
      <div className="finish">
        <div>{label}</div>
        <div role="group" aria-label={label}>
          {Object.entries(options).map(([v, text]) => (
            <button
              key={v}
              aria-pressed={(d[field] ?? 'smooth') === v}
              onClick={() => edit({ [field]: v })}
            >
              <span className={v} />
              {text}
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <section className="surfaceFinishes">
      <h2>
        <Layers />
        Textures
      </h2>
      {row('letterTexture', 'Letters', ridges)}
      {base && row('topTexture', 'Base top', grooves)}
      {base && row('texture', 'Rim texture', textures)}
      {d.supports && row('postTexture', 'Round posts', ridges)}
      {active && (
        <>
          <div className="dimensions">
            <Slider
              label="Repeat"
              min={3}
              max={10}
              step={0.2}
              value={d.pitch ?? 3.6}
              change={(pitch) => edit({ pitch }, 'pitch')}
            />
            <Slider
              label="Relief"
              min={0.15}
              max={0.65}
              step={0.05}
              value={d.relief ?? 0.6}
              change={(relief) => edit({ relief }, 'relief')}
            />
          </div>
          <p className="anchorInfo">
            Repeat sets the distance between details. Relief sets their depth, limited to 0.2 mm on top
            and adjusted to fit small surfaces. Check both readings.
          </p>
        </>
      )}
      {base && (
        <div className="line supportStyle">
          Cuts &amp; engraving
          <div className="line supportLink">
            {d.accentColor && (
              <button className="textAction" onClick={() => edit({ accentColor: undefined })}>
                Match base
              </button>
            )}
            <Swatch
              label="Cut color"
              value={d.accentColor ?? d.colors[2]}
              change={(accentColor) => edit({ accentColor }, 'accentColor')}
            />
          </div>
        </div>
      )}
    </section>
  )
}

export function Editor({
  d,
  edit,
  help,
  browseFonts,
  model,
  compare,
  busy,
  align,
  labelIndex,
  selectLabel,
}: LabelSelection & {
  align: (surface: Engraving['surface']) => void
  model?: Model
  busy: boolean
  compare: () => void
  d: Design
  edit: ReturnType<typeof useHistory>['edit']
  help: () => void
  browseFonts: () => void
}) {
  const matches = model?.layouts[d.distribution].matches ?? []
  const types = matches.map(({ id }) => d.overrides[id] ?? d.supportType)
  const customized = matches.filter(({ id }) => d.overrides[id]).length
  const swatch = (i: number) => (
    <Swatch
      label={['Front', 'Side', 'Base'][i] + ' color'}
      value={d.colors[i]}
      change={(v) => {
        const colors: Colors = [...d.colors]
        colors[i] = v
        edit({ colors }, 'color' + i)
      }}
    />
  )
  return (
    <aside>
      <section>
        <div className="line sectionTitle">
          <h2>
            <Type />
            Words
          </h2>
          <IconButton
            title="Swap words and colors"
            onClick={() =>
              edit({ front: d.side, side: d.front, colors: [d.colors[1], d.colors[0], d.colors[2]] })
            }
          >
            <ArrowDownUp size={17} />
          </IconButton>
        </div>
        {(['front', 'side'] as const).map((field, i) => (
          <div className="field" key={field}>
            <label htmlFor={field}>{i ? 'Side word' : 'Front word'}</label>
            <div className="textbox">
              <input
                id={field}
                autoComplete="off"
                placeholder="Enter a word"
                spellCheck={false}
                value={d[field]}
                maxLength={maxLength}
                onChange={(e) => edit({ [field]: clean(e.target.value) }, field)}
              />
              <Symbols id={field} insert={(value) => edit({ [field]: clean(value) }, field)} />
              {swatch(i)}
            </div>
          </div>
        ))}
        <div className="field">
          <label htmlFor="typeface">Typeface</label>
          <button
            type="button"
            className="select"
            id="typeface"
            aria-haspopup="dialog"
            onClick={browseFonts}
          >
            <span>{fontName(d.font)}</span>
            <ChevronDown size={16} />
          </button>
        </div>
        <div className="themes" role="group" aria-label="Color palettes">
          {Object.entries(schemes).map(([name, colors]) => (
            <button
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={colors.every((c, i) => d.colors[i] === c)}
              onClick={() => edit({ colors })}
            >
              {colors.map((c) => (
                <i key={c} style={{ background: c }} />
              ))}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2>
          <SlidersHorizontal />
          Letter layout
        </h2>
        <div className="dimensions">
          <Slider
            label="Letter height"
            min={12}
            max={60}
            value={d.height}
            change={(height) => edit({ height }, 'height')}
          />
          <Slider
            label="Spacing"
            min={0.5}
            max={12}
            step={0.5}
            value={d.spacing}
            change={(spacing) => edit({ spacing }, 'spacing')}
          />
        </div>
        <div className="line support">
          Distribution
          <button
            type="button"
            className="choice"
            aria-label="Compare distributions"
            aria-haspopup="dialog"
            disabled={!model || busy}
            onClick={compare}
          >
            {distributions[d.distribution][0]}
            <ChevronDown size={14} />
          </button>
        </div>
      </section>
      <section>
        <div className="line">
          <h2>
            <Columns3 />
            Letter supports
            <IconButton title="How letter supports work" onClick={help}>
              <Info size={15} />
            </IconButton>
          </h2>
          <button
            role="switch"
            aria-label="Letter supports"
            aria-checked={d.supports}
            onClick={() => edit({ supports: !d.supports })}
          >
            <span />
          </button>
        </div>
        {d.supports && (
          <div className="anchors">
            <label className="line">
              Placement
              <select
                aria-label="Default support"
                value={d.supportType}
                onChange={(e) => edit({ supportType: e.target.value as Support })}
              >
                {methods}
              </select>
            </label>
            <div className="dimensions">
              <Slider
                label="Lift"
                min={0}
                max={10}
                step={0.5}
                value={d.lift}
                change={(lift) => edit({ lift }, 'lift')}
              />
              <Slider
                label="Post diameter"
                min={1}
                max={5}
                step={0.2}
                value={d.autoDiameter ? autoDiameter(d.height) : d.diameter}
                change={(diameter) => edit({ diameter, autoDiameter: false }, 'diameter')}
              />
            </div>
            <div className="line supportStyle">
              <label>
                <input
                  type="checkbox"
                  checked={!!d.autoDiameter}
                  onChange={(e) =>
                    edit({
                      autoDiameter: e.target.checked,
                      diameter: d.autoDiameter ? autoDiameter(d.height) : d.diameter,
                    })
                  }
                />
                Size to each letter
              </label>
            </div>
            <div className="line supportStyle">
              <span>Support color</span>
              <div className="line supportLink">
                {d.supportColor && (
                  <button className="textAction" onClick={() => edit({ supportColor: undefined })}>
                    Match base
                  </button>
                )}
                <Swatch
                  label="Support color"
                  value={d.supportColor ?? d.colors[2]}
                  change={(supportColor) => edit({ supportColor }, 'supportColor')}
                />
              </div>
            </div>
            <p className="anchorInfo">
              {d.lift === 0 && d.supportType === 'auto'
                ? 'Zero lift keeps letters seated. Auto adds permanent posts where strokes start in midair. '
                : ''}
              {customized
                ? customized + (customized === 1 ? ' pair has' : ' pairs have') + ' custom supports.'
                : d.lift === 0 && d.supportType === 'auto'
                  ? ''
                  : 'Supports stay in the print.'}{' '}
              Click a letter to change its support.
            </p>
            {d.lift > 0 && types.includes('none') && types.some((t) => t !== 'none') && (
              <p className="anchorInfo warning">
                Pairs without supports sit lower. Check both readings in 2D.
              </p>
            )}
          </div>
        )}
      </section>
      <section>
        <h2>
          <Layers />
          Base
        </h2>
        <div className="bases">
          {baseTypes.map((type) => (
            <button key={type} aria-pressed={d.base === type} onClick={() => edit({ base: type })}>
              <BaseIcon type={type} />
              {type[0].toUpperCase() + type.slice(1)}
            </button>
          ))}
        </div>
        {d.base !== 'none' && (
          <Slider
            label="Thickness"
            min={2}
            max={14}
            step={0.5}
            value={d.thickness}
            change={(thickness) => edit({ thickness }, 'thickness')}
          />
        )}
        {d.base !== 'none' && (
          <Slider
            label="Base margin"
            min={0}
            max={30}
            step={0.5}
            value={d.padding}
            change={(padding) => edit({ padding }, 'padding')}
          />
        )}
        {d.base !== 'none' && <div className="line baseColor">Base color {swatch(2)}</div>}
      </section>
      <SurfaceFinishes d={d} edit={edit} />
      {d.base !== 'none' && (
        <Engrave
          labelIndex={labelIndex}
          selectLabel={selectLabel}
          d={d}
          model={model}
          edit={edit}
          align={align}
        />
      )}
    </aside>
  )
}
