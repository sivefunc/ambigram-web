import { gunzipSync } from 'fflate'
import { reduced as motion, story, walkthrough } from './story'
import { textures } from '../model'
import { featured, carousel, examples, finishes, namedExamples } from '../samples'
const get = (id: string) => document.getElementById(id)!
const canvas = document.querySelector('canvas')!
const files = import.meta.glob<string>('./*.mesh', { query: '?url', import: 'default', eager: true })
let current = 0,
  side = false
let preview: Awaited<ReturnType<typeof import('./preview').createPreview>> | undefined
get('guide').onclick = () => document.querySelector('dialog')!.showModal()
function flip(to: boolean) {
  side = to
  const d = carousel[current]
  get('fallback').textContent = side ? d.side : d.front
  get('fallback').style.color = d.colors[Number(side)]
  preview?.turn(side)
}
async function load(index: number) {
  current = (index + carousel.length) % carousel.length
  const design = carousel[current]
  for (const [i, id] of ['front', 'side'].entries()) {
    get(id).textContent = i ? design.side : design.front
    get(id).style.color = design.colors[i]
  }
  const key =
    Object.entries(namedExamples).find(([, d]) => d === design)?.[0] ?? examples.indexOf(design)
  get('edit').setAttribute('href', '/editor/?example=' + key)
  side = false
  get('fallback').textContent = design.front
  get('fallback').style.color = design.colors[0]
  try {
    const [module, bytes] = await Promise.all([import('./preview'), asset(design)])
    if (carousel[current] !== design) return
    preview ??= module.createPreview(canvas, (value) => {
      side = value
    })
    preview.display(bytes, design.colors)
    get('fallback').hidden = true
    canvas.hidden = false
  } catch {
    if (carousel[current] !== design) return
    canvas.hidden = true
    get('fallback').hidden = false
  }
}
get('flip').onclick = () => flip(!side)
get('prev').onclick = () => load(current - 1)
get('next').onclick = () => load(current + 1)
load(0)

function nearby(id: string, run: () => void) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect()
        run()
      }
    },
    { rootMargin: '240px' },
  )
  observer.observe(get(id))
}
async function asset(design: typeof featured) {
  const index = examples.indexOf(design)
  const response = await fetch(files['./' + index + '.mesh'])
  if (!response.ok) throw Error('Preview unavailable')
  return gunzipSync(new Uint8Array(await response.arrayBuffer())).slice().buffer
}
const reader = get('turn')
const word = reader.querySelector('strong')!
let rotation: typeof preview
let progress = 0
function position(value: number) {
  progress = value
  const side = value >= 0.5
  word.textContent = side ? featured.side : featured.front
  reader.style.setProperty('--turn', String(value))
  reader.dataset.reading = side ? 'side' : 'front'
  get('otherWord').textContent = 'See ' + (side ? featured.front : featured.side)
}
get('turnButton').onclick = () => {
  const next = progress < 0.5
  position(Number(next))
  rotation?.turn(next)
}
position(0)
let assembly: typeof preview,
  built = 0
function build(value: number) {
  built = value
  if (!assembly) return
  const [layer, total] = assembly.build(value)
  const caption = 'Layer ' + layer + ' / ' + total + ' · 0.2 mm'
  if (get('height').textContent !== caption) get('height').textContent = caption
}
nearby('print', async () => {
  try {
    const [module, bytes] = await Promise.all([import('./preview'), asset(examples[1])])
    assembly = module.createPreview(get('build') as HTMLCanvasElement, () => {}, 'print')
    assembly.display(bytes, examples[1].colors)
    build(built)
    get('height').hidden = false
  } catch {
    get('build').hidden = true
  }
})
story((value) => {
  position(value)
  rotation?.scrub(value)
}, build)
walkthrough()
nearby('turn', async () => {
  try {
    const [module, bytes] = await Promise.all([import('./preview'), asset(featured)])
    rotation = module.createPreview(
      get('rotation') as HTMLCanvasElement,
      (side) => position(Number(side)),
      'reader',
    )
    rotation.display(bytes, featured.colors)
    rotation.scrub(progress)
    word.hidden = true
  } catch {
    word.hidden = false
  }
})

let closeup: typeof preview
let selected = 0
async function finish(index: number) {
  selected = index
  const file = examples.indexOf(finishes[index])
  get('finishLink').setAttribute('href', '/editor/?example=' + file)
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)))
  const canvas = get('closeup') as HTMLCanvasElement
  const fallback = canvas.parentElement!.querySelector('strong')!
  try {
    const [module, bytes] = await Promise.all([import('./preview'), asset(finishes[index])])
    if (index !== selected) return
    closeup ??= module.createPreview(canvas, () => {}, 'detail')
    closeup.display(bytes, [...finishes[index].colors, '#9f815e'])
    fallback.hidden = true
    canvas.hidden = false
    if (!motion.matches)
      canvas.animate(
        [
          { opacity: 0.6, transform: 'scale(1.05)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 420, easing: 'ease-out' },
      )
  } catch {
    if (index !== selected) return
    canvas.hidden = true
    fallback.hidden = false
  }
}
const buttons = finishes.map((d, i) => {
  const button = document.createElement('button')
  button.textContent = textures[d.texture!]
  button.setAttribute('aria-pressed', String(i === 0))
  button.onclick = () => finish(i)
  get('options').append(button)
  return button
})
nearby('detail', () => finish(selected))
