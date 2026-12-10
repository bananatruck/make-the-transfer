import { describe, expect, it } from 'vitest'
import { FeedError, loadGtfsZip, mergeFeeds, parseFeed, type Feed } from '../src/core/gtfs.ts'
import { plan, type Plan } from '../src/core/plan.ts'
import { tinyFeedFiles, tinyFeedSplit } from '../scripts/tinySplit.ts'
import { filesToZip } from '../scripts/zipWriter.ts'

const SETTINGS = { walkMinutes: 2, marginMinutes: 5 }

/** A plan in times only, so plans over differently named IDs can be compared. */
function times(p: Plan) {
  return {
    connections: p.connections.map((c) => [c.bus.board, c.bus.alight, c.ready, c.train?.board ?? null, c.buffer]),
    trains: p.trains.map((t) => [t.board, t.alight, t.headsign]),
    target: p.target?.board,
    obvious: p.obvious?.bus.board,
    recommended: p.recommended?.bus.board,
    untimed: p.untimed,
  }
}

async function split(): Promise<{ bus: Feed; rail: Feed }> {
  const { bus, rail } = tinyFeedSplit()
  return { bus: await loadGtfsZip(filesToZip(bus)), rail: await loadGtfsZip(filesToZip(rail)) }
}

describe('a bus zip and a train zip from two agencies', () => {
  it('reuse the same IDs, as separate agencies do', async () => {
    const { bus, rail } = await split()
    expect(bus.routes.has('BUS1') && rail.routes.has('BUS1')).toBe(true)
    expect(bus.stops.get('A')!.name).not.toBe(rail.stops.get('A')!.name)
    expect(bus.trips.has('b1') && rail.trips.has('b1')).toBe(true)
  })

  it('merge into one feed that gives the same plan as the single feed, on every day of a week', async () => {
    const { bus, rail } = await split()
    const merged = mergeFeeds([bus, rail])
    const single = parseFeed(tinyFeedFiles())
    expect(merged.timezone).toBe(single.timezone)
    expect(merged.stops.get('2:A')!.name).toBe('Gullwing Exchange platform')
    expect(merged.stops.get('1:A')!.name).toBe('Elm St, north side')
    let compared = 0
    for (const date of ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']) {
      const one = plan(single, { bus: { routeId: 'BUS1', fromStopId: 'A', toStopId: 'X' }, rail: { routeId: 'TRAM', fromStopId: 'P', toStopId: 'Z' }, date, settings: SETTINGS })
      const two = plan(merged, { bus: { routeId: '1:BUS1', fromStopId: '1:A', toStopId: '1:X' }, rail: { routeId: '2:BUS1', fromStopId: '2:A', toStopId: '2:X' }, date, settings: SETTINGS })
      expect(times(two)).toEqual(times(one))
      compared += one.connections.length
    }
    expect(compared).toBeGreaterThan(5)
  })

  it("keep each file's notes, named by agency", async () => {
    const { bus, rail } = await split()
    const merged = mergeFeeds([bus, rail])
    expect(merged.notes.some((n) => n.startsWith('Gullwing Test Lines (synthetic): ') && n.includes('frequencies.txt'))).toBe(true)
    expect(merged.agencyName).toBe('Gullwing Test Lines (synthetic), Gullwing Test Rail (synthetic)')
  })

  it('are refused, with a plain reason, when the agencies name different timezones', async () => {
    const { bus, rail } = tinyFeedSplit()
    rail.set('agency.txt', 'agency_id,agency_name,agency_url,agency_timezone\nGT,Far Rail,https://example.org/far,America/Chicago\n')
    const feeds = [await loadGtfsZip(filesToZip(bus)), await loadGtfsZip(filesToZip(rail))]
    expect(() => mergeFeeds(feeds)).toThrow(FeedError)
    expect(() => mergeFeeds(feeds)).toThrow(
      'Gullwing Test Lines (synthetic) keeps time in America/New_York and Far Rail in America/Chicago. This app plans in one timezone and will not convert between them.',
    )
  })
})
