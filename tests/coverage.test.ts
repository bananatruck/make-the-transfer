import { describe, expect, it } from 'vitest'
import { explain } from '../src/core/explain.ts'
import { mergeFeeds, parseFeed, serviceRange } from '../src/core/gtfs.ts'
import { plan } from '../src/core/plan.ts'
import { formatIsoDate } from '../src/core/time.ts'
import { defaultDate } from '../src/web/model.ts'
import { tinyFeedFiles, tinyFeedSplit } from '../scripts/tinySplit.ts'

const BUS = { routeId: 'BUS1', fromStopId: 'A', toStopId: 'X' }
const TRAM = { routeId: 'TRAM', fromStopId: 'P', toStopId: 'Z' }
const SETTINGS = { walkMinutes: 2, marginMinutes: 5 }

/** The test feed with its calendar ending on Saturday 12 December 2026, as a published feed eventually expires. */
function expiring() {
  const f = tinyFeedFiles()
  f.set('calendar.txt', f.get('calendar.txt')!.replaceAll('20261231', '20261212'))
  return parseFeed(f)
}

describe('how long a timetable covers', () => {
  it('runs from the first to the last day a trip runs, after calendar_dates.txt', () => {
    expect(serviceRange(parseFeed(tinyFeedFiles()))).toEqual({ first: '2026-01-01', last: '2026-12-31' })
    expect(serviceRange(expiring())).toEqual({ first: '2026-01-01', last: '2026-12-12' })
    expect(serviceRange(expiring(), ['TRAM'])).toEqual({ first: '2026-01-01', last: '2026-12-12' })
    expect(serviceRange(expiring(), ['NO-SUCH-ROUTE'])).toBeNull()
  })

  it('is counted per feed after two feeds are merged', () => {
    const { bus, rail } = tinyFeedSplit()
    rail.set('calendar.txt', rail.get('calendar.txt')!.replaceAll('20261231', '20270331'))
    const merged = mergeFeeds([parseFeed(bus), parseFeed(rail)])
    expect(serviceRange(merged, ['1:BUS1'])!.last).toBe('2026-12-31')
    expect(serviceRange(merged, ['2:BUS1'])!.last).toBe('2027-03-31')
  })

  it('an expired timetable opens on its last weekday with a bus, not on an empty today', () => {
    expect(defaultDate(expiring(), BUS, new Date('2027-02-10T17:00:00Z'))).toBe('2026-12-11')
    // A current one still opens today.
    expect(defaultDate(expiring(), BUS, new Date('2026-12-07T17:00:00Z'))).toBe('2026-12-07')
  })

  it('says what the timetable covers when the day is outside it', () => {
    const feed = expiring()
    const p = plan(feed, { bus: BUS, rail: TRAM, date: '2027-01-05', settings: SETTINGS })
    const range = serviceRange(feed, ['BUS1'])
    expect(explain(p, feed.timezone, '2027-01-05', 5, { bus: range })).toEqual({
      headline: 'This timetable covers Thu, Jan 1, 2026 to Sat, Dec 12, 2026.',
      detail: 'No bus runs on Tue, Jan 5, 2027, which is after it ends. Pick a day in that range, or get a newer timetable from the agency.',
    })
  })

  it('still says no bus runs on a day inside the timetable with no bus, and names the range', () => {
    const feed = expiring()
    const p = plan(feed, { bus: BUS, rail: TRAM, date: '2026-12-06', settings: SETTINGS })
    expect(explain(p, feed.timezone, '2026-12-06', 5, { bus: serviceRange(feed, ['BUS1']) })).toEqual({
      headline: 'No bus runs on this day.',
      detail: 'Pick another day. This timetable covers Thu, Jan 1, 2026 to Sat, Dec 12, 2026.',
    })
  })

  it('formats a date for people', () => {
    expect(formatIsoDate('2026-11-14')).toBe('Sat, Nov 14, 2026')
  })
})
