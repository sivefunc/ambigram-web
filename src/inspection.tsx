import { useEffect, useState } from 'react'
import { layerHeights, lineWidths, type Profile } from './project'
import { Check, TriangleAlert } from 'lucide-react'
import {
  geometry,
  distributions,
  type Distribution,
  type Design,
  type Model,
  type LayerReport,
} from './model'

export function Compare({
  model,
  d,
  choose,
}: {
  model: Model
  d: Design
  choose: (key: Distribution) => void
}) {
  const oneToOne = d.front.replaceAll(' ', '').length === d.side.replaceAll(' ', '').length
  return (
    <div className="comparison">
      <p>
        {oneToOne
          ? 'Equal lengths give the same one-to-one pairing in every mode.'
          : 'Read down each tile to see which letters share a position. The gaps in both views stay the same.'}{' '}
        {d.base === 'none'
          ? 'Areas estimate a rectangular base.'
          : 'Areas estimate the padded base before bevels.'}
      </p>
      {(Object.keys(distributions) as Distribution[]).map((key) => {
        const { matches, area } = model.layouts[key]
        const [name, description] = distributions[key]
        const short = d.front.replaceAll(' ', '').length <= d.side.replaceAll(' ', '').length ? 0 : 1
        const groups: { id: string; letters: [string, string]; count: number }[] = []
        for (const { front, side, id } of matches) {
          const index = id.split('-')[short]
          const last = groups.at(-1)
          if (last?.id === index) {
            last.letters[1 - short] += short === 0 ? side : front
            last.count++
          } else groups.push({ id: index, letters: [front, side], count: 1 })
        }
        return (
          <button key={key} aria-pressed={key === d.distribution} onClick={() => choose(key)}>
            <span className="line">
              <strong>
                {name} {key === d.distribution && <Check size={15} />}
              </strong>
              <small>{Math.round(area).toLocaleString()} mm²</small>
            </span>
            <span className="pairDiagram">
              {groups.map(({ id, letters, count }) => (
                <span key={id} style={{ flexGrow: count }}>
                  {letters.map((word, i) => (
                    <b key={i} style={{ color: d.colors[i] }}>
                      {word}
                    </b>
                  ))}
                </span>
              ))}
            </span>
            <small>{description}</small>
          </button>
        )
      })}
    </div>
  )
}
export function risk(model: Model) {
  const { margin, overhang, bedArea } = model.print
  return model.parts > 1 || (margin !== null && margin < 1) || bedArea < 1 || overhang > 1
}
export function Inspection({
  model,
  d,
  worker,
  profile,
  change,
}: {
  model: Model
  d: Design
  worker: Worker
  profile: Profile
  change: (profile: Profile) => void
}) {
  const { layerHeight: step, lineWidth: width } = profile
  const setStep = (layerHeight: number) => change({ ...profile, layerHeight })
  const setWidth = (lineWidth: number) => change({ ...profile, lineWidth })
  const [result, setResult] = useState<{ report?: LayerReport; error?: string }>({})
  useEffect(() => {
    const scan = performance.now()
    const listener = (e: MessageEvent) => {
      if (e.data.scan === scan) setResult(e.data)
    }
    worker.addEventListener('message', listener)
    setResult({})
    worker.postMessage({ scan, step, width, pairs: model.pairBounds, key: JSON.stringify(geometry(d)) })
    return () => worker.removeEventListener('message', listener)
  }, [step, width, worker, d, model])
  const { report, error } = result
  const { margin, bedArea, overhang } = model.print
  const matches = model.layouts[d.distribution].matches
  function where(indices: number[]) {
    if (!indices.length) return ''
    return (
      ' Check ' +
      [...indices]
        .sort((a, b) => a - b)
        .map((i) => 'pair ' + (i + 1) + ' (' + matches[i].front + ' × ' + matches[i].side + ')')
        .join(indices.length === 2 ? ' and ' : ', ') +
      '.'
    )
  }
  const floating = model.anchors.flatMap((a, i) => (a.floating ? [i] : []))
  const balance = bedArea < 1 || margin === null || margin < 1
  const issues =
    Number(model.parts > 1) +
    Number(balance) +
    Number(overhang > 1) +
    Number(!!report?.thin) +
    Number(!!report?.unsupported)
  function location(z: number) {
    return (
      ' First seen on layer ' + (Math.floor(z / step) + 1) + ', ' + z.toFixed(2) + ' mm above the bed.'
    )
  }
  return (
    <div className="inspection">
      <p>{model.size.map((x) => +x.toFixed(1)).join(' × ')} mm · Upright FDM print</p>
      <div className="profile">
        {[
          { title: 'Layer height', value: step, set: setStep, options: layerHeights },
          {
            title: 'Line width',
            value: width,
            set: setWidth,
            options: lineWidths,
          },
        ].map(({ title, value, set, options }) => (
          <label key={title}>
            {title}
            <select value={value} onChange={(e) => set(+e.target.value)}>
              {options.map((x) => (
                <option key={x} value={x}>
                  {x} mm
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {report && (
        <div className={'checkSummary' + (issues ? ' review' : '')}>
          {issues
            ? issues + (issues === 1 ? ' item needs' : ' items need') + ' review in your slicer'
            : 'No issues found in these checks'}
        </div>
      )}
      <Finding
        title="Overhangs"
        warn={overhang > 1}
        text={
          overhang > 1
            ? 'Some undersides may sag even when the letters are connected. Preview the layers in your slicer and add removable supports under wide gaps.'
            : 'No large downward-facing areas were detected.'
        }
        detail={
          overhang.toFixed(1) +
          ' mm² faces down at less than 45° from horizontal. This is a screening threshold. Bridging depends on the printer, material and span.'
        }
      />
      <div aria-live="polite">
        {error ? (
          <p className="warning">{error}</p>
        ) : report ? (
          <>
            <Finding
              title="Thin regions"
              warn={!!report.thin}
              text={
                report.thin
                  ? report.thin +
                    (report.thin === 1 ? ' spot is' : ' spots are') +
                    ' too narrow for a ' +
                    width +
                    ' mm line and may disappear.' +
                    location(report.firstThin!) +
                    where(report.thinPairs) +
                    ' If the preview shows gaps, try a bolder font or widen the affected post.'
                  : 'Each sampled region has room for a ' +
                    width +
                    ' mm line. Fine tips may still be lost.'
              }
              detail={
                report.thin
                  ? 'A spot is counted each time it appears on a layer. Match the line width to your slicer. Changing it here only changes this check.'
                  : undefined
              }
            />
            {report.thinMap && (
              <figure className="layerMap thinMap">
                <svg
                  viewBox={report.thinMap.bounds}
                  role="img"
                  aria-label="First thin layer from above"
                  fillRule="evenodd"
                >
                  <path d={report.thinMap.outline} fill="#b8beca" />
                  <path
                    d={report.thinMap.problem}
                    stroke="#d64a0c"
                    vectorEffect="non-scaling-stroke"
                    strokeWidth="2"
                    fill="#e26723"
                  />
                </svg>
                <figcaption>
                  <span>Layer {Math.floor(report.firstThin! / step) + 1} from above</span>
                  <span>May disappear</span>
                </figcaption>
              </figure>
            )}
            <Finding
              title={'Layer starts · ' + report.layers + ' layers'}
              warn={!!report.unsupported}
              text={
                report.unsupported
                  ? report.unsupported +
                    (report.unsupported === 1 ? ' region starts' : ' regions start') +
                    ' over air.' +
                    location(report.firstUnsupported!) +
                    where(report.unsupportedPairs) +
                    ' Try Auto or add removable slicer supports.'
                  : 'Every new section touches the layer below it or the print bed. Edges can still overhang.'
              }
            />
            {report.map && (
              <figure className="layerMap">
                <svg
                  viewBox={report.map.bounds}
                  role="img"
                  aria-label="First unsupported layer from above"
                  fillRule="evenodd"
                >
                  <path d={report.map.outline} fill="#b8beca" />
                  <path d={report.map.previous} fill="#4162db" />
                  <path d={report.map.problem} fill="#e26723" />
                </svg>
                <figcaption>
                  <span>Previous layer</span>
                  <span>Starts over air</span>
                </figcaption>
              </figure>
            )}
          </>
        ) : (
          <p>Checking layers…</p>
        )}
      </div>
      <Finding
        title="Connectivity"
        warn={model.parts > 1}
        text={
          model.floating
            ? 'Some pieces are floating. Enable Letter supports or choose Auto for the affected pair.' +
              where(floating)
            : model.parts > 1
              ? model.parts + ' loose pieces will print separately. Add a base to join them.'
              : 'All parts join into one solid.'
        }
      />
      <Finding
        title="Bed contact & balance"
        warn={balance}
        text={
          margin === null
            ? 'Check the balance of each piece separately.'
            : margin < 0
              ? 'The model could tip over. Add or widen the base.'
              : balance
                ? 'The model has little contact with the bed or could tip easily. Use a wider base.'
                : 'The estimated center of mass sits inside the footprint.'
        }
        detail={
          bedArea.toFixed(1) +
          ' mm² touches the bed.' +
          (margin === null
            ? ''
            : ' The center of mass is ' +
              Math.abs(margin).toFixed(1) +
              ' mm ' +
              (margin < 0 ? 'outside' : 'inside') +
              ' the tipping edge, assuming uniform density.')
        }
      />
      <small>
        Geometry estimate only. Verify adhesion, strength, infill and support placement in a sliced
        preview before printing.
      </small>
    </div>
  )
}
function Finding({
  title,
  text,
  warn,
  detail,
}: {
  title: string
  text: string
  warn: boolean
  detail?: string
}) {
  if (!warn)
    return (
      <details className="passedCheck">
        <summary>
          <Check size={16} color="#168362" />
          <strong>{title}</strong>
        </summary>
        <p>
          {text} {detail}
        </p>
      </details>
    )
  return (
    <div className="finding">
      <TriangleAlert className="warning" size={16} />
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
        {detail && (
          <details>
            <summary>Details</summary>
            <p>{detail}</p>
          </details>
        )}
      </div>
    </div>
  )
}
