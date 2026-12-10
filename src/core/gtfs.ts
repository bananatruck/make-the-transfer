// Reads the parts of a GTFS schedule feed this app needs, and says plainly what it leaves out.
// Anything the app cannot use correctly is refused (FeedError) or left out with a note; nothing is guessed.

import { csvObjects } from './csv.ts'
import { addDays, daysBetween, isValidTimeZone, parseGtfsDate, parseGtfsTime, weekday, type IsoDate } from './time.ts'
import { readZip } from './zip.ts'

export class FeedError extends Error {
  readonly problems: string[]
  constructor(problems: string[]) {
    super(problems.join(' '))
    this.problems = problems
  }
}

export interface Route {
  id: string
  shortName: string
  longName: string
  type: number
}

export interface Stop {
  id: string
  name: string
}

export interface Trip {
  id: string
  routeId: string
  serviceId: string
  headsign: string
}

export interface StopTime {
  stopId: string
  sequence: number
  /** Seconds from the service day's reference point, or null when the feed leaves the time blank. */
  arrival: number | null
  departure: number | null
  /** 1 means no pickup (you cannot board here). */
  pickupType: number
  /** 1 means no drop-off (you cannot get off here). */
  dropOffType: number
}

export interface ServiceCalendar {
  /** Index 0 is Sunday. */
  days: boolean[]
  start: IsoDate
  end: IsoDate
}

export interface Feed {
  agencyName: string
  timezone: string
  routes: Map<string, Route>
  stops: Map<string, Stop>
  trips: Map<string, Trip>
  /** Each trip's stop times in stop_sequence order. */
  stopTimes: Map<string, StopTime[]>
  calendars: Map<string, ServiceCalendar>
  /** Per service, dates added (1) or removed (2) by calendar_dates.txt. */
  exceptions: Map<string, Map<IsoDate, 1 | 2>>
  /** What the app left out or ignored, in plain words. */
  notes: string[]
}

