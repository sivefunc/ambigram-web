// Rebuild the silent walkthrough from a local editor using a clean browser context.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const frames = 'test-results/demo'
mkdirSync(frames, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/Applications/Chromium.app/Contents/MacOS/Chromium',
})
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } })
page.setDefaultTimeout(5000)
const ready = () => page.locator('header .primary:enabled').waitFor()
let index = 0
async function frame(count = 1) {
  const bytes = await page.screenshot({ type: 'jpeg', quality: 94 })
  for (let i = 0; i < count; i++) writeFileSync(frames + '/' + index++ + '.jpg', bytes)
}
let x = 860,
  y = 540
async function move(a, b, num = 19) {
  const dx = a - x,
    dy = b - y
  for (let i = 1; i <= num; i++) {
    const t = i / num,
      f = t * t * (3 - 2 * t)
    await page.mouse.move(x + dx * f, y + dy * f)
    await frame()
  }
  x = a
  y = b
}
async function press() {
  await page.mouse.down()
  await frame(3)
  await page.mouse.up()
  await ready()
  await frame(7)
}
async function visit(locator) {
  const r = await locator.boundingBox()
  await move(r.x + r.width / 2, r.y + r.height / 2)
}
try {
  await page.goto(new URL('/editor/?example=1', process.env.URL || 'http://127.0.0.1:5173').href)
  await ready()
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'src/site/poster.jpg', quality: 94 })
  await page.evaluate(() => {
    const pointer = document.createElement('div')
    pointer.innerHTML =
      '<svg width="29" height="33" viewBox="0 0 29 33"><path fill="#142d27" stroke="white" stroke-width="2" d="M2 2L5 26l6-6 5 10 5-2-5-10 9-1Z"/></svg>'
    pointer.style.cssText =
      'position:fixed;pointer-events:none;z-index:9999;filter:drop-shadow(0 2px 3px #0005);transform-origin:top left'
    document.body.append(pointer)
    window.onpointermove = (e) => {
      pointer.style.left = e.clientX - 2 + 'px'
      pointer.style.top = e.clientY - 2 + 'px'
    }
    window.onpointerdown = () => (pointer.style.transform = 'scale(.74)')
    window.onpointerup = () => (pointer.style.transform = 'none')
  })
  await page.mouse.move(x, y)
  await frame(12)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  await visit(btn('Amethyst'))
  await press()
  await visit(btn('Rose milk'))
  await press()
  const point = await page.evaluate(
    async (data) => {
      const img = await createImageBitmap(
        new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }),
      )
      const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')
      ctx.drawImage(img, 0, 0)
      const pixels = ctx.getImageData(0, 0, img.width, img.height).data
      let x = 0,
        y = 0,
        count = 0
      for (let j = 190; j < 500; j++)
        for (let i = 700; i < 792; i++) {
          const k = (j * img.width + i) * 4
          if (pixels[k] > 130 && pixels[k + 1] < 65) {
            x += i
            y += j
            count++
          }
        }
      return [x / count, y / count]
    },
    (await page.screenshot()).toString('base64'),
  )
  console.log('Selected point', point)
  await move(...point, 27)
  await press()
  const handle = page.locator('.resizeFrame i').nth(1)
  await handle.waitFor()
  await page.waitForTimeout(440)
  await visit(handle)
  await page.mouse.down()
  await move(x + 16, y - 28, 19)
  await page.mouse.up()
  await ready()
  await frame(14)
  await visit(btn('Done'))
  await press()
  await page.waitForTimeout(500)
  const box = await page.locator('canvas').boundingBox()
  await move(box.x + box.width * 0.76, box.y + box.height * 0.66)
  await page.mouse.down()
  await move(x - 221, y + 25, 55)
  await page.mouse.up()
  await frame(18)
} finally {
  await browser.close()
}
execFileSync('ffmpeg', [
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-framerate',
  '25',
  '-i',
  frames + '/%d.jpg',
  '-frames:v',
  String(index),
  '-pix_fmt',
  'yuv420p',
  '-c:v',
  'libx264',
  '-preset',
  'fast',
  '-crf',
  '19',
  '-movflags',
  '+faststart',
  'src/site/demo.mp4',
])
