// What the rider has chosen, and the plan that follows from it.

import { useMemo, useState } from 'react'
import { feedPrefix, firstDate, mergeFeeds, parseFeed, routeEnds, serviceRange, serviceRuns, type Feed, type Route } from '../core/gtfs.ts'
import { plan, type Leg, type Plan } from '../core/plan.ts'
import { defaultTargetFor } from '../core/session.ts'
import { addDays, daysBetween, isIsoDate, localParts, weekday, type IsoDate } from '../core/time.ts'
import { SAMPLE_LEGS, SAMPLE_TARGET_SECONDS, sampleFeedFiles } from '../sample/sampleFeed.ts'

/** One imported GTFS zip. */
export interface FeedFile {
  fileName: string
  feed: Feed
}

export interface Source {
  /** The feed plans are made from: the sample, one imported zip, or a bus agency's and a train agency's zips merged. */
  feed: Feed
  sample: boolean
  /** The imported zips, the bus agency's first; empty for the sample. */
  files: FeedFile[]
}

export const SAMPLE_FEED = parseFeed(sampleFeedFiles())
export const SAMPLE_SOURCE: Source = { feed: SAMPLE_FEED, sample: true, files: [] }

/** A source from one zip, or from a bus zip and a train zip; throws FeedError when the two cannot be merged. */
export function importedSource(files: FeedFile[]): Source {
  return { feed: mergeFeeds(files.map((f) => f.feed)), sample: false, files }
}

/** The routes a leg may use: with two zips, the bus comes from the first and the train from the second. */
export function legRoutes(source: Source, leg: 'bus' | 'rail'): Route[] {
  const all = [...source.feed.routes.values()]
  if (source.files.length < 2) return all
  const prefix = feedPrefix(leg === 'bus' ? 0 : 1)
  return all.filter((r) => r.id.startsWith(prefix))
}

export interface Choice {
  bus: Leg
  rail: Leg
  date: IsoDate
  /** The train the rider picked, if any; when it does not run that day, the train nearest `targetClock` is used. */
  targetKey: string | null
  targetClock: number
  walkMinutes: number
  marginMinutes: number
  /** Also take the train feed's other routes between the same two stations (Caltrain's Limited and Express beside the Local). */
  railAnyRoute?: boolean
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

/**
 * Today in the feed's timezone, or the first later day the bus runs. A timetable that has already ended opens on its
 * last weekday with a bus (or its last day with one), so it shows something true instead of an empty day.
 */
export function defaultDate(feed: Feed, bus: Leg, now: Date = new Date()): IsoDate {
  const today = localParts(Math.floor(now.getTime() / 1000), feed.timezone).date
  const runs = (d: IsoDate) => hasBus(feed, bus, d)
  const soon = firstDate(today, runs, 60)
  if (soon) return soon
  const range = serviceRange(feed, [bus.routeId])
  if (!range) return today
  if (range.first > today) return firstDate(range.first, runs, 60) ?? today
  const span = daysBetween(range.first, range.last) + 1
  const back = (test: (d: IsoDate) => boolean) => {
    for (let k = 0; k < span; k++) if (test(addDays(range.last, -k))) return addDays(range.last, -k)
    return null
  }
  const isWeekday = (d: IsoDate) => weekday(d) >= 1 && weekday(d) <= 5
  return back((d) => isWeekday(d) && runs(d)) ?? back(runs) ?? today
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

/** A first guess at the legs of an imported feed: a bus route and a rail route, each end to end of its longest trip. */
export function guessChoice(source: Source): Choice {
  const { feed } = source
  const busRoutes = legRoutes(source, 'bus')
  const railRoutes = legRoutes(source, 'rail')
  const bus = busRoutes.find((r) => r.type === 3 || (r.type >= 700 && r.type < 800)) ?? busRoutes[0]!
  const rail = railRoutes.find((r) => r.id !== bus.id && [0, 1, 2, 12].includes(r.type)) ?? railRoutes.find((r) => r.id !== bus.id) ?? bus
  const leg = (routeId: string): Leg => ({ routeId, ...routeEnds(feed, routeId) })
  const busLeg = leg(bus.id)
  return {
    bus: busLeg,
    rail: leg(rail.id),
    date: defaultDate(feed, busLeg),
    targetKey: null,
    targetClock: 8 * 3600,
    walkMinutes: 3,
    marginMinutes: 5,
    railAnyRoute: true,
  }
}

/** The train leg as planned: with `railAnyRoute`, every other route of the train's zip rides it too. */
export function railLeg(source: Source, c: Choice): Leg {
  if (!c.railAnyRoute) return c.rail
  const others = legRoutes(source, 'rail')
    .map((r) => r.id)
    .filter((id) => id !== c.rail.routeId && id !== c.bus.routeId)
  return { ...c.rail, otherRouteIds: others }
}

export function planFor(source: Source, c: Choice): Plan {
  return plan(source.feed, {
    bus: c.bus,
    rail: railLeg(source, c),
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
