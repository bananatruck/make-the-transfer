// What the rider has chosen, and the plan that follows from it.

import { useMemo, useState } from 'react'
import { firstDate, parseFeed, routeStops, serviceRuns, type Feed } from '../core/gtfs.ts'
import { plan, type Leg, type Plan } from '../core/plan.ts'
import { defaultTargetFor } from '../core/session.ts'
import { isIsoDate, localParts, type IsoDate } from '../core/time.ts'
import { SAMPLE_LEGS, SAMPLE_TARGET_SECONDS, sampleFeedFiles } from '../sample/sampleFeed.ts'

export interface Source {
  feed: Feed
  sample: boolean
  /** File name of an imported feed. */
  fileName?: string
}

export const SAMPLE_FEED = parseFeed(sampleFeedFiles())
export const SAMPLE_SOURCE: Source = { feed: SAMPLE_FEED, sample: true }

export interface Choice {
  bus: Leg
  rail: Leg
  date: IsoDate
  /** The train the rider picked, if any; when it does not run that day, the train nearest `targetClock` is used. */
  targetKey: string | null
  targetClock: number
  walkMinutes: number
  marginMinutes: number
}

function hasBus(feed: Feed, leg: Leg, date: IsoDate): boolean {
  for (const t of feed.trips.values()) {
    if (t.routeId === leg.routeId && serviceRuns(feed, t.serviceId, date)) {
      const list = feed.stopTimes.get(t.id) ?? []
      const i = list.findIndex((s) => s.stopId === leg.fromStopId)
      if (i >= 0 && list.slice(i + 1).some((s) => s.stopId === leg.toStopId)) return true
    }
  }
  return false
}

/** Today in the feed's timezone, or the first later day the bus runs. */
export function defaultDate(feed: Feed, bus: Leg, now: Date = new Date()): IsoDate {
  const today = localParts(Math.floor(now.getTime() / 1000), feed.timezone).date
  return firstDate(today, (d) => hasBus(feed, bus, d), 60) ?? today
}

export function sampleChoice(date?: IsoDate): Choice {
  return {
    ...SAMPLE_LEGS,
    date: date && isIsoDate(date) ? date : defaultDate(SAMPLE_FEED, SAMPLE_LEGS.bus),
    targetKey: null,
    targetClock: SAMPLE_TARGET_SECONDS,
    walkMinutes: 3,
    marginMinutes: 5,
  }
}

/** A first guess at the legs of an imported feed: a bus route and a rail route, first stop to last. */
export function guessChoice(feed: Feed): Choice {
  const routes = [...feed.routes.values()]
  const bus = routes.find((r) => r.type === 3 || (r.type >= 700 && r.type < 800)) ?? routes[0]!
  const rail = routes.find((r) => r.id !== bus.id && [0, 1, 2, 12].includes(r.type)) ?? routes.find((r) => r.id !== bus.id) ?? bus
  const leg = (routeId: string): Leg => {
    const stops = routeStops(feed, routeId)
    return { routeId, fromStopId: stops[0]?.id ?? '', toStopId: stops.at(-1)?.id ?? '' }
  }
  const busLeg = leg(bus.id)
  return {
    bus: busLeg,
    rail: leg(rail.id),
    date: defaultDate(feed, busLeg),
    targetKey: null,
    targetClock: 8 * 3600,
    walkMinutes: 3,
    marginMinutes: 5,
  }
}

export function planFor(source: Source, c: Choice): Plan {
  return plan(source.feed, {
    bus: c.bus,
    rail: c.rail,
    date: c.date,
    settings: { walkMinutes: c.walkMinutes, marginMinutes: c.marginMinutes },
    targetKey: c.targetKey,
    defaultTarget: defaultTargetFor(source.feed, c.date, c.targetClock),
  })
}

export function useTransfer(initial: Choice, source: Source = SAMPLE_SOURCE) {
  const [choice, setChoice] = useState(initial)
  const p = useMemo(() => planFor(source, choice), [source, choice])
  const update = (patch: Partial<Choice>) => setChoice((c) => ({ ...c, ...patch }))
  return { choice, setChoice, update, plan: p }
}

/** The parts of a choice a calendar event needs. */
export function tripRequest(c: Choice) {
  return { bus: c.bus, rail: c.rail, date: c.date, settings: { walkMinutes: c.walkMinutes, marginMinutes: c.marginMinutes } }
}
