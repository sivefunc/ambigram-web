import type { Cut } from './cutaway'
import type { Drop } from './drag'
import { LayersPanel } from './layers'
import {
  useCallback,
  useImperativeHandle,
  type Ref,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  Box,
  Check,
  ChevronDown,
  CircleHelp,
  Download,
  FileUp,
  Grid3X3,
  Hand,
  Maximize,
  Minimize,
  Minus,
  Pause,
  PenLine,
  Play,
  Plus,
  Redo2,
  Scan,
  TriangleAlert,
  Undo2,
  X,
  PanelsTopLeft,
  Rotate3D,
  Move3d,
  Ruler,
  Layers,
  LoaderCircle,
} from 'lucide-react'
import { plainLetter, labelsOf, withLabels, geometry, type Design, type Model } from './model'
import { createScene, type Pose, type Command } from './scene'
import { defaults, saveProject, type ViewSettings } from './project'
import { ProjectFiles } from './projectFiles'
import { Compare, Inspection, risk } from './inspection'
import { PairEdits, Editor, IconButton, useHistory } from './editor'
import { download, formats, type Format } from './export'
import WorkerFactory from './geometry.worker?worker'
import logo from './mark.svg?inline'
import { TypefacePicker } from './typefaces'
import { faceKey } from './fontCatalog'
import { fontUrl, remember } from './fontFiles'
import './style.css'

