import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadGtfsZip, parseFeed } from '../src/core/gtfs.ts'
import { sampleFeedFiles } from '../src/sample/sampleFeed.ts'
import { SAMPLE_ZIP_PATH, sampleZip } from '../scripts/make-sample-zip.ts'

describe('public/sample-gtfs.zip', () => {
  it('is up to date with the bundled sample (run node scripts/make-sample-zip.ts if not)', () => {
    expect(Buffer.from(readFileSync(SAMPLE_ZIP_PATH)).equals(Buffer.from(sampleZip()))).toBe(true)
  })

  it('imports to the same feed as the bundled sample', async () => {
    const imported = await loadGtfsZip(new Uint8Array(readFileSync(SAMPLE_ZIP_PATH)))
    const bundled = parseFeed(sampleFeedFiles())
    expect([...imported.trips.keys()]).toEqual([...bundled.trips.keys()])
    expect(imported.stopTimes).toEqual(bundled.stopTimes)
  })
})
