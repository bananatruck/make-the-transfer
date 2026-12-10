// Matches each bus to the train it connects to, and picks the latest bus that still leaves the rider's margin.
// All comparisons are between absolute instants (seconds since the epoch), so a train written as 24:25:00 on
// Monday's service and one written as 00:25:00 on Tuesday's are the same train at the same moment.

import { routeLabel, serviceRuns, type Feed } from './gtfs.ts'
import { addDays, gtfsInstant, type IsoDate } from './time.ts'

export interface Leg {
  routeId: string
  /** Where the rider boards. */
  fromStopId: string
  /** Where the rider gets off. */
  toStopId: string
  /**
   * Further routes the rider will also take between the same two stops. Caltrain publishes its Local, Limited and
   * Express trains as separate routes; a rider going from one station to another can take any of them.
   */
  otherRouteIds?: string[]
}

export interface Ride {
  /** Unique within a plan: trip id and service date. */
  key: string
  tripId: string
  /** The route the trip runs on, which may be one of the leg's other routes. */
  routeId: string
  serviceDate: IsoDate
  headsign: string
  board: number
  alight: number
}

export interface Settings {
  /** Minutes from getting off the bus to standing on the train platform. */
  walkMinutes: number
  /** Minutes the rider wants to spare on the platform. */
  marginMinutes: number
}

export interface Connection {
  bus: Ride
  /** When the rider is on the platform: bus arrival plus the walk. */
  ready: number
  /** The first train leaving at or after `ready`, the one this bus connects to on paper. */
  train: Ride | null
  /** Seconds between `ready` and that train leaving; never negative. */
  buffer: number | null
}

export interface Plan {
  connections: Connection[]
  /** Trains the rider may choose as the one they need. */
  trains: Ride[]
  target: Ride | null
  /** The latest bus that reaches the platform before the target train at all. */
  obvious: Connection | null
  /** The latest bus that reaches the platform at least the margin before the target train. */
  recommended: Connection | null
  /** Trips left out because the feed gives no time at the stop the rider uses. */
  untimed: number
}

/** Every ride on a leg for one service date, in boarding order. */
export function ridesOn(feed: Feed, leg: Leg, date: IsoDate): { rides: Ride[]; untimed: number } {
  const rides: Ride[] = []
  let untimed = 0
  const routes = new Set([leg.routeId, ...(leg.otherRouteIds ?? [])])
  for (const trip of feed.trips.values()) {
    if (!routes.has(trip.routeId) || !serviceRuns(feed, trip.serviceId, date)) continue
    const list = feed.stopTimes.get(trip.id)
    if (!list) continue
    const i = list.findIndex((st) => st.stopId === leg.fromStopId && st.pickupType !== 1)
    if (i < 0) continue
    const j = list.findIndex((st, k) => k > i && st.stopId === leg.toStopId && st.dropOffType !== 1)
    if (j < 0) continue
    const board = list[i]!.departure ?? list[i]!.arrival
    const alight = list[j]!.arrival ?? list[j]!.departure
    if (board === null || alight === null) {
      untimed++
      continue
    }
    rides.push({
      key: `${trip.id}@${date}`,
      tripId: trip.id,
      routeId: trip.routeId,
      serviceDate: date,
      headsign: trip.headsign,
      board: gtfsInstant(date, board, feed.timezone),
      alight: gtfsInstant(date, alight, feed.timezone),
    })
  }
  rides.sort((a, b) => a.board - b.board || a.key.localeCompare(b.key))
  return { rides, untimed }
}

/** The first train in `trains` (sorted by boarding time) leaving at or after `ready`. */
export function firstTrainAfter(trains: Ride[], ready: number): Ride | null {
  let lo = 0
  let hi = trains.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (trains[mid]!.board < ready) lo = mid + 1
    else hi = mid
  }
  return trains[lo] ?? null
}

/** Connect each bus to its train and choose a bus for the target train. */
export function connect(buses: Ride[], trains: Ride[], settings: Settings, target: Ride | null): Omit<Plan, 'trains' | 'untimed'> {
  const walk = Math.round(settings.walkMinutes * 60)
  const margin = Math.round(settings.marginMinutes * 60)
  const sortedBuses = [...buses].sort((a, b) => a.alight - b.alight || a.key.localeCompare(b.key))
  const connections = sortedBuses.map((bus): Connection => {
    const ready = bus.alight + walk
    const train = firstTrainAfter(trains, ready)
    return { bus, ready, train, buffer: train ? train.board - ready : null }
  })
  let obvious: Connection | null = null
  let recommended: Connection | null = null
  if (target) {
    for (const c of connections) {
      const spare = target.board - c.ready
      if (spare >= 0) obvious = c
      if (spare >= margin) recommended = c
    }
  }
  return { connections, target, obvious, recommended }
}

export interface PlanRequest {
  bus: Leg
  rail: Leg
  date: IsoDate
  settings: Settings
  /** Key of the train the rider needs; when absent or not found, `defaultTarget` chooses. */
  targetKey?: string | null
  defaultTarget?: (trains: Ride[]) => Ride | null
}

export function plan(feed: Feed, req: PlanRequest): Plan {
  const { rides: buses, untimed: busUntimed } = ridesOn(feed, req.bus, req.date)
  // Trains of the day before and after too: a bus late in the evening can meet a train the feed lists on the next service day.
  const all: Ride[] = []
  let untimed = busUntimed
  for (const d of [addDays(req.date, -1), req.date, addDays(req.date, 1)]) {
    const r = ridesOn(feed, req.rail, d)
    all.push(...r.rides)
    if (d === req.date) untimed += r.untimed
  }
  all.sort((a, b) => a.board - b.board || a.key.localeCompare(b.key))
  // The trains worth choosing: from the first bus's arrival to two hours after the last.
  const first = Math.min(...buses.map((b) => b.alight))
  const last = Math.max(...buses.map((b) => b.alight))
  const trains = buses.length ? all.filter((t) => t.board >= first && t.board <= last + 2 * 3600) : []
  const target = trains.find((t) => t.key === req.targetKey) ?? req.defaultTarget?.(trains) ?? trains[0] ?? null
  return { ...connect(buses, all, req.settings, target), trains, untimed }
}

export function legLabel(feed: Feed, leg: Leg): string {
  const r = feed.routes.get(leg.routeId)
  return r ? routeLabel(r) : leg.routeId
}