function useModel(d: Design) {
  const key = JSON.stringify(geometry(d))
  const [attempt, retry] = useState(0)
  const worker = useRef<Worker | null>(null)
  const [result, set] = useState<{ key: string; model?: Model; error?: string }>({ key: '' })
  useEffect(() => {
    const w = (worker.current = new WorkerFactory())
    w.onerror = () =>
      set({ key: 'failed', error: 'The geometry worker could not start. Reload to try again.' })
    return () => w.terminate()
  }, [])
  const empty = !d.front.trim() || !d.side.trim()
  const pace = useRef({ edited: -Infinity, build: 0 })
  useEffect(() => {
    const w = worker.current
    if (empty || !w) return
    let stale = false
    // Build a single edit at once, such as a dropped letter. Wait for a pause while typing or
    // sliding, and whenever an extra build would cost more than the wait.
    const now = performance.now()
    const wait = now - pace.current.edited > 250 && pace.current.build < 75 ? 0 : 75
    pace.current.edited = now
    const id = setTimeout(async () => {
      try {
        const shape = JSON.parse(key)
        const url = await fontUrl(shape.font)
        if (stale) return
        const sent = performance.now()
        w.onmessage = (e) => {
          if (stale || e.data.key !== key || 'scan' in e.data || 'section' in e.data) return
          pace.current.build = performance.now() - sent
          if (e.data.model) remember(shape.font, url)
          set(e.data)
        }
        w.postMessage({ key, shape, url })
      } catch (e) {
        if (!stale) set({ key, error: e instanceof Error ? e.message : String(e) })
      }
    }, wait)
    return () => {
      stale = true
      clearTimeout(id)
    }
  }, [key, empty, attempt])
  const error = empty
    ? 'Enter both words using letters, numbers or symbols.'
    : result.key === key || result.key === 'failed'
      ? result.error
      : undefined
  return {
    worker: worker.current,
    model: result.model,
    error,
    busy: !error && key !== result.key,
    reload: () => {
      set({ key: '' })
      retry((n) => n + 1)
    },
  }
}
function Diagram({ i, m, d }: { i: number; m: Model; d: Design }) {
  const w = m.size[i],
    h = m.size[2]
  const pad = 0.25
  return (
    <svg
      className="diagram"
      viewBox={[-w / 2 - pad, -h - pad, w + 2 * pad, h + pad].join(' ')}
      aria-label={(i ? 'Side' : 'Front') + ' projection'}
    >
      <defs>
        <linearGradient id={'paint' + i} x1="0" x2="0" y1="0" y2="1">
          <stop offset={1 - (d.base === 'none' ? 0 : d.thickness) / h} stopColor={d.colors[i]} />
          <stop offset={1 - (d.base === 'none' ? 0 : d.thickness) / h} stopColor={d.colors[2]} />
        </linearGradient>
      </defs>
      <path
        d={m.views[i]}
        fill={'url(#paint' + i + ')'}
        fillRule="evenodd"
        stroke="rgba(0,0,0,.08)"
        strokeWidth={0.08}
      />
    </svg>
  )
}
function Axes() {
  return (
    <svg className="axes" width="92" height="92" viewBox="-46 -46 92 92" aria-hidden>
      {['X', 'Y', 'Z'].map((a, i) => (
        <g data-axis="" key={a} color={['#e66558', '#48a77a', '#547fe3'][i]}>
          <line stroke="currentColor" strokeWidth="1.6" />
          <g>
            <circle r="8" fill="currentColor" />
            <text textAnchor="middle" y="3.3" fontSize="9" fontWeight="700" fill="white">
              {a}
            </text>
          </g>
        </g>
      ))}
      <circle r="3" fill="#848995" />
    </svg>
  )
}
function Workspace({
  m,
  d,
  busy,
  error,
  wide,
  expand,
  inspect,
  view,
  viewRef,
  activeId,
  onPick,
  layers,
  commandRef,
  edit,
  worker,
  step,
  setStep,
  post,
  cutMode,
  changePair,
  labelIndex,
  selectLabel,
}: {
  labelIndex: number
  selectLabel: (i: number) => void
  edit: ReturnType<typeof useHistory>['edit']
  worker: Worker | null
  step: number
  setStep: (step: number) => void
  post: number
  changePair: (index: number) => void
  cutMode: boolean
  activeId: string | null
  onPick: (id: string | null, post?: number) => void
  layers: () => void
  commandRef: Ref<(cmd: Command) => void>
  view: ViewSettings
  viewRef: Ref<() => ViewSettings>
  inspect: () => void
  m?: Model
  d: Design
  busy: boolean
  error?: string
  wide: boolean
  expand: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof createScene> | null>(null)
  const [grid, toggleGrid] = useState(true),
    [flat, toggleFlat] = useState(false)
  const [pan, setPan] = useState(false)
  const [cropped, setCropped] = useState(false)
  const [pose, setPose] = useState<Pose>('home'),
    [gpu, setGpu] = useState(true)
  const panel = !flat && activeId !== null && m?.pairIds.includes(activeId)
  const renderCut = useCallback((cut: Cut | null) => scene.current?.inspect(cut), [])
  const handlers = useRef({ onPick, place, selectLabel })
  handlers.current = { onPick, place, selectLabel }
  function place({ id, x, y, label = 0, scale }: Drop) {
    if (id === null) {
      const labels = labelsOf(d)
      const mark = labels[label]
      selectLabel(label)
      if (mark && (x !== mark.x || y !== mark.y)) {
        labels[label] = { ...mark, x, y, free: true }
        edit(withLabels(labels))
      }
    } else {
      const letter = d.letters[id] ?? plainLetter
      if (x !== letter.x || y !== letter.y || (scale !== undefined && scale !== letter.scale))
        edit({ letters: { ...d.letters, [id]: { ...letter, x, y, scale: scale ?? letter.scale } } })
    }
    if (activeId) onPick(id)
  }
  useImperativeHandle(
    viewRef,
    () => () => ({
      ...view,
      ...scene.current?.cameraSettings(),
      mode: flat ? ('2D' as const) : ('3D' as const),
      grid,
    }),
    [view, flat, grid],
  )
  useImperativeHandle(
    commandRef,
    () => (cmd) => {
      toggleFlat(false)
      setPan(false)
      act(cmd)
    },
    [],
  )
  function act(cmd: Command) {
    scene.current?.command(cmd)
  }
  useEffect(() => {
    try {
      scene.current = createScene(
        canvas.current!,
        setPose,
        setCropped,
        (id, i) => handlers.current.onPick(id, i),
        (drop) => handlers.current.place(drop),
        (index) => handlers.current.selectLabel(index),
      )
    } catch (e) {
      console.error(e)
      setGpu(false)
      toggleFlat(true)
    }
    return () => scene.current?.dispose()
  }, [])
  useEffect(() => {
    toggleFlat(view.mode === '2D' || !scene.current)
    toggleGrid(view.grid)
    scene.current?.restore(view)
  }, [view])
  useEffect(() => {
    if (m) scene.current?.update(m, d)
  }, [m])
  useEffect(() => {
    scene.current?.color(d)
  }, [d.colors, d.letters, d.supportColor])
  useEffect(() => {
    scene.current?.configure(d, !busy && !error && !cutMode)
  }, [d, busy, error, cutMode])
  useEffect(() => {
    scene.current?.setLabel(labelIndex)
  }, [labelIndex])
  useEffect(() => {
    scene.current?.setPan(pan)
  }, [pan])
  useEffect(() => {
    scene.current?.select(activeId)
  }, [activeId])
  useEffect(() => {
    scene.current?.setGrid(grid)
  }, [grid])
  return (
    <main className={flat ? 'flat' : panel ? 'hasInspector' + (cutMode ? ' cutting' : '') : ''}>
      <div className="viewport" hidden={flat || !!error}>
        <canvas
          ref={canvas}
          aria-label="Ambigram 3D preview. Drag letters or engraving to move them. Drag empty space to orbit. Shift-drag to pan."
        />
        <div className="resizeFrame" aria-hidden="true" hidden>
          <i />
          <i />
          <i />
          <i />
        </div>
        <Axes />
      </div>
      <div className="topTools">
        <div className="tabs pop">
          <button disabled={!gpu} aria-pressed={!flat} onClick={() => toggleFlat(false)}>
            <Box />
            3D View
          </button>
          <button
            aria-pressed={flat}
            onClick={() => {
              act('stop')
              onPick(null)
              toggleFlat(true)
            }}
          >
            <PanelsTopLeft />
            2D View
          </button>
        </div>
        <div className="tools pop">
          {!panel && (
            <button
              className="layerTool"
              title="Inspect print layers and joints"
              aria-label="Layers"
              onClick={layers}
              disabled={!gpu || !m || busy || !!error}
            >
              <Layers size={16} />
              <span>Layers</span>
            </button>
          )}
          {!flat && (
            <button
              className={'icon ' + (pan ? 'active' : '')}
              aria-label="Pan"
              title="Pan · Shift-drag or drag with two fingers"
              aria-pressed={pan}
              onClick={() => setPan(!pan)}
            >
              <Hand size={17} />
            </button>
          )}
          {!flat && (
            <IconButton title="Toggle grid" active={grid} onClick={() => toggleGrid(!grid)}>
              <Grid3X3 />
            </IconButton>
          )}
          <IconButton title={wide ? 'Exit focus mode' : 'Focus mode'} onClick={expand}>
            {wide ? <Minimize /> : <Maximize />}
          </IconButton>
        </div>
      </div>
      {!gpu && <div className="gpu">3D view requires WebGL 2. You can still edit and export.</div>}
      {error ? (
        <div className="centerMsg">
          <TriangleAlert />
          {error}
        </div>
      ) : !m ? (
        <div className="centerMsg">
          <LoaderCircle className="spin" />
          Building model…
        </div>
      ) : (
        <>
          {!flat && (
            <>
              {cropped && (
                <button
                  className="fitModel pop"
                  title="Fit the entire model without changing the angle"
                  onClick={() => act('fit')}
                >
                  <Scan size={15} />
                  Fit model
                </button>
              )}
              <div className="zoom pop">
                <IconButton title="Zoom in" onClick={() => act('in')}>
                  <Plus />
                </IconButton>
                <IconButton title="Zoom out" onClick={() => act('out')}>
                  <Minus />
                </IconButton>
                <div className="divide" />
                <IconButton title="Reset view" onClick={() => act('home')}>
                  <Scan />
                </IconButton>
              </div>
              <div className="orbit">
                <button className="pop turn" onClick={() => act(pose === 'turn' ? 'stop' : 'turn')}>
                  {pose === 'turn' ? (
                    <Pause size={15} fill="currentColor" />
                  ) : (
                    <Play size={14} fill="currentColor" />
                  )}
                  {pose === 'turn' ? 'Pause' : 'Auto-rotate'}
                </button>
                {pose === 'side' || pose === 'front' || pose === 'top' ? (
                  <button className="pop turn" onClick={() => act('home')}>
                    <Rotate3D size={16} />
                    Return to 3D
                  </button>
                ) : null}
              </div>
            </>
          )}
          <div className="views">
            {['Front', 'Side'].map((s, i) => (
              <button
                className={'projection pop ' + (!flat && pose === s.toLowerCase() ? 'selected' : '')}
                key={s}
                disabled={!gpu}
                aria-label={s + ' view'}
                title={'Look from the ' + s.toLowerCase()}
                onClick={() => {
                  toggleFlat(false)
                  act(pose === s.toLowerCase() && !flat ? 'home' : i ? 'side' : 'front')
                }}
              >
                <span className="cap">
                  <i style={{ background: d.colors[i] }} />
                  {s} view
                  <ArrowUpRight size={15} />
                </span>
                <Diagram d={d} m={m} i={i} />
                {flat && (
                  <span className="dim">
                    {m.size[i].toFixed(1)} × {m.size[2].toFixed(1)} mm
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="status">
            <span>
              <Ruler size={15} />
              {m.size.map((x) => +x.toFixed(1)).join(' × ')} mm
            </span>
            <button
              className={'inspectButton ' + (risk(m) ? 'warn' : '')}
              disabled={busy || !!error}
              onClick={inspect}
              aria-label="Print checks"
              title="Print checks"
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={14} />
                  Updating
                </>
              ) : m.floating ? (
                <>
                  <TriangleAlert size={14} />
                  {m.floating} floating · enable supports
                </>
              ) : m.parts > 1 ? (
                <>
                  <Layers size={14} />
                  {m.parts} separate parts
                </>
              ) : (
                <>
                  {risk(m) ? <TriangleAlert size={14} /> : <i />}
                  Print checks
                </>
              )}
              <ArrowUpRight size={13} />
            </button>
          </div>
        </>
      )}
      {panel && m && !error && (
        <div className="pairInspector pop" role="region" aria-label="Letter inspector">
          <div className="line inspectHead">
            <select
              aria-label="Inspect letter pair"
              value={activeId ?? ''}
              onChange={(e) =>
                cutMode ? changePair(m.pairIds.indexOf(e.target.value)) : onPick(e.target.value)
              }
            >
              {m.layouts[d.distribution].matches.map((item, i) => (
                <option key={item.id} value={item.id}>
                  Pair {i + 1} · {item.front} × {item.side}
                </option>
              ))}
            </select>
            <IconButton title="Close inspector" onClick={() => onPick(null)}>
              <X size={16} />
            </IconButton>
          </div>
          <div className="surfaces">
            <button aria-pressed={!cutMode} onClick={() => onPick(activeId)}>
              <PenLine size={14} />
              Edit
            </button>
            <button aria-pressed={cutMode} onClick={layers} disabled={busy}>
              <Layers size={15} />
              3D layers
            </button>
          </div>
          {cutMode && worker && !busy ? (
            <LayersPanel
              key={activeId}
              worker={worker}
              d={d}
              model={m}
              pair={m.pairIds.indexOf(activeId)}
              post={post}
              step={step}
              setStep={setStep}
              render={renderCut}
            />
          ) : cutMode ? (
            <p>Updating layers…</p>
          ) : (
            <PairEdits id={activeId} d={d} edit={edit} model={m} />
          )}
          {!cutMode && (
            <button className="secondary finishEdit" onClick={() => onPick(null)}>
              Done
            </button>
          )}
        </div>
      )}
    </main>
  )
}
function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    if (window.matchMedia('(pointer: fine)').matches)
      modal.querySelector<HTMLInputElement>('input[type=search]')?.focus()
    return () => modal.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="dialogBody">
        <div className="line">
          <h2>{title}</h2>
          <IconButton title="Close" onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function App() {
  const { d, project, changeProject, importProject, edit, canUndo, canRedo, move } = useHistory()
  const viewRef = useRef<() => ViewSettings>(null)
  const currentView = () => viewRef.current?.() ?? project.view
  const saveJSON = () => saveProject({ ...project, view: currentView() })
  const { model, error, busy, reload, worker } = useModel(d)
  const [activeLabel, selectLabel] = useState(0)
  const labelIndex = Math.min(activeLabel, d.labels?.length ?? 0)
  const [activeId, pickPair] = useState<string | null>(null)
  const [cutMode, cut] = useState(false)
  const [post, setPost] = useState(-1)
  const commandRef = useRef<(cmd: Command) => void>(null)
  function pick(id: string | null, index = -1) {
    pickPair(id)
    setPost(index)
    cut(index >= 0)
  }
  function inspectLayers(index: number) {
    if (!model) return
    pickPair(model.pairIds[index])
    setPost(-1)
    cut(true)
    commandRef.current?.('stop')
  }
  useEffect(() => {
    pick(null)
  }, [d.front, d.side, d.distribution, project.view])
  const [modal, show] = useState<'help' | 'export' | 'fonts' | 'compare' | 'print' | 'files' | null>(
      null,
    ),
    [wide, setWide] = useState(false)
  const [format, pickFormat] = useState<Format | 'json'>('3mf')
  const [draft, rename] = useState<string>()
  const name = project.name
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal) {
        if (activeId) pick(null)
        else setWide(false)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal, activeId])
  function saveName() {
    changeProject({ name: draft?.trim() || 'Untitled design' })
    rename(undefined)
  }
  return (
    <div className={'app ' + (wide ? 'wide' : '')}>
      <header>
        <a className="brand" href={import.meta.env.MODE === 'offline' ? undefined : '/'}>
          <img src={logo} width="34" height="34" alt="" />
          Ambigram
        </a>
        <div className="project">
          {draft !== undefined ? (
            <input
              aria-label="Design name"
              value={draft}
              onChange={(e) => rename(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveName()
              }}
              autoFocus
              onFocus={(e) => e.target.select()}
              maxLength={50}
            />
          ) : (
            <button onClick={() => rename(name)} title="Rename design">
              <span>{name}</span>
              <PenLine size={14} />
            </button>
          )}
        </div>
        <div className="actions">
          <IconButton title="Undo" disabled={!canUndo} onClick={() => move(true)}>
            <Undo2 />
          </IconButton>
          <IconButton title="Redo" disabled={!canRedo} onClick={() => move(false)}>
            <Redo2 />
          </IconButton>
          <div className="divide" />
          <button
            type="button"
            className="importProject"
            aria-label="Import JSON"
            title="Import JSON"
            onClick={() => show('files')}
          >
            <FileUp size={17} />
            <span>Import</span>
          </button>
          <IconButton title="Help" onClick={() => show('help')}>
            <CircleHelp size={20} />
          </IconButton>
          <button
            className="primary"
            disabled={!model || busy || !!error}
            onClick={() => show('export')}
          >
            <Download size={17} />
            Export
            <ChevronDown size={15} />
          </button>
        </div>
      </header>
      <Editor
        labelIndex={labelIndex}
        selectLabel={selectLabel}
        align={(surface) => {
          pick(null)
          commandRef.current?.(surface)
        }}
        busy={busy}
        model={error ? undefined : model}
        compare={() => show('compare')}
        d={d}
        edit={edit}
        help={() => show('help')}
        browseFonts={() => show('fonts')}
      />
      <Workspace
        labelIndex={labelIndex}
        selectLabel={selectLabel}
        activeId={activeId}
        onPick={pick}
        changePair={inspectLayers}
        cutMode={cutMode}
        post={post}
        edit={edit}
        worker={worker}
        step={project.print.layerHeight}
        setStep={(layerHeight) => changeProject({ print: { ...project.print, layerHeight } })}
        commandRef={commandRef}
        layers={() => inspectLayers(Math.max(0, model?.pairIds.indexOf(activeId ?? '') ?? 0))}
        view={project.view}
        viewRef={viewRef}
        inspect={() => show('print')}
        m={model}
        d={d}
        error={error}
        busy={busy}
        wide={wide}
        expand={() => setWide(!wide)}
      />
      {modal === 'files' && (
        <Dialog title="Import project" close={() => show(null)}>
          <ProjectFiles
            open={(file) => {
              importProject(file, currentView())
              show(null)
            }}
            save={saveJSON}
          />
        </Dialog>
      )}
      {modal === 'compare' && model && (
        <Dialog title="Letter distribution" close={() => show(null)}>
          <Compare
            model={model}
            d={d}
            choose={(distribution) => {
              if (distribution !== d.distribution) edit({ distribution })
              show(null)
            }}
          />
        </Dialog>
      )}
      {modal === 'print' && model && worker && (
        <Dialog title="Print checks" close={() => show(null)}>
          <Inspection
            model={model}
            d={d}
            worker={worker}
            profile={project.print}
            change={(print) => changeProject({ print })}
          />
        </Dialog>
      )}
      {modal === 'fonts' && (
        <Dialog title="Choose a typeface" close={() => show(null)}>
          <TypefacePicker
            design={d}
            choose={(font) => {
              if (faceKey(font) !== faceKey(d.font)) edit({ font })
              else if (error) reload()
              show(null)
            }}
          />
        </Dialog>
      )}
      {modal === 'help' && (
        <Dialog title="Ambigram guide" close={() => show(null)}>
          <h3>Two words, one object</h3>
          <p>
            Enter up to 12 characters per view using A–Z, 0–9, spaces and six printable symbols from the
            smile menu. Each word has its own even gaps. Longer words share letters with the shorter word
            along the other axis.
          </p>
          <h3>
            <Move3d />
            Inspect the shape
          </h3>
          <p>
            Drag a letter or engraving to move it. Drag empty space to orbit. Use Pan, Shift-drag,
            right-drag or two fingers to move the view. Scroll or pinch to zoom. Click a letter to move,
            scale or recolor its pair. Drag any corner to resize it. Select a view card to look straight
            at that word. Reset view returns to the starting angle. 2D shows both projected silhouettes.
          </p>
          <h3>
            <Layers />
            Letter supports
          </h3>
          <p>
            At zero lift the letters sit directly on the base. Auto still anchors detached pieces and
            raised strokes. Automatic post sizing follows each scaled letter height. Set placement for
            the design, then click a letter and use Edit to override it. Auto supports low feet and
            branches that begin in midair. Feet only skips the extra branch posts. Center aims for the
            middle, even under a crossbar. Left and right target the front corners. Each detached piece
            gets its own anchor. No support seats that pair directly on the base or bed, which changes
            its baseline. Recheck both views. Changing either word clears individual overrides.
          </p>
          <p>
            Click a post or choose 3D layers in the letter inspector. Drag to orbit and scrub from the
            bed up to measure where each permanent post joins its letter. Print checks estimates balance
            and flags fragile features. Review the sliced model for removable supports and fit on your
            printer.
          </p>
          <p>Changes save in this browser. Undo and redo work with Ctrl or ⌘ Z and Shift Z.</p>
          <button
            className="secondary"
            onClick={() => {
              edit({
                ...defaults.design,
                labels: [],
                supportColor: undefined,
                texture: undefined,
                letterTexture: undefined,
                postTexture: undefined,
                topTexture: undefined,
                accentColor: undefined,
                pitch: undefined,
                relief: undefined,
              })
              show(null)
            }}
          >
            Restore example
          </button>
        </Dialog>
      )}
      {modal === 'export' && model && (
        <Dialog title="Export design" close={() => show(null)}>
          <p className="spec">
            {model.size.map((x) => +x.toFixed(1)).join(' × ')} mm ·{' '}
            {(model.indices.length / 3).toLocaleString()} triangles
          </p>
          <div className="formats">
            {(Object.keys(formats) as Format[]).map((k) => (
              <button key={k} aria-pressed={format === k} onClick={() => pickFormat(k)}>
                <span>
                  <b>{formats[k][0]}</b>
                  <small>{formats[k][1]}</small>
                </span>
                {format === k && <Check size={18} />}
              </button>
            ))}
            <button aria-pressed={format === 'json'} onClick={() => pickFormat('json')}>
              <span>
                <b>Project JSON</b>
                <small>Reopen or share editable settings</small>
              </span>
              {format === 'json' && <Check size={18} />}
            </button>
          </div>
          {format !== 'json' && format !== 'svg' && (
            <button
              className={'secondary ' + (risk(model) ? 'warning' : '')}
              onClick={() => show('print')}
            >
              {risk(model) ? <TriangleAlert size={16} /> : <Check size={16} />}{' '}
              {model.print.overhang > 1 ? 'Review overhangs & print checks' : 'Print checks'}
            </button>
          )}
          {format !== 'json' && format !== 'svg' && model.parts > 1 && (
            <p className="warning">
              {model.floating
                ? 'Floating geometry. Enable letter supports before printing.'
                : 'Separate pieces. Choose a base for a single connected print.'}
            </p>
          )}
          <p>
            {format === 'json'
              ? 'Saves words, typeface, colors, geometry, supports, print settings and view. Fonts are referenced by name and weight.'
              : format === 'svg'
                ? 'Includes front and side outlines at actual size, with the selected base.'
                : (format === 'stl'
                    ? 'STL does not include colors. '
                    : 'Colors are assigned to faces. Some slicers ignore them or require filament painting. ') +
                  'Check fit, thin features and overhang supports in your slicer.'}
          </p>
          <button
            className="primary"
            onClick={() => {
              if (format === 'json') saveJSON()
              else download(format, model, d, name)
              show(null)
            }}
          >
            <Download size={17} />
            Download{' '}
            {format === 'json' ? 'JSON' : format === '3mf' ? '3MF' : format === 'stl' ? 'STL' : 'ZIP'}
          </button>
        </Dialog>
      )}
    </div>
  )
}
const icon =
  document.querySelector<HTMLLinkElement>('link[rel="icon"]') ?? document.createElement('link')
icon.rel = 'icon'
icon.href = logo
if (!icon.isConnected) document.head.append(icon)

// Vite can reevaluate this entry when an imported module changes.
const root: ReturnType<typeof createRoot> =
  import.meta.hot?.data.root ?? createRoot(document.getElementById('root')!)
if (import.meta.hot) import.meta.hot.data.root = root
root.render(<App />)
