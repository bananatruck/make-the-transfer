// The recommended trip as a calendar event.

import { minutes } from './explain.ts'
import { routeLabel, type Feed } from './gtfs.ts'
import type { TripEvent } from './ics.ts'
import type { Plan, PlanRequest } from './plan.ts'
import { SAMPLE_LABEL } from '../sample/sampleFeed.ts'
import { formatInstant, wholeMinutes } from './time.ts'

export function busName(feed: Feed, routeId: string): string {
  const r = feed.routes.get(routeId)
  if (!r) return routeId
  return r.shortName ? `Bus ${r.shortName}` : routeLabel(r)
}

export function trainName(feed: Feed, routeId: string): string {
  const r = feed.routes.get(routeId)
  if (!r) return routeId
  return r.longName || routeLabel(r)
}

const stopName = (feed: Feed, id: string) => feed.stops.get(id)?.name ?? id

export function tripEvent(
  feed: Feed,
  req: Pick<PlanRequest, 'bus' | 'rail' | 'date' | 'settings'>,
  p: Plan,
  opts: { sample: boolean; stamp: number },
): TripEvent | null {
  const c = p.recommended
  const train = p.target
  if (!c || !train) return null
  const t = (epoch: number) => formatInstant(epoch, feed.timezone, req.date)
  const bus = busName(feed, req.bus.routeId)
  // The train's own route: with other routes allowed, the target may be a Limited when the leg names the Local.
  const line = trainName(feed, train.routeId)
  const description = [
    `${bus} leaves ${stopName(feed, req.bus.fromStopId)} at ${t(c.bus.board)} and reaches ${stopName(feed, req.bus.toStopId)} at ${t(c.bus.alight)}.`,
    `Walk ${minutes(req.settings.walkMinutes)} to the platform: ${minutes(wholeMinutes(train.board - c.ready))} on the platform at ${stopName(feed, req.rail.fromStopId)} before the ${t(train.board)} train.`,
    `The train reaches ${stopName(feed, req.rail.toStopId)} at ${t(train.alight)}.`,
    `Your margin: ${minutes(req.settings.marginMinutes)}. Times come from the timetable, not live tracking.`,
  ]
  if (opts.sample) description.push(`${SAMPLE_LABEL}.`)
  return {
    uid: `${c.bus.key}+${train.key}@make-the-transfer`,
    start: c.bus.board,
    end: train.alight,
    stamp: opts.stamp,
    summary: `${bus} at ${t(c.bus.board)}, then the ${t(train.board)} ${line} train`,
    location: stopName(feed, req.bus.fromStopId),
    description: description.join('\n'),
    alarmMinutes: 10,
  }
}
