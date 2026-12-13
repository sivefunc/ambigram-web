import { sliceColors, type Cut } from './cutaway'
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Joint, Slice } from './sections'
import { geometry, type Model, type Design } from './model'
import { layerHeights } from './project'

let next = 0
const legend = { base: 'Base', letters: 'Letters', posts: 'Supports', overlap: 'Overlap' }
const mm = (v: number) => Number(v.toFixed(3))
export function LayersPanel({
  worker,
  model,
  d,
  pair,
  step,
  setStep,
  post,
  render,
}: {
  post: number
  render: (cut: Cut | null) => void
  worker: Worker
  model: Model
  d: Design
  pair: number
  step: number
  setStep: (v: number) => void
}) {
  const key = JSON.stringify(geometry(d))
  const [joints, setJoints] = useState<Joint[]>()
  const [base, setBase] = useState<Float32Array>()
  const [index, select] = useState(-1)
  const [z, setZ] = useState(model.size[2] / 2)
  const [close, focus] = useState(true)
  const [ghost, see] = useState(true)
  const [detail, zoom] = useState(false)
  const [result, set] = useState<{ slice?: Slice; section: number }>()
  const [error, fail] = useState('')
  const [pending, wait] = useState(0)
  const joint = joints?.[index]
  const selectedPair = joint?.pair ?? pair
  const whole = !close || selectedPair < 0
  const filter = whole ? -1 : selectedPair
  const count = Math.ceil((model.size[2] - 1e-6) / step)
  const layer = Math.min(count, Math.max(1, Math.floor(z / step) + 1))
  const mid = ((layer - 1) * step + Math.min(layer * step, model.size[2])) / 2
  const contacts = joint
    ? [
        ...(joint.baseBand ? [{ label: 'Base', band: joint.baseBand }] : []),
        ...joint.bands.map((band, i) => ({
          label:
            joint.bands.length === 2
              ? i === 0
                ? 'Lower stroke'
                : 'Upper stroke'
              : joint.bands.length === 1
                ? 'Letter'
                : 'Stroke ' + (i + 1),
          band,
        })),
      ]
    : []
  // A thin seat (e.g. a pad) can fall between layer centers. Only use
  // its exact midpoint for a jump when the regular sample would miss it.
  const atContact = contacts.find(({ band: [a, b] }) => z >= a && z < b)
  const height = atContact && (mid < atContact.band[0] || mid >= atContact.band[1]) ? z : mid
  const localPosts = joints?.map((j, i) => ({ ...j, i })).filter((j) => j.pair === pair) ?? []
  function go(n: number) {
    setZ((n - 0.5) * step)
  }
  function choose(n: number, list = joints) {
    select(n)
    if (n === -1) zoom(false)
    const band = list?.[n]?.bands.at(-1)
    if (band) setZ((band[0] + band[1]) / 2)
  }
  useEffect(() => {
    const section = ++next
    const receive = ({ data }: MessageEvent) => {
      if (data.section !== section) return
      if (data.error) return fail(data.error)
      const list: Joint[] = data.joints
      setBase(data.base)
      setJoints(list)
      const target = list.findIndex((j) => j.pair === pair && j.kind === 'Branch')
      choose(
        post >= 0 && list[post]?.pair === pair
          ? post
          : target >= 0
            ? target
            : list.findIndex((j) => j.pair === pair),
        list,
      )
    }
    worker.addEventListener('message', receive)
    worker.postMessage({ section, key, index: -1, pair })
    return () => worker.removeEventListener('message', receive)
  }, [key, worker, pair, post])
  useEffect(() => {
    if (!joints) return
    const section = ++next
    wait(section)
    const receive = ({ data }: MessageEvent) => {
      if (data.section !== section) return
      if (data.error) fail(data.error)
      else set(data)
    }
    worker.addEventListener('message', receive)
    const frame = requestAnimationFrame(() =>
      worker.postMessage({ key, section, z: height, index, pair: filter }),
    )
    return () => {
      cancelAnimationFrame(frame)
      worker.removeEventListener('message', receive)
    }
  }, [key, index, joints, worker, height, filter])
  const slice = result?.slice,
    current = result?.section === pending
  useEffect(() => {
    if (slice && current) render({ slice, ghost, detail, base })
  }, [slice, current, ghost, detail, render, base])
  useEffect(() => () => render(null), [render])
  if (error) return <p role="alert">{error}</p>
  return (
    <div className="layersPanel">
      <div className="cutOptions">
        <button
          aria-pressed={!whole}
          onClick={() => {
            focus(true)
            zoom(false)
          }}
          disabled={selectedPair < 0}
        >
          Isolate pair
        </button>
        <button
          aria-pressed={whole}
          onClick={() => {
            focus(false)
            zoom(false)
          }}
        >
          Whole model
        </button>
      </div>
      {!!localPosts.length && (
        <label className="line">
          Support
          <select aria-label="Inspect support" value={index} onChange={(e) => choose(+e.target.value)}>
            <option value={-1}>All supports</option>
            {localPosts.map(({ kind, i }) => (
              <option key={i} value={i}>
                {kind === 'Foot' ? 'Foot' : kind === 'Branch' ? 'Inner post' : 'Pad'}
                {localPosts.filter((p) => p.kind === kind).length > 1
                  ? ' ' + localPosts.filter((p) => p.kind === kind && p.i <= i).length
                  : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="line ghostToggle">
        <label>
          <input type="checkbox" checked={ghost} onChange={(e) => see(e.target.checked)} />
          Show above cut
        </label>
        {joint && (
          <button className="textAction" onClick={() => zoom(!detail)}>
            {detail ? (whole ? 'Fit model' : 'Fit pair') : 'Zoom to joint'}
          </button>
        )}
      </div>
      <div className="legend">
        {(Object.keys(legend) as (keyof typeof legend)[]).map((k, i) => (
          <span
            key={k}
            hidden={i === 0 ? d.base === 'none' : i > 1 && !(whole ? joints?.length : localPosts.length)}
          >
            <i style={{ background: sliceColors[i] }} />
            {i === 0 && !whole ? 'Base section' : legend[k]}
          </span>
        ))}
      </div>
      <div className="line">
        <div className="cutHeight">
          <strong>
            Layer {layer} of {count}
          </strong>
          <span>{mm(height)} mm above bed</span>
        </div>
        <label className="cutHeight">
          Layer height
          <select aria-label="Slice height" value={step} onChange={(e) => setStep(+e.target.value)}>
            {layerHeights.map((v) => (
              <option key={v} value={v}>
                {v} mm
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="line scrub">
        <button aria-label="Previous layer" disabled={layer === 1} onClick={() => go(layer - 1)}>
          <ChevronLeft />
        </button>
        <input
          type="range"
          min={1}
          max={count}
          value={layer}
          aria-label="Print layer"
          onChange={(e) => go(+e.target.value)}
          style={{ backgroundSize: ((layer - 1) / (count - 1)) * 100 + '% 100%' }}
        />
        <button aria-label="Next layer" disabled={layer === count} onClick={() => go(layer + 1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="jointStats" aria-busy={!current}>
        {joint && contacts.length > 0 && (
          <>
            <div className="line">
              <strong>Jump to joint</strong>
              <span>Overlap height</span>
            </div>
            {contacts.map(({ label, band: [a, b] }) => (
              <button
                key={label}
                aria-current={height >= a && height < b}
                onClick={() => setZ((a + b) / 2)}
              >
                {label}
                <span>{Number((b - a).toFixed(2))} mm</span>
                <ChevronRight size={14} />
              </button>
            ))}
          </>
        )}
        {joint && !joint.volume && (
          <span className="warning">No overlap with this letter. Review the support.</span>
        )}
        {(whole ? joints?.length : localPosts.length) ? (
          <>
            <div className="line overlapReadout" role="status">
              {current && slice ? (
                slice.area > 0 ? (
                  <>
                    <span>Overlap here</span>
                    <b>{mm(slice.area)} mm²</b>
                  </>
                ) : (
                  'No overlap at this height'
                )
              ) : (
                'Measuring…'
              )}
            </div>
            {joint && (
              <details key={index}>
                <summary>Joint measurements</summary>
                {current && slice && slice.supportArea > 0 && (
                  <div className="line">
                    Support inside solid here{' '}
                    <b>{((100 * slice.area) / slice.supportArea).toFixed(1)}%</b>
                  </div>
                )}
                <div className="line">
                  Letter overlap <b>{mm(joint.volume)} mm³</b>
                </div>
                {!!joint.baseVolume && (
                  <div className="line">
                    Base overlap <b>{mm(joint.baseVolume)} mm³</b>
                  </div>
                )}
                <p>
                  Height measures the vertical extent of each overlap. It can vary across a curved
                  surface. Strength depends on the print.
                </p>
              </details>
            )}
          </>
        ) : (
          <span>No supports here. Scrub through the letter layers.</span>
        )}
      </div>
      {!!(whole ? joints?.length : localPosts.length) && (
        <p>Orange shows where the support and letter or base merge in the export.</p>
      )}
    </div>
  )
}
