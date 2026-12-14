import type { ViewSettings } from './project'
import { occlusion } from './light'
import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { paint } from './paint'
import { cutaway, type Cut } from './cutaway'
import { inscription, beginMove, target, type Grab, type Drop } from './drag'
import { labelsOf, plainLetter, type Design, type Model } from './model'

export type Command =
  'top' | 'bottom' | 'rim' | 'fit' | 'front' | 'side' | 'home' | 'in' | 'out' | 'turn' | 'stop'
export type Pose = 'top' | 'front' | 'side' | 'home' | 'custom' | 'turn'
const home = [0.36, 0.4]
const tau = Math.PI * 2
const clamp = T.MathUtils.clamp
const up = new T.Vector3(0, 0, 1)

export function createScene(
  canvas: HTMLCanvasElement,
  onPose: (v: Pose) => void,
  onCrop: (v: boolean) => void,
  onPick: (id: string | null, post: number) => void,
  onDrop: (result: Drop) => void,
  onLabel: (index: number) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: false,
  })
  renderer.localClippingEnabled = true
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 5000)
  camera.up.copy(up)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const sky = new T.HemisphereLight(0xfffcf9, 0xcbd1e8, 1.66)
  sky.position.set(0, 0, 1)
  const key = new T.DirectionalLight(0xfffbfa, 1.95)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 12
  const rim = new T.DirectionalLight(0xf1f6ff, 0.83)
  rim.position.set(1, 1, 0.6)
  const fill = new T.DirectionalLight(0xfffaf7, 0.82)
  fill.position.set(0.4, -1, 0)
  scene.add(sky, key, rim, fill)
  const material = new T.MeshStandardMaterial({ roughness: 0.48, metalness: 0, vertexColors: true })
  const ao = occlusion(material)
  const mesh = new T.Mesh(new T.BufferGeometry(), material)
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh)
  const frameElement = canvas.parentElement!.querySelector<HTMLElement>('.resizeFrame')!
  let active: string | null = null,
    labelIndex = 0
  let corners: { x: number; y: number; cursor: string; delta: [number, number] }[] = []
  function select(id: string | null) {
    active = id
    request()
  }
  function handles(scale: number) {
    corners = []
    const owner = model?.pairIds.indexOf(active ?? '') ?? -1
    frameElement.hidden = true
    if (!model || owner < 0 || cut || showTop || hand || (preview && !grab?.corner)) return
    const attr = mesh.geometry.getAttribute('position')
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity
    const point = new T.Vector3()
    for (let i = 0; i < model.facePairs.length; i++) {
      if (model.facePairs[i] !== owner + 1 || model.facePosts[i]) continue
      for (let j = 3 * i; j < 3 * i + 3; j++) {
        point.fromBufferAttribute(attr, j).project(camera)
        const x = ((1 + point.x) * width) / 2,
          y = ((1 - point.y) * height) / 2
        minX = Math.min(minX, x)
        minY = Math.min(minY, y)
        maxX = Math.max(maxX, x)
        maxY = Math.max(maxY, y)
      }
    }
    if (!Number.isFinite(minX)) return
    const x0 = minX - 7,
      y0 = minY - 7,
      x1 = maxX + 7,
      y1 = maxY + 7
    frameElement.hidden = false
    Object.assign(frameElement.style, {
      left: x0 + 'px',
      top: y0 + 'px',
      width: x1 - x0 + 'px',
      height: y1 - y0 + 'px',
    })
    frameElement.dataset.scale = (drop?.scale ?? design?.letters[active!]?.scale ?? 100) + '%'
    for (const x of [x0, x1])
      for (const y of [y0, y1]) {
        corners.push({
          x,
          y,
          cursor: (x === x0) === (y === y0) ? 'nwse-resize' : 'nesw-resize',
          delta: [(2 * x - x0 - x1) / (2 * scale), (y0 + y1 - 2 * y) / (2 * scale)],
        })
      }
  }
  function corner(e: PointerEvent) {
    if (!editable || !active || cut || hand) return
    const rect = canvas.getBoundingClientRect()
    return corners.find(
      (p) =>
        Math.hypot(p.x + rect.left - e.clientX, p.y + rect.top - e.clientY) <
        (e.pointerType === 'touch' ? 22 : 13),
    )
  }
  const floor = new T.Mesh(
    new T.PlaneGeometry(2800, 2800),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { fade: { value: 1 }, radius: { value: 150 } },
      vertexShader: `varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float fade;uniform float radius;
      void main(){
        vec2 uv=p/10.;
        vec2 cell=abs(fract(uv-.5)-.5)/max(fwidth(uv),vec2(.0001));
        float line=1.-smoothstep(.0,1.,min(cell.x,cell.y));
        float alpha=line*(1.-smoothstep(.15,1.35,length(p)/radius))*fade;
        gl_FragColor=vec4(.38,.41,.49,alpha*.091);
      }`,
    }),
  )
  floor.position.z = -0.12
  floor.renderOrder = -2
  scene.add(floor)
  const shade = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
  )
  shade.position.z = -0.06
  shade.renderOrder = -1
  scene.add(shade)
  // Soft projections supply the contact shadow and the wider penumbra.
  function shadow(m: Model, span: number) {
    const res = 1024,
      scale = res / span
    const base = document.createElement('canvas'),
      out = document.createElement('canvas')
    base.width = base.height = out.width = out.height = res
    const ctx = base.getContext('2d')!,
      dest = out.getContext('2d')!
    const { indices: f, positions: v } = m
    ctx.setTransform(scale, 0, 0, -scale, res / 2, res / 2)
    for (const [offset, blur, alpha] of [
      [0.45, 22, 0.2],
      [0.08, 9, 0.24],
      [0, 2, 0.19],
    ]) {
      ctx.clearRect(-span / 2, -span / 2, span, span)
      ctx.fillStyle = '#252633'
      ctx.beginPath()
      for (let i = 0; i < f.length; i += 3) {
        const a = f[i] * 3,
          b = f[i + 1] * 3,
          c = f[i + 2] * 3
        if (!offset && Math.min(v[a + 2], v[b + 2], v[c + 2]) > 0.01) continue
        const x = (j: number) => v[j] + v[j + 2] * offset,
          y = (j: number) => v[j + 1] + v[j + 2] * offset * 0.6
        if ((x(b) - x(a)) * (y(c) - y(a)) <= (x(c) - x(a)) * (y(b) - y(a))) continue
        ctx.moveTo(x(a), y(a))
        ctx.lineTo(x(b), y(b))
        // fill() closes each triangle. An explicit closePath() makes Chromium measure the
        // whole path again, which is quadratic and froze textured models for seconds.
        ctx.lineTo(x(c), y(c))
      }
      ctx.fill()
      dest.globalAlpha = alpha
      dest.filter = 'blur(' + blur + 'px)'
      dest.drawImage(base, 0, 0)
    }
    shade.scale.set(span, span, 1)
    shade.material.map?.dispose()
    const texture = new T.CanvasTexture(out)
    texture.colorSpace = T.SRGBColorSpace
    shade.material.map = texture
    shade.material.needsUpdate = true
  }
  let design: Design | undefined,
    editable = true
  let cut: ReturnType<typeof cutaway> | undefined,
    detail: Cut['slice']['target'],
    level = 0
  let saved: number[] | undefined
  let showTop = false,
    topPreview: ReturnType<typeof beginMove> | undefined
  function clearTop() {
    topPreview?.reset()
    topPreview = undefined
    mesh.visible = !cut
  }
  function surface() {
    clearTop()
    if (!showTop || cut || preview || !model?.mark || !design) return
    const labels = labelsOf(design)
    // An edited label can disappear before the worker returns the new mesh.
    if (
      model.marks.some((m) => !labels[m.index]) ||
      !labels.some((m) => m.surface === 'top' && m.text.trim())
    )
      return
    const handle = { id: null, label: labelIndex, post: -1, hit: new T.Vector3() }
    topPreview = beginMove(handle, model, design, mesh, scene, az, el)
    mesh.visible = false
  }
  function inspect(state: Cut | null) {
    if (!state || !model) {
      cut?.dispose()
      cut = undefined
      if (saved) {
        ;[az, el, zoom, goal, panX, panY] = saved
        saved = undefined
        onPose('custom')
      }
      mesh.visible = true
      detail = undefined
      select(active)
    } else {
      showTop = false
      clearTop()
      const { slice } = state
      if (!saved) {
        saved = [az, el, zoom, goal, panX, panY]
        motion = undefined
        spin = false
        el = Math.max(el, 0.55)
        onPose('custom')
      }
      if (!cut || cut.pair !== slice.pair || cut.index !== slice.index) {
        cut?.dispose()
        cut = cutaway(scene, model, mesh.geometry, state)
        zoom = goal = 1
        panX = panY = 0
      }
      if (!!detail !== state.detail) {
        zoom = goal = 1
        panX = panY = 0
      }
      detail = state.detail ? slice.target : undefined
      level = slice.z
      mesh.visible = false
      cut.update(state)
    }
    request()
  }
  let model: Model | undefined,
    width = 0,
    height = 0,
    frame = 0,
    last = 0,
    cropped = false,
    grid = true
  let az = home[0],
    el = home[1],
    zoom = 1,
    goal = 1,
    spin = false
  let panX = 0,
    panY = 0,
    hand = false
  let motion: { start: number; from: number[]; to: number[] } | undefined
  function request() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    if (!model || !width || !height) return
    if (spin) az += Math.min(0.06, (now - last) / 1000) * 0.47
    last = now
    if (motion) {
      const t = clamp((now - motion.start) / 550, 0, 1),
        f = t * t * (3 - 2 * t)
      az = motion.from[0] + (motion.to[0] - motion.from[0]) * f
      el = motion.from[1] + (motion.to[1] - motion.from[1]) * f
      if (t >= 1) motion = undefined
    }
    zoom += 0.23 * (goal - zoom)
    if (Math.abs(goal - zoom) < 0.001) zoom = goal
    if (motion || spin || zoom !== goal) request()
    const c = Math.cos(az),
      s = Math.sin(az),
      sin = Math.sin(el),
      cos = Math.cos(el)
    const v = cut?.positions ?? model.positions
    let l = Infinity,
      r = -Infinity,
      b = Infinity,
      t = -Infinity
    for (let i = 0; i < v.length; i += 3) {
      const u = v[i] * c + v[i + 1] * s,
        y = (v[i + 1] * c - v[i] * s) * sin + v[i + 2] * cos
      l = Math.min(l, u)
      r = Math.max(r, u)
      b = Math.min(b, y)
      t = Math.max(t, y)
    }
    if (detail) {
      const [x, y, diameter] = detail,
        half = diameter * 1.65
      const u = x * c + y * s,
        v = (y * c - x * s) * sin + level * cos
      l = u - half
      r = u + half
      b = v - half
      t = v + half
    }
    const scale =
      Math.min(
        (width * (width < 680 ? 0.807 : 0.84)) / (r - l),
        (height * (width < 540 ? 0.53 : 0.6)) / (t - b),
        cut ? Infinity : width * 0.011,
      ) * zoom
    const outside =
      (r - l) * scale > width * (0.98 - 2 * Math.abs(panX)) ||
      (t - b) * scale > height * (0.76 - 2 * Math.abs(panY))
    if (outside !== cropped) {
      cropped = outside
      onCrop(cropped)
    }
    const midX = (l + r) / 2 - (panX * width) / scale,
      midY = (b + t) / 2 + (panY * height) / scale
    camera.left = midX - width / scale / 2
    camera.right = midX + width / scale / 2
    camera.bottom = midY - height / scale / 2
    camera.top = midY + height / scale / 2
    camera.position.set(1300 * s * cos, -1300 * c * cos, 1300 * sin)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    floor.visible = grid && el > 0.01
    floor.material.uniforms.fade.value = Math.min(1, el * 6)
    shade.visible = !cut && !showTop && el > 0.01
    shade.material.opacity = Math.min(1, el * 5)
    renderer.render(scene, camera)
    handles(scale)
    const axes = canvas.parentElement?.querySelectorAll<SVGGElement>('[data-axis]')
    ;[
      [c, -s * sin],
      [s, c * sin],
      [0, cos],
    ].forEach(([x, y], i) => {
      const elem = axes?.[i]
      elem?.querySelector('line')?.setAttribute('x2', String(x * 29))
      elem?.querySelector('line')?.setAttribute('y2', String(-y * 29))
      elem?.querySelector('g')?.setAttribute('transform', 'translate(' + x * 29 + ',' + -y * 29 + ')')
    })
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    request()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  function color(d: Design) {
    if (!model) return
    const { colors, materials } = paint(model, d)
    const list = colors.map((c) => new T.Color(c))
    const rgb = new Float32Array(model.indices.length * 3)
    materials.forEach((m, i) => {
      for (let j = 0; j < 3; j++) list[m].toArray(rgb, i * 9 + 3 * j)
    })
    // Approximate contact shadows inside cuts smaller than the occlusion grid.
    for (const [start, end] of d.accentColor ? [] : model.recesses) {
      for (let i = start * 9; i < end * 9; i++) rgb[i] *= 0.52
    }
    mesh.geometry.setAttribute('color', new T.BufferAttribute(rgb, 3))
    request()
  }
  function update(m: Model, d: Design) {
    cancel()
    if (cut) inspect(null)
    model = m
    design = d
    ao.update(m)
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(m.positions, 3))
    geo.setIndex(new T.BufferAttribute(m.indices, 1))
    mesh.geometry.dispose()
    mesh.geometry = toCreasedNormals(geo, 0.49)
    geo.dispose()
    const rad = Math.hypot(...m.size) * 0.56
    key.position.set(-rad * 1.25, -rad * 1.45, rad * 3.1)
    Object.assign(key.shadow.camera, {
      left: -rad,
      right: rad,
      top: rad,
      bottom: -rad,
      near: 0.1,
      far: rad * 6,
    })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias = 0.0015 * rad
    key.shadow.bias = -0.00015
    renderer.shadowMap.needsUpdate = true
    floor.material.uniforms.radius.value = rad * 1.43
    shadow(m, rad * 2.7)
    select(active)
    color(d)
    surface()
  }
  function command(cmd: Command) {
    if (['fit', 'home', 'front', 'side', 'top', 'bottom', 'rim'].includes(cmd)) panX = panY = 0
    if (cmd === 'fit') {
      goal = 1
    } else if (cmd === 'in' || cmd === 'out') {
      goal = clamp(goal * (cmd === 'in' ? 1.22 : 1 / 1.22), 0.42, 5)
    } else {
      showTop = cmd === 'top'
      surface()
      motion = undefined
      spin = cmd === 'turn'
      if (spin || cmd === 'stop') {
        onPose(spin ? 'turn' : 'custom')
        if (spin && el < 0.08) el = 0.25
      } else {
        const aligned = cmd === 'rim' || cmd === 'top' || cmd === 'bottom'
        const [a, e] = aligned
          ? [
              cmd === 'rim' && model
                ? model.angle + (model.marks.find((m) => m.index === labelIndex)?.angle ?? 0)
                : (model?.angle ?? 0),
              cmd === 'top' ? 1.57 : cmd === 'bottom' ? -1.57 : 0,
            ]
          : cmd === 'home'
            ? home
            : [cmd === 'front' ? 0 : Math.PI / 2, 0]
        goal = 1
        motion = {
          start: performance.now(),
          from: [az, el],
          to: [a + Math.round((az - a) / tau) * tau, e],
        }
        onPose(aligned && cmd !== 'top' ? 'custom' : (cmd as Pose))
      }
    }
    request()
  }
  const pointers = new Map<number, [number, number]>()
  const distance = () => {
    const [a, b] = [...pointers.values()]
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  let pan = false,
    click = false,
    grab: Grab | null = null,
    preview: ReturnType<typeof beginMove> | undefined
  let origin: [number, number] = [0, 0],
    drop: Drop | undefined
  const raycaster = new T.Raycaster()
  function ray(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    raycaster.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    )
    return raycaster.ray
  }
  function pick(e: PointerEvent) {
    if (!model || !design || cut || !editable) return null
    const handle = corner(e)
    if (handle && active) return { id: active, post: -1, hit: new T.Vector3(), corner: handle.delta }
    const direction = ray(e)
    if (topPreview) {
      const point = direction.intersectPlane(new T.Plane(up, -design.thickness), new T.Vector3())
      return point ? inscription(model, design, point, (camera.right - camera.left) / width) : null
    }
    return target(
      model,
      design,
      raycaster.intersectObject(mesh, false)[0],
      (camera.right - camera.left) / width,
    )
  }
  function resetMove() {
    preview?.reset()
    preview = undefined
    grab = null
    drop = undefined
    canvas.style.cursor = hand ? 'move' : ''
    if (model) select(active)
    if (showTop) surface()
    request()
  }
  function cancel() {
    click = false
    resetMove()
    pointers.clear()
  }
  const escape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cancel()
  }
  window.addEventListener('keydown', escape)
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    pan = hand || e.button !== 0 || e.shiftKey || pointers.size > 1
    if (pointers.size > 1) resetMove()
    click = !pan
    origin = [e.clientX, e.clientY]
    grab = pan ? null : pick(e)
    if (grab) {
      motion = undefined
      if (spin) onPose('custom')
      spin = false
      goal = zoom
      canvas.style.cursor = 'grabbing'
    }
  }
  canvas.onpointerup = (e) => {
    if (!pointers.has(e.pointerId)) return
    if (pointers.size === 1 && !cut) {
      if (drop) {
        onDrop(drop)
        // Keep the preview in place until the new solid arrives.
        if (model && design) {
          const prev =
            drop.id === null
              ? labelsOf(design)[drop.label ?? 0]
              : (design.letters[drop.id] ?? plainLetter)
          if (
            drop.x === prev.x &&
            drop.y === prev.y &&
            (drop.scale === undefined || ('scale' in prev && drop.scale === prev.scale))
          )
            resetMove()
        }
      } else if (click) {
        if (grab?.label !== undefined) onLabel(grab.label)
        onPick(grab?.id ?? null, grab?.post ?? -1)
      }
    }
    pointers.delete(e.pointerId)
    grab = null
    drop = undefined
    click = false
    canvas.style.cursor = hand ? 'move' : ''
  }
  canvas.onpointercancel = cancel
  canvas.onlostpointercapture = (e) => {
    if (pointers.has(e.pointerId)) cancel()
  }
  canvas.onpointermove = (e) => {
    const point = pointers.get(e.pointerId)
    if (!point) {
      if (e.pointerType === 'mouse' && !pointers.size)
        canvas.style.cursor =
          hand || e.shiftKey ? 'move' : (corner(e)?.cursor ?? (pick(e) ? 'move' : ''))
      return
    }
    const dx = e.clientX - point[0],
      dy = e.clientY - point[1]
    if (click && Math.hypot(dx, dy) < 4) return
    click = false
    const dist = pointers.size === 2 ? distance() : 0
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (grab && model && design) {
      if (!preview) {
        if (topPreview) {
          topPreview.reset()
          topPreview = undefined
        }
        preview = beginMove(grab, model, design, mesh, scene, az, el)
        canvas.style.cursor = grab.corner ? (corner(e)?.cursor ?? 'nwse-resize') : 'grabbing'
      }
      const unit = (camera.right - camera.left) / width
      drop = preview.move((e.clientX - origin[0]) * unit, (origin[1] - e.clientY) * unit, ray(e))
      request()
      return
    }
    if ((!pan && !e.shiftKey) || !showTop) command('stop')
    if (pan || e.shiftKey) {
      panX = clamp(panX + dx / width / pointers.size, -1, 1)
      panY = clamp(panY + dy / height / pointers.size, -1, 1)
      if (dist) goal = clamp((goal * distance()) / dist, 0.42, 5)
    } else {
      az -= dx * 0.009
      el = clamp(el + dy * 0.008, cut ? 0.05 : -1.57, 1.57)
    }
    request()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    if (grab) return
    goal = clamp(goal * Math.exp(-e.deltaY * 0.0016), 0.42, 5)
    request()
  }
  return {
    update,
    color,
    command,
    select,
    inspect,
    configure: (d: Design, ready: boolean) => {
      design = d
      editable = ready
    },
    setLabel: (index: number) => {
      labelIndex = index
      if (showTop && !preview) surface()
      request()
    },
    setPan: (enabled: boolean) => {
      request()
      hand = enabled
      canvas.style.cursor = enabled ? 'move' : ''
    },
    cameraSettings: () =>
      saved
        ? {
            azimuth: saved[0] % tau,
            elevation: saved[1],
            zoom: saved[3],
            panX: saved[4],
            panY: saved[5],
          }
        : { azimuth: az % tau, elevation: el, zoom: goal, panX, panY },
    restore: (view: ViewSettings) => {
      showTop = false
      clearTop()
      motion = undefined
      spin = false
      panX = view.panX ?? 0
      panY = view.panY ?? 0
      az = view.azimuth
      el = view.elevation
      zoom = goal = view.zoom
      onPose(az === 0 && el === 0 ? 'front' : az === Math.PI / 2 && el === 0 ? 'side' : 'custom')
      request()
    },
    setGrid: (state: boolean) => {
      grid = state
      request()
    },
    dispose() {
      window.removeEventListener('keydown', escape)
      preview?.reset()
      topPreview?.reset()
      cut?.dispose()

      observer.disconnect()
      cancelAnimationFrame(frame)
      mesh.geometry.dispose()
      material.dispose()
      ao.dispose()
      shade.material.map?.dispose()
      shade.material.dispose()
      shade.geometry.dispose()
      floor.material.dispose()
      floor.geometry.dispose()
      key.shadow.dispose()
      renderer.dispose()
    },
  }
}
