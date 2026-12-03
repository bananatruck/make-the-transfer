// Browser smoke test of the production build at 1440 and 390 px wide.
// Usage: pnpm build && pnpm smoke   (CHROMIUM_PATH may point at any Chromium or Chrome binary;
// SMOKE_OUT sets where screenshots go, .cache/smoke by default)

import { mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { chromiumPath, serveDist } from './serve.ts'

const repo = join(import.meta.dirname, '..')
const outDir = resolve(process.env.SMOKE_OUT ?? join(repo, '.cache', 'smoke'))
mkdirSync(outDir, { recursive: true })

function check(cond: unknown, message: string): void {
  if (!cond) throw new Error(`smoke check failed: ${message}`)
  console.log(`ok - ${message}`)
}

const answer = (page: Page) => page.locator('#app .answer-text').innerText()

async function scenario(page: Page, base: string, width: number): Promise<void> {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(`${base}?date=2026-12-07`)
  await page.evaluate(() => document.fonts.ready)
  check((await page.locator('h1').innerText()) === 'Make the train, not the one after it', `${width}px: the headline is the outcome`)
  check(await page.locator('.window-sample', { hasText: 'Sample timetable, invented for this demo' }).isVisible(), `${width}px: the hero planner is labelled as sample`)
  check((await page.locator('.window').getAttribute('data-walkthrough')) === 'on', `${width}px: the hero walkthrough runs`)
  await page.screenshot({ path: join(outDir, `landing-${width}.png`) })
  await page.screenshot({ path: join(outDir, `full-${width}.png`), fullPage: true })

  // The walkthrough pauses on request.
  await page.locator('.pill', { hasText: 'Pause the walkthrough' }).click()
  check((await page.locator('.window').getAttribute('data-walkthrough')) === 'off', `${width}px: the walkthrough pauses`)
  await page.locator('.hero-art').screenshot({ path: join(outDir, `hero-${width}.png`) })

  // The planner, keyboard only.
  await page.locator('.skip').focus()
  await page.keyboard.press('Enter')
  check((await answer(page)).includes('Take the 7:07 am bus, not the 7:22 am.'), `${width}px: the planner recommends the 7:07 over the 7:22`)
  await page.locator('#app').screenshot({ path: join(outDir, `planner-${width}.png`) })
  const before = await page.locator('#app .take').boundingBox()
  await page.locator('#margin-less').focus()
  for (let k = 0; k < 4; k++) await page.keyboard.press('Enter')
  check((await answer(page)).includes('Take the 7:22 am bus.'), `${width}px: a 1-minute margin accepts the 7:22`)
  await page.waitForTimeout(600)
  const after = await page.locator('#app .take').boundingBox()
  check(before && after && after.x > before.x, `${width}px: the recommended bus moves to the later one`)
  await page.locator('#app .timeline').screenshot({ path: join(outDir, `timeline-margin1-${width}.png`) })
  for (let k = 0; k < 4; k++) await page.locator('#margin-more').click()

  // The calendar file.
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#ics').click()])
  const ics = readFileSync((await download.path())!, 'utf8')
  check(download.suggestedFilename() === 'make-the-transfer-2026-12-07.ics', `${width}px: the .ics file is named for the day`)
  check(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.includes('DTSTART:20261207T150700Z'), `${width}px: the .ics starts at 7:07 am Pacific`)

  // Import the hand-written GTFS zip; no request may leave the page while it is read.
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.locator('#gtfs').setInputFiles(join(repo, 'tests', 'fixtures', 'tiny-gtfs.zip'))
  await page.locator('.import-status', { hasText: 'Read tiny-gtfs.zip' }).waitFor()
  check(requests.length === 0, `${width}px: importing a feed makes no network request (${requests.join(', ')})`)
  check((await page.locator('.source-banner').innerText()).includes('Your timetable: tiny-gtfs.zip'), `${width}px: the banner names the imported file`)
  check((await page.locator('.feed-notes').innerText()).includes('frequencies.txt'), `${width}px: the import says what it left out`)
  await page.locator('#bus-to').selectOption('X')
  await page.locator('#day').fill('2026-12-07')
  check((await answer(page)).includes('Take the 8:00 am bus, not the 8:15 am.'), `${width}px: the imported feed gives its own recommendation`)
  check((await page.locator('#app .note').innerText()).includes('1 trip has no time'), `${width}px: the untimed trip is reported, not guessed`)
  await page.locator('#app').screenshot({ path: join(outDir, `imported-${width}.png`) })

  // A file that is not a zip is refused with a reason.
  await page.locator('#gtfs').setInputFiles({ name: 'notes.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip') })
  await page.locator('.status-error', { hasText: 'notes.zip cannot be opened' }).waitFor()
  check(true, `${width}px: a broken zip is refused with a reason`)
  await page.locator('.button', { hasText: 'Back to the sample' }).click()
  check((await page.locator('.source-banner').innerText()).includes('Sample timetable'), `${width}px: back to the sample`)

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check(overflow <= 0, `${width}px: no horizontal scrolling (${overflow}px)`)
  check(errors.length === 0, `${width}px: no page errors (${errors.join(' | ')})`)
}

async function reducedMotion(page: Page, base: string): Promise<void> {
  await page.goto(`${base}?date=2026-12-07`)
  check((await page.locator('.window').getAttribute('data-walkthrough')) === 'off', 'reduced motion: the walkthrough does not run')
  check((await page.locator('.pill', { hasText: 'walkthrough' }).count()) === 0, 'reduced motion: no walkthrough control')
  const transition = await page.locator('#app .take').evaluate((el) => getComputedStyle(el).transitionDuration)
  check(transition === '0s', 'reduced motion: the recommended bus does not slide')
}

const { url, server } = await serveDist(join(repo, 'dist'))
const browser = await chromium.launch({ executablePath: chromiumPath() })
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true })
    await scenario(await context.newPage(), url, width)
    await context.close()
  }
  const reduced = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  await reducedMotion(await reduced.newPage(), url)
  await reduced.close()
  const dark = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' })
  const page = await dark.newPage()
  await page.goto(`${url}?date=2026-12-07`)
  await page.screenshot({ path: join(outDir, 'landing-dark-390.png'), fullPage: true })
  await dark.close()
  console.log(`screenshots in ${outDir}`)
} finally {
  await browser.close()
  server.close()
}
