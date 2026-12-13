const clamp = (x: number) => Math.min(1, Math.max(0, x))
function ease(f: number) {
  const x = clamp(f)
  return x * x * (3 - 2 * x)
}
const select = (s: string) => document.querySelector<HTMLElement>(s)!
export const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// Reversible scroll choreography. Sample layout once per frame, then update
// transforms. The document remains native-scrollable (including touch and keys).
export function story(turn: (progress: number) => void, build: (progress: number) => void) {
  const hero = select('.hero'),
    reader = select('#turn'),
    studio = select('#studio'),
    detail = select('#detail'),
    walk = select('#walkthrough'),
    print = select('#print')
  const sections = [hero, reader, studio, detail, walk, print]
  let queued = false,
    previous = -1
  function move() {
    queued = false
    const h = innerHeight
    const bounds = sections.map((el) => el.getBoundingClientRect())
    function set(i: number, name: string, v: number) {
      if (bounds[i].bottom < -h * 0.25 || bounds[i].top > h * 1.25) return
      sections[i].style.setProperty(name, v.toFixed(4))
    }
    const enter = (index: number, delay = 0) => ease((1 - bounds[index].top / h - delay) / 0.72)
    const travel = (i: number) => clamp((h - bounds[i].top) / (bounds[i].height + h))
    if (reduced.matches) {
      previous = -1
      build(1)
      return
    }
    set(0, '--exit', clamp(-bounds[0].top / bounds[0].height))
    set(1, '--enter', enter(1))
    const distance = bounds[1].height - h
    const pct = distance > h * 0.55 ? -bounds[1].top / distance : (travel(1) - 0.24) / 0.54
    const progress = ease((pct - 0.06) / 0.87)
    if (progress !== previous) {
      previous = progress
      turn(progress)
    }
    set(2, '--enter', enter(2))
    set(2, '--travel', travel(2))
    for (let i = 0; i < 3; i++) set(2, '--shot' + i, ease((travel(2) - 0.08 - 0.046 * i) * 3.25))
    set(3, '--enter', enter(3, 0.055))
    set(3, '--travel', travel(3))
    set(4, '--enter', enter(4))
    set(4, '--travel', travel(4))
    set(5, '--enter', enter(5))
    set(5, '--travel', travel(5))
    const rise = bounds[5].height - h
    build(innerHeight <= 690 || rise < 1 ? 1 : ease((0.16 * h - bounds[5].top) / (rise + 0.08 * h)))
  }
  function request() {
    if (!queued) {
      queued = true
      requestAnimationFrame(move)
    }
  }
  window.addEventListener('scroll', request, { passive: true })
  window.addEventListener('resize', request)
  reduced.addEventListener('change', request)
  new ResizeObserver(request).observe(document.body)
  move()
}

export function walkthrough() {
  const video = select('#film') as HTMLVideoElement,
    player = select('#player')
  let started = false
  function play() {
    started = true
    video.play().catch(() => {
      player.textContent = 'Play demo'
    })
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.intersectionRatio >= 0.38 && !started && !reduced.matches) play()
      if (!entry.isIntersecting) video.pause()
    },
    { threshold: [0, 0.38] },
  )
  observer.observe(video)
  reduced.addEventListener('change', () => {
    if (reduced.matches) video.pause()
  })
  player.onclick = () => (video.paused ? play() : video.pause())
  video.onclick = () => player.click()
  video.onplay = () => (player.textContent = 'Pause demo')
  video.onpause = () => (player.textContent = video.ended ? 'Replay demo' : 'Play demo')
  video.onended = () => (player.textContent = 'Replay demo')
}
