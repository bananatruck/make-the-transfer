import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadGtfsZip, parseFeed } from '../src/core/gtfs.ts'
import { listZip, readZip } from '../src/core/zip.ts'
import { sampleFeedFiles } from '../src/sample/sampleFeed.ts'
import { SAMPLE_ZIP_PATH, sampleZip } from '../scripts/make-sample-zip.ts'

describe('public/sample-gtfs.zip', () => {
  // Compare what the zip holds, not its compressed bytes: zlib versions (and so Node versions) deflate the same text differently.
  it('is up to date with the bundled sample (run node scripts/make-sample-zip.ts if not)', async () => {
    const committed = new Uint8Array(readFileSync(SAMPLE_ZIP_PATH))
    const fresh = sampleZip()
    expect(listZip(committed).map((e) => e.name)).toEqual(listZip(fresh).map((e) => e.name))
    const unpack = async (bytes: Uint8Array) => [...(await readZip(bytes))].map(([name, data]) => [name, new TextDecoder().decode(data)])
    expect(await unpack(committed)).toEqual(await unpack(fresh))
  })

  it('imports to the same feed as the bundled sample', async () => {
    const imported = await loadGtfsZip(new Uint8Array(readFileSync(SAMPLE_ZIP_PATH)))
    const bundled = parseFeed(sampleFeedFiles())
    expect([...imported.trips.keys()]).toEqual([...bundled.trips.keys()])
    expect(imported.stopTimes).toEqual(bundled.stopTimes)
  })
})
