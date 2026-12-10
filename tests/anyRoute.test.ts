import { describe, expect, it } from 'vitest'
import { parseFeed } from '../src/core/gtfs.ts'
import { plan } from '../src/core/plan.ts'
import { tripEvent } from '../src/core/trip.ts'
import { guessChoice, importedSource, planFor, tripRequest } from '../src/web/model.ts'
import { tinyFeedFiles } from '../scripts/tinySplit.ts'

const BUS = { routeId: 'BUS1', fromStopId: 'A', toStopId: 'X' }
const TRAM = { routeId: 'TRAM', fromStopId: 'P', toStopId: 'Z' }
const SETTINGS = { walkMinutes: 2, marginMinutes: 5 }

/** The test feed plus an express tram, published as its own route, like Caltrain's Limited and Express beside its Local. */
function withExpress() {
  const f = tinyFeedFiles()
  f.set('routes.txt', `${f.get('routes.txt')}EXP,GT,TX,Harbour Express,0\n`)
  f.set('trips.txt', `${f.get('trips.txt')}EXP,S1,e1,Zephyr Point\n`)
  f.set('stop_times.txt', `${f.get('stop_times.txt')}e1,08:50:00,08:50:00,P,1,,\ne1,09:05:00,09:05:00,Z,2,,\n`)
  return parseFeed(f)
}

describe('a train leg that rides any route between its two stops', () => {
  it('offers only the chosen route by default', () => {
    const p = plan(withExpress(), { bus: BUS, rail: TRAM, date: '2026-12-07', settings: SETTINGS })
    expect(p.trains.map((t) => t.tripId)).not.toContain('e1')
  })

  it('offers the other routes too, and says which route each train is on', () => {
    const p = plan(withExpress(), { bus: BUS, rail: { ...TRAM, otherRouteIds: ['EXP'] }, date: '2026-12-07', settings: SETTINGS, targetKey: 'e1@2026-12-07' })
    expect(p.trains.map((t) => [t.tripId, t.routeId])).toEqual([
      ['t1', 'TRAM'],
      ['e1', 'EXP'],
      ['t3', 'TRAM'],
      ['t4', 'TRAM'],
    ])
    expect(p.target!.tripId).toBe('e1')
    // b2 is on the platform at 8:37, 13 minutes before the 8:50 express: enough for a 5-minute margin.
    expect(p.recommended!.bus.tripId).toBe('b2')
  })

  it('is on for an imported feed, and the calendar event names the route of the train', () => {
    const source = importedSource([{ fileName: 'tiny.zip', feed: withExpress() }])
    const choice = { ...guessChoice(source), bus: BUS, rail: TRAM, date: '2026-12-07', targetKey: 'e1@2026-12-07' }
    expect(choice.railAnyRoute).toBe(true)
    const p = planFor(source, choice)
    expect(p.target!.tripId).toBe('e1')
    expect(tripEvent(source.feed, tripRequest(choice), p, { sample: false, stamp: 0 })!.summary).toBe('Bus 1 at 8:15 am, then the 8:50 am Harbour Express train')
    expect(planFor(source, { ...choice, railAnyRoute: false }).trains.map((t) => t.tripId)).not.toContain('e1')
  })
})
