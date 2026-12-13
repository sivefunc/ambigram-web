import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, statSync, readFileSync, writeFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const executablePath =
  process.env.CHROMIUM_PATH ||
  [
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ].find(existsSync)
const browser = await chromium.launch({ executablePath, headless: true })
const output = fileURLToPath(new URL('../test-results/', import.meta.url))
mkdirSync(output, { recursive: true })
const errors = []
async function verify(url, offline) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, offline })
  page.setDefaultTimeout(7500)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('request', (req) => {
    if (offline && /^https?:/.test(req.url())) errors.push(req.url())
  })
  // The CDN is simulated for reproducibility. Live smoke checks can also be run separately.
  const network = []
  if (!offline) {
    await page.route('https://api.fontsource.org/**', async (route) => {
      network.push(route.request().url())
      const items = Array.from({ length: 1981 }, (_, i) => ({
        id: i === 0 ? 'remote-nunito' : 'test-' + i,
        family: i === 0 ? 'Remote Nunito' : 'Test ' + String(i).padStart(4, '0'),
        weights: [400, 900],
        type: 'google',
        styles: ['normal'],
        subsets: ['latin'],
        category: 'sans-serif',
      }))
      await page.waitForTimeout(140)
      await route.fulfill({ json: items, headers: { 'access-control-allow-origin': '*' } })
    })
    await page.route('https://cdn.jsdelivr.net/fontsource/**', async (route) => {
      const requestURL = route.request().url()
      network.push(requestURL)
      const family = requestURL.includes('advent-pro@') ? 'advent-pro' : 'nunito'
      await route.fulfill({
        path: fileURLToPath(
          import.meta.resolve(`@fontsource/${family}/files/${family}-latin-900-normal.woff`),
        ),
        contentType: 'font/woff',
        headers: { 'access-control-allow-origin': '*' },
      })
    })
  }
  // A prior build saved 'compact' under the same storage key. New browsers
  // have no settings, so a fresh-load smoke test alone missed this crash.
  await page.addInitScript(() => {
    if (localStorage.getItem('ambiform:1') === null)
      localStorage.setItem(
        'ambiform:1',
        JSON.stringify({
          front: 'OSOS',
          side: 'BLOC',
          font: 'archivo-black',
          distribution: 'compact',
        }),
      )
  })
  await page.goto(offline ? url : new URL('/editor/', url).href)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const pairMenu = page.getByLabel('Inspect letter pair')
  const editPair = async (index = 0) => {
    await click('Layers')
    await click('Edit')
    await pairMenu.selectOption({ index })
  }
  const ready = async () => {
    await page.locator('header .primary:enabled').waitFor()
    await page.waitForTimeout(140)
  }
  const front = page.locator('#front'),
    side = page.locator('#side')
  await page.waitForSelector('header .primary:enabled').catch((e) => {
    if (errors.length) throw Error(errors.join('\n'))
    throw e
  })
  assert.equal(await front.inputValue(), 'OSOS')
  assert.equal(await side.inputValue(), 'BLOC')
  assert.equal(await page.getByLabel('Compare distributions').innerText(), 'Auto')
  await click('Help')
  await click('Restore example')
  await ready()
  assert.equal(await front.inputValue(), 'AMOR')
  assert.equal(await side.inputValue(), 'LOVE')
  // Keep the historical A/B mesh, layer and exporter assertions on their original profile.
  await page.evaluate(() =>
    localStorage.setItem('ambiform:1', JSON.stringify({ front: 'FORM', side: 'TYPE' })),
  )
  await page.reload()
  await ready()
  await page.locator('canvas').waitFor({ state: 'visible' })
  assert.equal(await page.locator('.diagram path').count(), 2)
  if (offline) await page.screenshot({ path: output + 'studio.png' })
  await click('Front view')
  await page.waitForTimeout(670)
  await click('Side view')
  await page.waitForTimeout(670)
  await click('Return to 3D')
  await click('2D View')
  assert.equal(await page.locator('.dim').count(), 2)
  await click('3D View')
  await click('Auto-rotate')
  await click('Pause')
  await click('Reset view')
  await front.fill('')
  assert.ok(await page.locator('header .primary').isDisabled())
  await front.fill('a')
  await side.fill('b')
  await ready()
  assert.equal(await front.inputValue(), 'A')
  await click('Swap words and colors')
  assert.equal(await side.inputValue(), 'A')
  await click('Undo')
  assert.equal(await front.inputValue(), 'A')
  await ready()
  if (offline) {
    await page.waitForTimeout(540)
    await page.screenshot({ path: output + 'ab.png' })
    // Capture the same physical sample from each viewing direction.
    const hide = await page.addStyleTag({
      content:
        '.viewport{inset:0!important;mask-image:none!important}.axes,main>:not(.viewport){visibility:hidden!important}',
    })
    await page.setViewportSize({ width: 980, height: 700 })
    for (const [name, label] of [
      ['joined', 'Reset view'],
      ['front', 'Front view'],
      ['side', 'Side view'],
    ]) {
      await page.getByLabel(label, { exact: true }).evaluate((button) => button.click())
      await page.waitForTimeout(720)
      await page.locator('canvas').screenshot({ path: output + name + '.png' })
    }
    await hide.evaluate((el) => el.remove())
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const format of ['3MF', 'Binary STL', 'OBJ + MTL', 'SVG views']) {
      await click('Export')
      await page.getByText(format, { exact: true }).click()
      const downloading = page.waitForEvent('download')
      await page.locator('dialog .primary').click()
      const file = await downloading
      const path = output + file.suggestedFilename()
      await file.saveAs(path)
      assert.ok(statSync(path).size > 500)
    }
  }
  await page.getByRole('switch').click()
  await ready()
  assert.equal(await page.locator('aside').getByText('Inspect support layers').count(), 0)
  assert.equal(await page.locator('aside').getByLabel('Selected pair support').count(), 0)
  await editPair()
  await page.getByLabel('Selected pair support').selectOption('center')
  await ready()
  await click('Print checks')
  await page.getByText('Thin regions').waitFor()
  assert.match(await page.locator('dialog').innerText(), /2 regions start over air/)
  assert.ok(await page.getByRole('img', { name: 'First unsupported layer from above' }).isVisible())
  await page.getByLabel('Layer height').selectOption('0.1')
  await page.getByText(/407 layers/).waitFor()
  await click('Close')
  await page.getByLabel('Selected pair support').selectOption('')
  await click('Done')
  await ready()
  await click('Print checks')
  await page.getByText('Thin regions').waitFor()
  assert.equal(await page.locator('.layerMap').count(), 0)
  await click('Close')
  await page.getByRole('switch').click()
  await front.fill('C')
  await side.fill('6')
  await ready()
  assert.match(await page.locator('.status').innerText(), /floating/)
  await page.getByRole('switch').click()
  await ready()
  assert.match(await page.locator('.status').innerText(), /Print checks/)
  await page.getByRole('switch').click()
  await front.fill('HOLA')
  await side.fill('MEXICO')
  await ready()
  await click('Compare distributions')
  assert.equal(await page.locator('.comparison button').count(), 4)
  assert.deepEqual(
    await page.locator('.comparison button[aria-pressed=true] .pairDiagram b').allTextContents(),
    ['H', 'M', 'O', 'EX', 'L', 'IC', 'A', 'O'],
  )
  await page.getByText('Classic', { exact: true }).click()
  await ready()
  await page.getByRole('switch').click()
  await ready()
  await editPair(1)
  await page.getByLabel('Selected pair support').selectOption('right')
  await ready()
  await pairMenu.selectOption({ index: 0 })
  assert.equal(await page.getByLabel('Selected pair support').inputValue(), '')
  await pairMenu.selectOption({ index: 1 })
  assert.equal(await page.getByLabel('Selected pair support').inputValue(), 'right')
  await click('Done')
  await page.getByRole('switch').click()
  await ready()
  const typeface = page.locator('#typeface')
  await typeface.click()
  const choices = page.locator('.fontGrid button')
  assert.equal(await choices.count(), 6)
  assert.equal(await choices.first().getAttribute('aria-label'), 'Inter Black')
  assert.equal(await choices.nth(1).getAttribute('aria-label'), 'IBM Plex Sans Bold')
  await page.locator('.fontSample').first().waitFor()
  assert.equal(network.length, 0)
  const search = page.getByRole('searchbox')
  await search.fill('not a font')
  assert.equal(await choices.count(), 0)
  await search.fill('iNTeR')
  assert.equal(await choices.count(), 1)
  await search.press('Enter')
  await ready()
  assert.equal(await typeface.innerText(), 'Inter Black')
  assert.match(await page.locator('.status').innerText(), /Print checks/)
  await click('Undo')
  await ready()
  assert.equal(await typeface.innerText(), 'Archivo Black')
  await click('Redo')
  await ready()
  assert.equal(await typeface.innerText(), 'Inter Black')
  await typeface.click()
  await click('IBM Plex Sans Bold')
  await ready()
  assert.equal(await typeface.innerText(), 'IBM Plex Sans Bold')
  await typeface.click()
  await click('Google Fonts')
  if (offline) {
    await page.getByText('Google Fonts is unavailable.', { exact: false }).waitFor()
    await click('My fonts')
    await click('Close')
  } else {
    await page.locator('.shimmer').first().waitFor()
    if (process.env.CAPTURE) await page.screenshot({ path: output + 'shimmer.png' })
    await page.locator('.fontSample').first().waitFor()
    await page.waitForTimeout(300)
    assert.ok((await choices.count()) < 24 && (await choices.count()) > 6)
    assert.ok(network.length > 1 && network.length < 25, 'only visible previews may load')
    assert.ok(network.every((u) => !u.includes('HOLA') && !u.includes('MEXICO')))
    if (process.env.CAPTURE) await page.screenshot({ path: output + 'scroll.png' })
    const list = page.locator('.fontList')
    await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
    await page.getByRole('button', { name: 'Test 1980 Black' }).locator('.fontSample').waitFor()
    assert.ok((await choices.count()) < 24)
    assert.ok(network.length < 45, 'scrolling directly to the end skipped intervening rows')
    await page.setViewportSize({ width: 390, height: 844 })
    await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
    await page.getByRole('button', { name: 'Test 1980 Black' }).waitFor()
    await page.setViewportSize({ width: 1440, height: 900 })
    await search.fill('remote nunito')
    await page.getByLabel('Font weight').selectOption('900')
    await click('Remote Nunito Black')
    await page.locator('dialog').waitFor({ state: 'hidden' })
    await ready()
    assert.equal(await typeface.innerText(), 'Remote Nunito Black')
    assert.ok(network.some((u) => u.includes('remote-nunito@5/latin-900-normal.woff')))
    const requestCount = network.length
    await page.reload()
    await ready()
    assert.equal(await typeface.innerText(), 'Remote Nunito Black')
    assert.equal(network.length, requestCount, 'recent font should reload from storage')
    await typeface.click()
    await page.getByRole('group', { name: 'Recently used' }).waitFor()
    await click('Close')
  }
  await front.fill('hi  sky')
  await side.fill('sun')
  await click('Ellipse')
  await typeface.click()
  await click('Montserrat Black')
  await ready()
  await click('Front color')
  await click('#1cb794')
  await typeface.click()
  await click('Barlow Condensed ExtraBold')
  await page.getByLabel('Spacing in mm').fill('5.5')
  await page.getByLabel('Spacing in mm').press('Enter')
  await ready()
  await page.reload()
  await ready()
  assert.equal(await front.inputValue(), 'HI  SKY')
  assert.equal(await typeface.innerText(), 'Barlow Condensed ExtraBold')
  assert.equal(await page.getByLabel('Spacing in mm').inputValue(), '5.5')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('Focus mode')
  await click('Exit focus mode')
  await typeface.click()
  await click('Inter Black')
  await ready()
  assert.equal(await typeface.innerText(), 'Inter Black')
  await click('None')
  await ready()
  assert.match(await page.locator('.status').innerText(), /separate parts/)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  // Save a project on mobile with repeated spaces and a support override.
  await page.getByRole('switch').click()
  await ready()
  await editPair()
  await page.getByLabel('Selected pair support').selectOption('left')
  await click('Done')
  await ready()
  await click('Print checks')
  await page.getByLabel('Line width').selectOption('0.45')
  await click('Close')
  await click('2D View')
  await click('Export')
  await page.getByText('Project JSON', { exact: true }).click()
  const filePromise = page.waitForEvent('download')
  await click('Download JSON')
  const file = await filePromise
  assert.match(file.suggestedFilename(), /\.ambigram\.json$/)
  const path = output + (offline ? 'offline' : 'web') + '.ambiform.json'
  await file.saveAs(path)
  const project = JSON.parse(readFileSync(path, 'utf8'))
  assert.equal(project.design.overrides['0-0'], 'left')
  assert.equal(project.design.front, 'HI  SKY')
  assert.equal(project.view.mode, '2D')
  assert.deepEqual(project.print, { layerHeight: 0.1, lineWidth: 0.45 })
  await front.fill('CHANGE')
  await click('3D View')
  await ready()
  await click('Import JSON')
  const picker = page.getByLabel('Project file', { exact: true })
  await picker.setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await page.getByRole('alert').waitFor()
  assert.equal(await front.inputValue(), 'CHANGE')
  await picker.setInputFiles(path)
  await click('Open project')
  await ready()
  assert.equal(await front.inputValue(), 'HI  SKY')
  assert.equal(await page.locator('.dim').count(), 2)
  await editPair()
  assert.equal(await page.getByLabel('Selected pair support').inputValue(), 'left')
  await click('Done')
  await click('2D View')
  await click('Undo')
  await ready()
  assert.equal(await front.inputValue(), 'CHANGE')
  assert.equal(await page.locator('.dim').count(), 0)
  await click('Redo')
  await ready()
  assert.equal(await front.inputValue(), 'HI  SKY')
  if (!offline) {
    await page.setViewportSize({ width: 1400, height: 875 })
    await click('Import JSON')
    await picker.setInputFiles('tests/fixtures/projects/thin-strokes.ambigram.json')
    await click('Open project')
    await ready()
    assert.equal(await front.inputValue(), 'OSOS')
    assert.equal(await typeface.innerText(), 'Advent Pro Black')
    await editPair(3)
    await page.getByText(/including 3 inside the letter/).waitFor()
    await click('Done')
    await click('Zoom in')
    await click('Zoom in')
    await page.getByRole('button', { name: 'Fit model' }).waitFor()
    await page.waitForTimeout(380)
    if (process.env.CAPTURE) await page.screenshot({ path: output + 'strokes-zoom.png' })
    await click('Fit model')
    await page.getByRole('button', { name: 'Fit model' }).waitFor({ state: 'hidden' })
    await click('Print checks')
    await page.getByRole('img', { name: 'First thin layer from above' }).waitFor()
    assert.match(await page.locator('dialog').innerText(), /4 spots are too narrow/)
    if (process.env.CAPTURE) await page.screenshot({ path: output + 'strokes-checks.png' })
    await click('Close')
    await click('Import JSON')
    await picker.setInputFiles('tests/fixtures/projects/inner-posts.ambigram.json')
    await click('Open project')
    await ready()
    await editPair(3)
    await click('3D layers')
    await page.locator('main.cutting .jointStats[aria-busy=false]').waitFor()
    await page.getByText('Base section', { exact: true }).waitFor()
    await page.locator('.jointStats summary').click()
    assert.match(await page.locator('.jointStats').innerText(), /4.004 mm³/)
    assert.equal(await page.locator('.jointStats button').count(), 2)
    assert.equal(await page.locator('dialog[open]').count(), 0)
    assert.match(await page.locator('.jointStats').innerText(), /52.9%/)
    await page.locator('.jointStats summary').click()
    assert.equal(await page.getByLabel('Inspect letter pair').inputValue(), '3-3')
    await page.waitForTimeout(260)
    if (process.env.CAPTURE) await page.screenshot({ path: output + 'joints.png' })
    await click('Zoom to joint')
    await page.waitForTimeout(200)
    if (process.env.CAPTURE) await page.screenshot({ path: output + 'close-up.png' })
    await page.locator('.jointStats button').first().click()
    await page.getByText(/Layer 146 of/).waitFor()
    await page.getByLabel('Print layer', { exact: true }).press('End')
    await page.getByText('No overlap at this height').waitFor()
    await page.getByLabel('Inspect support').selectOption({ index: 1 })
    await page.getByRole('button', { name: /Base 0.25 mm/ }).click()
    await page.getByText('13.9 mm above bed').waitFor()
    await page.getByText('Overlap here').waitFor()
    await click('Close inspector')
  }
  await page.setViewportSize({ width: 1400, height: 875 })
  await click('Import JSON')
  await picker.setInputFiles('tests/fixtures/projects/Studio.ambiform.json')
  await click('Open project')
  await ready()
  const currentDesign = () => page.evaluate(() => JSON.parse(localStorage['ambiform:1']))
  const drag = async (x, y, dx, dy) => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 6 })
    await page.mouse.up()
    await ready()
  }
  await click('View surface')
  await page.waitForTimeout(730)
  if (process.env.CAPTURE) await page.screenshot({ path: output + 'engraving.png' })
  await drag(868, 551, 58, 0)
  assert.ok((await currentDesign()).engraving.x > 3)
  await click('Undo')
  await ready()
  assert.equal((await currentDesign()).engraving.x, 0)
  for (const name of ['Bottom', 'Top']) {
    await click(name)
    await ready()
    await page.waitForTimeout(700)
    if (process.env.CAPTURE) await page.screenshot({ path: output + name.toLowerCase() + '.png' })
    await drag(868, 418, 47, -31)
    const { engraving } = await currentDesign()
    assert.ok(engraving.x > 0 && engraving.y > 0, name + ' text moves with the cursor')
    await click('Undo')
    await ready()
    assert.equal((await currentDesign()).engraving.x, 0)
  }
  await click('Front view')
  await page.waitForTimeout(740)
  const canvas = page.locator('canvas')
  const rect = await canvas.boundingBox()
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2
  await click('Pan')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + rect.width * 0.31, y + 80, { steps: 5 })
  await page.mouse.up()
  await click('Fit model')
  await click('Pan')
  await page.waitForTimeout(280)
  const grip = x + rect.width * 0.11
  const original = (await currentDesign()).letters
  await drag(grip, y, 55, 0)
  const moved = (await currentDesign()).letters
  assert.ok(moved['1-1'].x > original['1-1'].x)
  assert.equal(moved['1-1'].scale, 110)
  assert.equal(moved['1-1'].front, '#00aa77')
  await click('Undo')
  await ready()
  assert.deepEqual((await currentDesign()).letters, original)
  await page.mouse.click(grip, y)
  await page
    .getByLabel('Pair scale in %')
    .waitFor({ timeout: 2200 })
    .catch(async (e) => {
      await page.screenshot({ path: output + 'pick-failure.png' })
      throw e
    })
  await page.waitForTimeout(420)
  if (process.env.CAPTURE) await page.screenshot({ path: output + 'editing.png' })
  const handle = page.locator('.resizeFrame i').nth(1)
  await handle.waitFor()
  const corner = await handle.boundingBox()
  await drag(corner.x + corner.width / 2, corner.y + corner.height / 2, 26, -32)
  assert.ok((await currentDesign()).letters['1-1'].scale > 110)
  await click('Undo')
  await ready()
  assert.deepEqual((await currentDesign()).letters, original)
  await click('Pair front color')
  await click('#ed3755')
  const scale = page.getByLabel('Pair scale in %')
  await scale.fill('105')
  await scale.press('Enter')
  await ready()
  assert.equal(await scale.inputValue(), '105')
  await click('Reset pair')
  await ready()
  assert.equal(await scale.inputValue(), '100')
  await click('3D layers')
  await page.locator('.jointStats[aria-busy=false]').waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await click('Edit')
  await click('Done')
  await page.setViewportSize({ width: 1400, height: 875 })
  await click('Layers')
  await page.locator('main.cutting .jointStats[aria-busy=false]').waitFor()
  await click('Previous layer')
  await click('Next layer')
  await click('Whole model')
  await page.locator('.jointStats[aria-busy=false]').waitFor()
  await page.getByLabel('Show above cut').uncheck()
  await click('Close inspector')

  await click('Insert symbol in front word')
  await click('Heart')
  await ready()
  assert.ok((await currentDesign()).front.includes('♥'))
  await click('Outer rim')
  await ready()
  await click('Add label')
  await page.getByLabel('Signature or handle').fill('HELLO ❤️')
  await ready()
  await click('Top')
  await ready()
  await page.waitForTimeout(720)
  const marks = await currentDesign()
  assert.equal(marks.labels[0].text, 'HELLO ♥')
  assert.equal(marks.labels[0].surface, 'top')
  assert.equal(marks.engraving.surface, 'rim')
  // Locate the blue label in the middle strip of the top view, excluding the axis widget.
  await page.getByLabel('Signature or handle').fill('♥')
  await ready()
  const center = await page.locator('canvas').boundingBox()
  const cy = center.y + center.height / 2
  const png = await page.screenshot({
    clip: { x: center.x, y: cy - 24, width: center.width, height: 48 },
  })
  const blue = await page.evaluate(async (data) => {
    const img = await createImageBitmap(
      new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }),
    )
    const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')
    ctx.drawImage(img, 0, 0)
    const pixels = ctx.getImageData(0, 0, img.width, img.height).data
    let sum = 0,
      count = 0
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i + 2] > 210 && pixels[i] < 105 && pixels[i + 1] < 150) {
        sum += (i / 4) % img.width
        count++
      }
    return sum / count / img.width
  }, png.toString('base64'))
  assert.ok(blue > 0 && blue < 0.5)
  const markX = center.x + center.width * blue
  await drag(markX, cy, center.width * 0.4, 0)
  const offset = (await currentDesign()).labels[0].x
  assert.ok(offset > 60, 'Second label moved independently to ' + offset)
  assert.equal((await currentDesign()).engraving.x, marks.engraving.x)
  await click('Delete label')
  await ready()
  assert.equal((await currentDesign()).labels.length, 0)
  await click('Top')
  await ready()
  await click('Add label')
  await page.getByLabel('Signature or handle').fill('Second')
  await ready()
  await click('Delete label')
  await ready()
  assert.equal((await currentDesign()).labels.length, 0)
  await page.getByLabel('Lift in mm').fill('0')
  await page.getByLabel('Lift in mm').press('Enter')
  await ready()
  await click('Fluted')
  await ready()
  assert.equal((await currentDesign()).texture, 'fluted')
  await click('Support color')
  await click('#ed3755')
  assert.equal((await currentDesign()).lift, 0)
  assert.equal((await currentDesign()).supportColor, '#ed3755')
  if (!offline) {
    await page.goto(url)
    await page.locator('#flip').waitFor()
    assert.equal(await page.locator('#front').innerText(), 'AMOR')
    assert.equal(await page.locator('#side').innerText(), 'LOVE')
    assert.equal(await page.locator('#edit').getAttribute('href'), '/editor/?example=amor')
    await click('Previous example')
    assert.equal(await page.locator('#front').innerText(), 'VIVA')
    assert.equal(await page.locator('#side').innerText(), 'VENEZUELA')
    await page.locator('#edit').click()
    await ready()
    assert.equal(await front.inputValue(), 'VIVA')
    assert.equal(await side.inputValue(), 'VENEZUELA')
    await page.goto(url)
    await click('Next example')
    assert.equal(await page.locator('#front').innerText(), 'SUN')
    await click('Previous example')
    assert.equal(await page.locator('#front').innerText(), 'AMOR')
    await page.getByRole('button', { name: 'Rotate example' }).click()
    await page.waitForTimeout(1400)
    assert.ok(await page.locator('#fallback').isHidden())
    await page.getByRole('button', { name: 'How it works' }).click()
    await click('Close')
    await page.locator('#edit').click()
    await ready()
    assert.equal(await front.inputValue(), 'AMOR')
    assert.equal(await side.inputValue(), 'LOVE')
    assert.equal((await currentDesign()).supportColor, '#ed3755')
    await page.goto(url)
    await page.locator('#turn').evaluate((el) =>
      window.scrollTo({
        top: el.offsetTop + (el.offsetHeight - window.innerHeight) / 2,
        behavior: 'instant',
      }),
    )
    assert.equal(await page.locator('input[type=range]').count(), 0)
    await page.waitForFunction(
      () =>
        Math.abs(parseFloat(document.querySelector('#turn').style.getPropertyValue('--turn')) - 0.5) <
        0.03,
    )
    await page.waitForFunction(() => document.querySelector('.turntable strong').hidden)
    await click('Turn the sculpture')
    assert.equal(await page.locator('#turn').getAttribute('data-reading'), 'front')
    assert.equal(await page.locator('.portraits a').count(), 3)
    const collection = await page.locator('.pack').getAttribute('href')
    const archive = await page.request.get(new URL(collection, url).href)
    assert.equal(archive.status(), 200)
    const bytes = await archive.body()
    // Independent builds can triangulate the same surface in a different order.
    if (!process.env.URL) assert.deepEqual(bytes, readFileSync('dist/Ambigram-collection.zip'))
    const files = unzipSync(bytes)
    assert.equal(Object.keys(files).length, 10)
    for (const name of ['LOVE-AMOR', 'SUN-SKY', 'SOL-LUNA', 'AMOR-LOVE', 'VIVA-VENEZUELA']) {
      const { design } = JSON.parse(new TextDecoder().decode(files[name + '.ambigram.json']))
      assert.equal(design.front.replace('♥', 'O') + '-' + design.side, name)
      assert.ok(unzipSync(files[name + '.3mf'])['3D/3dmodel.model'].length)
    }
    writeFileSync(output + 'Ambigram-collection.zip', bytes)
    const canonical = await page.locator('link[rel=canonical]').getAttribute('href')
    assert.equal(canonical, 'https://ambigram.joan.engineer/')
    assert.equal(
      JSON.parse(await page.locator('script[type="application/ld+json"]').textContent()).name,
      'Ambigram',
    )
    for (const [path, content] of [
      ['llms.txt', '# Ambigram'],
      ['index.md', 'LOVE'],
      ['editor/index.md', '3MF'],
      ['robots.txt', 'sitemap.xml'],
      ['sitemap.xml', canonical + 'editor/'],
    ]) {
      const res = await page.request.get(new URL(path, url).href)
      assert.ok(res.ok())
      assert.ok((await res.text()).includes(content), path)
    }
    await page.locator('#film').scrollIntoViewIfNeeded()
    await page.waitForFunction(() => document.querySelector('#film').currentTime > 0)
    await page.locator('#print').evaluate((el) =>
      window.scrollTo({
        top: el.offsetTop + (el.offsetHeight - innerHeight) * 0.42,
        behavior: 'instant',
      }),
    )
    await page.waitForFunction(() => {
      const height = document.querySelector('#height')
      const [layer, total] = (height.textContent.match(/\d+/g) ?? []).map(Number)
      return !height.hidden && layer > 0 && layer < total
    })
    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
    )
    await page.waitForFunction(() => {
      const [layer, total] = document.querySelector('#height').textContent.match(/\d+/g).map(Number)
      return layer === total
    })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(() => document.querySelector('#film').paused)
    await page.setViewportSize({ width: 375, height: 812 })
    await page.reload()
    await page.locator('.explore').first().click()
    await click('Turn the sculpture')
    assert.equal(await page.locator('#turn').getAttribute('data-reading'), 'side')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375)
    await page.setViewportSize({ width: 1440, height: 900 })
    await click('Diamonds')
    await page.waitForFunction(() => document.querySelector('.macro strong').hidden)
    await page.locator('#finishLink').click()
    await ready()
    assert.equal(
      await page.getByRole('button', { name: 'Diamonds', exact: true }).getAttribute('aria-pressed'),
      'true',
    )
    assert.equal(await page.getByLabel('Signature or handle').inputValue(), 'For you ♥')
    await page.goto(url)
    await page.locator('.portraits a').first().click()
    await ready()
    const letters = page.getByRole('group', { name: 'Letters', exact: true })
    assert.equal(await letters.getByText('Pleats').getAttribute('aria-pressed'), 'true')
    await letters.getByText('Ripple').click()
    await ready()
    await page.getByLabel('Repeat in mm').fill('5')
    await page.getByLabel('Repeat in mm').press('Enter')
    await ready()
    await click('Daylight')
    assert.equal(await page.evaluate(() => JSON.parse(localStorage['ambiform:example-7:1']).pitch), 5)
    assert.equal((await currentDesign()).supportColor, '#ed3755')
  }
  await page.close()
  console.log(offline ? 'Offline file passed' : 'Web build passed')
}
let server
try {
  if (process.env.URL) await verify(process.env.URL, false)
  else {
    assert.ok(
      statSync(new URL('../standalone/Ambigram.html', import.meta.url)).size < 2503870,
      'offline file exceeds the previous 20-font bundle',
    )
    await verify(new URL('../standalone/Ambigram.html', import.meta.url).href, true)
    server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
    await verify(server.resolvedUrls.local[0], false)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server?.close()
  if (errors.length) console.error(errors)
}
