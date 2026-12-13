import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

export function createPreview(
  canvas: HTMLCanvasElement,
  onTurn: (side: boolean) => void,
  mode: 'hero' | 'reader' | 'detail' | 'print' = 'hero',
) {
  const detail = mode === 'detail'
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000)
  camera.up.set(0, 0, 1)
  const key = new T.DirectionalLight('#fff2d6', 2.45)
  key.position.set(-80, -140, 260)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 550 })
  key.shadow.normalBias = 0.22
  key.shadow.bias = -0.0002
  key.shadow.radius = 3
  const fill = new T.DirectionalLight('#e9f4ff', 1.25)
  fill.position.set(200, 40, 120)
  const mesh = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
  )
  const plane = new T.Plane(new T.Vector3(0, 0, -1), 0)
  const future = plane.clone().negate()
  let layers = 0,
    lastLayer = -1
  const step = 0.2
  if (mode === 'print') {
    renderer.localClippingEnabled = true
    mesh.material.clippingPlanes = [plane]
    mesh.material.clipShadows = true
    mesh.material.side = T.DoubleSide
  }
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh, key, fill, new T.HemisphereLight('#fff7ee', '#d5d9ff', 1.45))
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const quarter = Math.PI / 2
  let angle = 0.235,
    from = 0,
    to = 0,
    start = 0,
    frame = 0,
    timer = 0
  function render() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || !mesh.geometry.attributes.position) return
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const v = mesh.geometry.attributes.position
    const tilt = detail ? 0.13 : (mode === 'reader' ? 0.025 : 0.07) + 0.215 * Math.sin(2 * angle),
      a = Math.sin(tilt),
      b = Math.cos(tilt)
    let l = Infinity,
      r = -Infinity,
      t = -Infinity,
      low = Infinity
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i),
        y = v.getY(i),
        z = v.getZ(i)
      const u = x * c + y * s,
        up = (y * c - x * s) * a + z * b
      l = Math.min(l, u)
      r = Math.max(r, u)
      low = Math.min(low, up)
      t = Math.max(t, up)
    }
    const scale = Math.min(
      (mode === 'reader' ? w * 0.99 : Math.min(w * 0.86, Math.max(420, w * 0.5))) / (r - l),
      (h * 0.82) / (t - low),
    )
    camera.left = (l + r) / 2 - w / scale / 2
    camera.right = camera.left + w / scale
    camera.bottom = low - (h / scale - (t - low)) * 0.42
    camera.top = camera.bottom + h / scale
    if (detail) {
      const width = Math.max(54, (29 * w) / h)
      camera.left = -width / 2
      camera.right = width / 2
      camera.top = low + 8.5 + (width * h) / w / 2
      camera.bottom = camera.top - (width * h) / w
    }
    camera.position.set(800 * s * b, -800 * c * b, 800 * a)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    render()
  }
  new ResizeObserver(resize).observe(canvas)
  function stop() {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
  }
  function animate(now: number) {
    const t = Math.min(1, (now - start) / 1050)
    angle = from + (to - from) * t * t * (3 - 2 * t)
    render()
    if (t < 1) frame = requestAnimationFrame(animate)
  }
  function turn(side: boolean) {
    stop()
    from = angle
    to = side ? quarter : 0
    start = performance.now()
    onTurn(side)
    if (reduced.matches) {
      angle = to
      render()
    } else frame = requestAnimationFrame(animate)
  }
  let drag: { x: number; angle: number } | undefined
  canvas.onpointerdown = (e) => {
    stop()
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, angle }
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    angle = T.MathUtils.clamp(
      drag.angle + ((drag.x - e.clientX) / Math.min(canvas.clientWidth * 0.4, 340)) * quarter,
      0,
      quarter,
    )
    render()
  }
  canvas.onpointerup = (e) => {
    if (drag) turn(Math.abs(e.clientX - drag.x) < 4 ? angle < quarter / 2 : angle >= quarter / 2)
    drag = undefined
  }
  canvas.onpointercancel = () => {
    drag = undefined
  }
  return {
    turn,
    build(progress: number) {
      const layer = Math.max(1, Math.round(progress * layers))
      if (lastLayer !== layer) {
        lastLayer = layer
        plane.constant = step * layer
        future.constant = -plane.constant
        renderer.shadowMap.needsUpdate = true
        render()
      }
      return [layer, layers]
    },
    scrub(progress: number) {
      if (drag) return
      stop()
      angle = progress * quarter
      render()
    },
    display(bytes: ArrayBuffer, colors: string[]) {
      stop()
      const [n, k] = new Uint32Array(bytes, 0, 2)
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(bytes, 8, n), 3))
      geometry.setIndex(new T.BufferAttribute(new Uint16Array(bytes, 8 + n * 4, k), 1))
      mesh.geometry.dispose()
      mesh.geometry = toCreasedNormals(geometry, 0.5)
      geometry.dispose()
      const palette = colors.map((c) => new T.Color(c)),
        rgb = new Float32Array(k * 3)
      new Uint8Array(bytes, 8 + n * 4 + k * 2).forEach((value, i) => {
        for (let j = 0; j < 3; j++) palette[value].toArray(rgb, i * 9 + 3 * j)
      })
      mesh.geometry.setAttribute('color', new T.BufferAttribute(rgb, 3))
      if (mode === 'print') {
        mesh.geometry.computeBoundingBox()
        layers = Math.ceil(mesh.geometry.boundingBox!.max.z / step)
        const ghost = new T.Mesh(
          mesh.geometry,
          new T.MeshBasicMaterial({
            color: '#fff8e6',
            opacity: 0.43,
            transparent: true,
            clippingPlanes: [future],
          }),
        )
        scene.add(ghost)
      }
      renderer.shadowMap.needsUpdate = true
      angle = mode === 'print' ? 0.135 : reduced.matches || mode !== 'hero' ? 0 : 0.065
      resize()
      if (!reduced.matches && mode === 'hero')
        timer = window.setTimeout(() => {
          if (!reduced.matches && canvas.getBoundingClientRect().bottom > 0) turn(true)
        }, 3800)
    },
  }
}
