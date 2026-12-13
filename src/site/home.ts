import { textures } from '../model'
import { featured, samples, finishes } from '../samples'
const get = (id: string) => document.getElementById(id)!
const canvas = document.querySelector('canvas')!
const files = import.meta.glob<string>('./*.mesh', { query: '?url', import: 'default', eager: true })
let current = 0,
  side = false
let preview: Awaited<ReturnType<typeof import('./preview').createPreview>> | undefined
get('guide').onclick = () => document.querySelector('dialog')!.showModal()
function flip(to: boolean) {
  side = to
  const d = samples[current]
  get('fallback').textContent = side ? d.side : d.front
  get('fallback').style.color = d.colors[Number(side)]
  preview?.turn(side)
}
async function load(index: number) {
  current = (index + samples.length) % samples.length
  const design = samples[current]
  for (const [i, id] of ['front', 'side'].entries()) {
    get(id).textContent = i ? design.side : design.front
    get(id).style.color = design.colors[i]
  }
  get('edit').setAttribute('href', '/editor/?example=' + current)
  flip(false)
  try {
    const [module, bytes] = await Promise.all([import('./preview'), asset(current)])
    if (samples[current] !== design) return
    preview ??= module.createPreview(canvas, (value) => {
      side = value
    })
    preview.display(bytes, design.colors)
    get('fallback').hidden = true
  } catch {
    get('fallback').hidden = false
  }
}
get('flip').onclick = () => flip(!side)
get('prev').onclick = () => load(current - 1)
get('next').onclick = () => load(current + 1)
load(featured)

const reveal = new IntersectionObserver((entries) => {
  for (const entry of entries)
    if (entry.isIntersecting) {
      entry.target.classList.add('entered')
      reveal.unobserve(entry.target)
    }
})
document.querySelectorAll('.reveal').forEach((element) => reveal.observe(element))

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
async function asset(index: number) {
  const response = await fetch(files['./' + index + '.mesh'])
  if (!response.ok) throw Error('Preview unavailable')
  return response.arrayBuffer()
}
const range = get('degrees') as HTMLInputElement
const reader = get('turn')
const word = reader.querySelector('strong')!
const motion = matchMedia('(prefers-reduced-motion: reduce)')
if (motion.matches || innerHeight <= 630)
  reader.querySelector('p')!.textContent =
    'Four letters from the front. Six from the side. Drag to see how HOLA becomes MEXICO in a quarter turn.'
let rotation: typeof preview
function position(value: number) {
  range.value = String(value)
  word.textContent = value < 45 ? 'HOLA' : 'MEXICO'
}
function choose(side: boolean) {
  position(side ? 90 : 0)
  rotation?.turn(side)
}
get('hola').onclick = () => choose(false)
get('mexico').onclick = () => choose(true)
range.oninput = () => {
  position(range.valueAsNumber)
  rotation?.scrub(range.valueAsNumber / 90)
}
let scheduled = false
function scrollFrame() {
  scheduled = false
  if (motion.matches || window.innerHeight <= 630) return
  const { top, height } = reader.getBoundingClientRect()
  if (top > window.innerHeight || top + height < 0) return
  const progress = Math.min(1, Math.max(0, -top / Math.max(1, height - window.innerHeight)))
  const degrees = Math.round(progress * 90)
  if (degrees !== range.valueAsNumber) {
    position(degrees)
    rotation?.scrub(progress)
  }
}
function schedule() {
  if (!scheduled) {
    scheduled = true
    requestAnimationFrame(scrollFrame)
  }
}
nearby('turn', async () => {
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  schedule()
  try {
    const [module, bytes] = await Promise.all([import('./preview'), asset(2)])
    rotation = module.createPreview(
      get('rotation') as HTMLCanvasElement,
      (side) => position(side ? 90 : 0),
      'reader',
    )
    rotation.display(bytes, samples[2].colors)
    rotation.scrub(range.valueAsNumber / 90)
    word.hidden = true
  } catch {
    word.hidden = false
  }
})

let closeup: typeof preview
let selected = 0
async function finish(index: number) {
  selected = index
  const file = samples.length + index
  get('finishLink').setAttribute('href', '/editor/?example=' + file)
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)))
  const canvas = get('closeup') as HTMLCanvasElement
  const fallback = canvas.parentElement!.querySelector('strong')!
  try {
    const [module, bytes] = await Promise.all([import('./preview'), asset(file)])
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
