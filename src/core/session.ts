// Choices the app makes before the rider has chosen: which train to show first.

import type { Feed } from './gtfs.ts'
import type { Ride } from './plan.ts'
import { localParts, type IsoDate } from './time.ts'

/** The train leaving at a given local time on the chosen day, or the first one after it, or the first of all. */
export function defaultTargetFor(feed: Feed, date: IsoDate, secondsOfDay: number) {
  return (trains: Ride[]): Ride | null => {
    const local = trains.map((t) => ({ t, ...localParts(t.board, feed.timezone) }))
    const sameDay = local.filter((x) => x.date === date)
    return sameDay.find((x) => x.seconds >= secondsOfDay)?.t ?? sameDay[0]?.t ?? trains[0] ?? null
  }
}