const REQUIRED: Record<string, string[]> = {
  'agency.txt': ['agency_timezone'],
  'stops.txt': ['stop_id'],
  'routes.txt': ['route_id'],
  'trips.txt': ['route_id', 'service_id', 'trip_id'],
  'stop_times.txt': ['trip_id', 'stop_sequence'],
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

export function parseFeed(files: Map<string, string>): Feed {
  const problems: string[] = []
  const notes: string[] = []
  for (const [name, cols] of Object.entries(REQUIRED)) {
    if (!files.has(name)) problems.push(`The feed has no ${name}.`)
    else {
      const { columns } = csvObjects(files.get(name)!.split(/\r?\n/, 1)[0] ?? '')
      const missing = cols.filter((c) => !columns.has(c))
      if (missing.length) problems.push(`${name} has no ${missing.join(', ')} column.`)
    }
  }
  if (!files.has('calendar.txt') && !files.has('calendar_dates.txt')) {
    problems.push('The feed has neither calendar.txt nor calendar_dates.txt, so it does not say which days trips run.')
  }
  if (problems.length) throw new FeedError(problems)

  const agencies = csvObjects(files.get('agency.txt')!).rows
  const zones = [...new Set(agencies.map((a) => a.agency_timezone ?? ''))]
  if (zones.length === 0) throw new FeedError(['agency.txt lists no agency.'])
  if (zones.length > 1) {
    throw new FeedError([`agency.txt names more than one timezone (${zones.join(', ')}); GTFS requires one, and this app will not pick.`])
  }
  const timezone = zones[0]!
  if (!isValidTimeZone(timezone)) throw new FeedError([`agency.txt names the timezone "${timezone}", which this browser does not know.`])

  const routes = new Map<string, Route>()
  for (const r of csvObjects(files.get('routes.txt')!).rows) {
    routes.set(r.route_id!, {
      id: r.route_id!,
      shortName: r.route_short_name ?? '',
      longName: r.route_long_name ?? '',
      type: Number(r.route_type ?? '3'),
    })
  }

  const stops = new Map<string, Stop>()
  for (const s of csvObjects(files.get('stops.txt')!).rows) {
    stops.set(s.stop_id!, { id: s.stop_id!, name: s.stop_name || s.stop_id! })
  }

  // Trips defined by headway would need expanding into individual departures; leave them out rather than guess.
  const frequencyTrips = new Set<string>()
  if (files.has('frequencies.txt')) {
    for (const f of csvObjects(files.get('frequencies.txt')!).rows) if (f.trip_id) frequencyTrips.add(f.trip_id)
    if (frequencyTrips.size) {
      notes.push(
        `${plural(frequencyTrips.size, 'trip')} in frequencies.txt run "every N minutes" rather than at listed times; this app does not expand them and leaves them out.`,
      )
    }
  }

  const trips = new Map<string, Trip>()
  for (const t of csvObjects(files.get('trips.txt')!).rows) {
    if (frequencyTrips.has(t.trip_id!)) continue
    if (!routes.has(t.route_id!)) continue
    trips.set(t.trip_id!, { id: t.trip_id!, routeId: t.route_id!, serviceId: t.service_id!, headsign: t.trip_headsign ?? '' })
  }

  const stopTimes = new Map<string, StopTime[]>()
  let badTimes = 0
  let noStop = 0
  for (const st of csvObjects(files.get('stop_times.txt')!).rows) {
    const list = stopTimes.get(st.trip_id!) ?? (trips.has(st.trip_id!) ? [] : null)
    if (!list) continue
    if (!st.stop_id) {
      // GTFS-Flex rows name a zone (location_id) instead of a stop.
      noStop++
      continue
    }
    const arrival = st.arrival_time ? parseGtfsTime(st.arrival_time) : null
    const departure = st.departure_time ? parseGtfsTime(st.departure_time) : null
    if ((st.arrival_time && arrival === null) || (st.departure_time && departure === null)) {
      badTimes++
      continue
    }
    list.push({
      stopId: st.stop_id,
      sequence: Number(st.stop_sequence),
      arrival,
      departure,
      pickupType: Number(st.pickup_type || '0'),
      dropOffType: Number(st.drop_off_type || '0'),
    })
    stopTimes.set(st.trip_id!, list)
  }
  for (const list of stopTimes.values()) list.sort((a, b) => a.sequence - b.sequence)
  if (badTimes) notes.push(`${plural(badTimes, 'stop time')} had a time this app could not read and were left out.`)
  if (noStop) notes.push(`${plural(noStop, 'stop time')} name a zone instead of a stop (GTFS-Flex); this app leaves them out.`)

  const calendars = new Map<string, ServiceCalendar>()
  if (files.has('calendar.txt')) {
    const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    for (const c of csvObjects(files.get('calendar.txt')!).rows) {
      const start = parseGtfsDate(c.start_date ?? '')
      const end = parseGtfsDate(c.end_date ?? '')
      if (!start || !end) {
        notes.push(`Service ${c.service_id} in calendar.txt has an unreadable start or end date and was left out.`)
        continue
      }
      calendars.set(c.service_id!, { days: names.map((d) => c[d] === '1'), start, end })
    }
  }

  const exceptions = new Map<string, Map<IsoDate, 1 | 2>>()
  if (files.has('calendar_dates.txt')) {
    for (const c of csvObjects(files.get('calendar_dates.txt')!).rows) {
      const date = parseGtfsDate(c.date ?? '')
      const type = c.exception_type === '1' ? 1 : c.exception_type === '2' ? 2 : null
      if (!date || !type) continue
      const m = exceptions.get(c.service_id!) ?? new Map<IsoDate, 1 | 2>()
      m.set(date, type)
      exceptions.set(c.service_id!, m)
    }
  }

  if (files.has('transfers.txt')) {
    notes.push('The feed has transfer rules (transfers.txt); this app ignores them and uses the walking time you set.')
  }

  const timed = [...stopTimes.values()].filter((l) => l.length >= 2).length
  if (timed === 0) throw new FeedError(['No trip in this feed has two or more stops with times, so there is nothing to connect.'])

  return {
    agencyName: agencies.map((a) => a.agency_name).filter(Boolean).join(', '),
    timezone,
    routes,
    stops,
    trips,
    stopTimes,
    calendars,
    exceptions,
    notes,
  }
}

/** The prefix `mergeFeeds` puts on every ID from the feed at `index`. */
export function feedPrefix(index: number): string {
  return `${index + 1}:`
}

/**
 * One feed from several agencies' feeds, such as a bus agency's and a train agency's. Agencies number their routes,
 * stops, trips and services independently, so every ID gets its feed's prefix ("1:", "2:") and none can collide.
 * Feeds in different timezones are refused: the plan compares clock times, and converting between zones is not done.
 */
export function mergeFeeds(feeds: Feed[]): Feed {
  if (feeds.length === 1) return feeds[0]!
  const first = feeds[0]!
  const name = (f: Feed) => f.agencyName || 'An agency'
  for (const f of feeds.slice(1)) {
    if (f.timezone !== first.timezone) {
      throw new FeedError([
        `${name(first)} keeps time in ${first.timezone} and ${name(f)} in ${f.timezone}. This app plans in one timezone and will not convert between them.`,
      ])
    }
  }
  const merged: Feed = {
    agencyName: feeds.map((f) => f.agencyName).filter(Boolean).join(', '),
    timezone: first.timezone,
    routes: new Map(),
    stops: new Map(),
    trips: new Map(),
    stopTimes: new Map(),
    calendars: new Map(),
    exceptions: new Map(),
    notes: [],
  }
  feeds.forEach((f, index) => {
    const p = feedPrefix(index)
    for (const r of f.routes.values()) merged.routes.set(p + r.id, { ...r, id: p + r.id })
    for (const s of f.stops.values()) merged.stops.set(p + s.id, { ...s, id: p + s.id })
    for (const t of f.trips.values()) merged.trips.set(p + t.id, { ...t, id: p + t.id, routeId: p + t.routeId, serviceId: p + t.serviceId })
    for (const [tripId, list] of f.stopTimes) merged.stopTimes.set(p + tripId, list.map((st) => ({ ...st, stopId: p + st.stopId })))
    for (const [serviceId, c] of f.calendars) merged.calendars.set(p + serviceId, c)
    for (const [serviceId, m] of f.exceptions) merged.exceptions.set(p + serviceId, m)
    for (const n of f.notes) merged.notes.push(`${name(f)}: ${n}`)
  })
  return merged
}

/** Does a service run on a date, after calendar_dates.txt has added or removed it. */
export function serviceRuns(feed: Feed, serviceId: string, date: IsoDate): boolean {
  const exception = feed.exceptions.get(serviceId)?.get(date)
  if (exception === 1) return true
  if (exception === 2) return false
  const c = feed.calendars.get(serviceId)
  return !!c && date >= c.start && date <= c.end && c.days[weekday(date)] === true
}

export interface DateRange {
  first: IsoDate
  last: IsoDate
}

/**
 * The first and last day on which a trip of the given routes (every route when none are given) runs, after
 * calendar_dates.txt has added and removed days; null when none ever runs.
 */
export function serviceRange(feed: Feed, routeIds?: Iterable<string>): DateRange | null {
  const routes = routeIds ? new Set(routeIds) : null
  const services = new Set<string>()
  for (const t of feed.trips.values()) if ((!routes || routes.has(t.routeId)) && feed.stopTimes.has(t.id)) services.add(t.serviceId)
  let lo: IsoDate | null = null
  let hi: IsoDate | null = null
  const widen = (a: IsoDate, b: IsoDate) => {
    if (lo === null || a < lo) lo = a
    if (hi === null || b > hi) hi = b
  }
  for (const id of services) {
    const c = feed.calendars.get(id)
    if (c) widen(c.start, c.end)
    for (const [date, type] of feed.exceptions.get(id) ?? []) if (type === 1) widen(date, date)
  }
  if (lo === null || hi === null) return null
  const runs = (d: IsoDate) => [...services].some((id) => serviceRuns(feed, id, d))
  const span = daysBetween(lo, hi) + 1
  const first = firstDate(lo, runs, span)
  if (first === null) return null
  let last: IsoDate = hi
  while (last > first && !runs(last)) last = addDays(last, -1)
  return { first, last }
}

/** The first date on or after `from`, within `limit` days, for which `test` holds. */
export function firstDate(from: IsoDate, test: (d: IsoDate) => boolean, limit = 400): IsoDate | null {
  for (let k = 0; k < limit; k++) {
    const d = addDays(from, k)
    if (test(d)) return d
  }
  return null
}

export function routeLabel(r: Route): string {
  if (r.shortName && r.longName) return `${r.shortName} ${r.longName}`
  return r.shortName || r.longName || r.id
}

/**
 * Every stop a route serves, in travel order. The trip with the most stops sets the order; each other trip's stops
 * are slotted in after the stop it reaches them from. A trip sharing no stop with those already listed (the other
 * direction, where a station has one stop per platform) is added after them in its own order.
 */
export function routeStops(feed: Feed, routeId: string): Stop[] {
  const lists: { id: string; stops: string[] }[] = []
  for (const t of feed.trips.values()) {
    if (t.routeId !== routeId) continue
    const list = feed.stopTimes.get(t.id)
    if (list?.length) lists.push({ id: t.id, stops: list.map((st) => st.stopId) })
  }
  lists.sort((a, b) => b.stops.length - a.stops.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const order: string[] = []
  const seen = new Set<string>()
  for (const { stops } of lists) {
    if (stops.every((id) => seen.has(id))) continue
    // Where the next new stop goes: after the last known stop this trip passed, or before the first known stop it
    // reaches later, or at the end when it shares none.
    let at = -1
    for (let k = 0; k < stops.length; k++) {
      const id = stops[k]!
      if (seen.has(id)) {
        at = order.indexOf(id) + 1
        continue
      }
      if (at < 0) {
        const next = stops.slice(k + 1).find((s) => seen.has(s))
        at = next === undefined ? order.length : order.indexOf(next)
      }
      order.splice(at, 0, id)
      seen.add(id)
      at++
    }
  }
  return order.map((id) => feed.stops.get(id) ?? { id, name: id })
}

/** The stops some trip of the route reaches after boarding at `fromStopId`, where it lets riders off. */
export function stopsAfter(feed: Feed, routeId: string, fromStopId: string): Set<string> {
  const out = new Set<string>()
  for (const t of feed.trips.values()) {
    if (t.routeId !== routeId) continue
    const list = feed.stopTimes.get(t.id) ?? []
    const i = list.findIndex((st) => st.stopId === fromStopId && st.pickupType !== 1)
    if (i < 0) continue
    for (let k = i + 1; k < list.length; k++) if (list[k]!.dropOffType !== 1) out.add(list[k]!.stopId)
  }
  return out
}

/** The first and last stop of the route's trip with the most stops: a leg that always runs one way. */
export function routeEnds(feed: Feed, routeId: string): { fromStopId: string; toStopId: string } {
  let best: StopTime[] = []
  for (const t of feed.trips.values()) {
    if (t.routeId !== routeId) continue
    const list = feed.stopTimes.get(t.id) ?? []
    if (list.length > best.length) best = list
  }
  return { fromStopId: best[0]?.stopId ?? '', toStopId: best.at(-1)?.stopId ?? '' }
}

const decoder = new TextDecoder()

/** Unpack a GTFS zip in memory and read it. Files may sit at the top or inside one folder. */
export async function loadGtfsZip(bytes: Uint8Array): Promise<Feed> {
  const raw = await readZip(bytes, (name) => /^([^/]+\/)?[a-z_]+\.txt$/.test(name))
  const top = [...raw.keys()].filter((n) => !n.includes('/'))
  let prefix = ''
  let movedNote: string | null = null
  if (!top.includes('stop_times.txt')) {
    const folders = [...new Set([...raw.keys()].filter((n) => n.endsWith('/stop_times.txt')).map((n) => n.slice(0, n.indexOf('/') + 1)))]
    if (folders.length === 1) {
      prefix = folders[0]!
      movedNote = `The feed files were inside the folder "${prefix.slice(0, -1)}"; they were read from there.`
    } else if (folders.length > 1) {
      throw new FeedError([`The zip holds more than one feed (${folders.join(', ')}); zip one feed at a time.`])
    }
  }
  const files = new Map<string, string>()
  for (const [name, data] of raw) {
    if (prefix ? name.startsWith(prefix) && !name.slice(prefix.length).includes('/') : !name.includes('/')) {
      files.set(name.slice(prefix.length), decoder.decode(data))
    }
  }
  const feed = parseFeed(files)
  if (movedNote) feed.notes.unshift(movedNote)
  return feed
}
