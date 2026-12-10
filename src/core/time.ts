// Time arithmetic for GTFS schedules.
//
// GTFS writes a stop time as hours, minutes and seconds counted from "noon minus 12 hours" on the
// service day, in the agency's timezone. Hours may run past 23: a train at 24:25:00 on Monday's
// service leaves at 00:25 on Tuesday. On most days "noon minus 12 hours" is midnight; on the days
// the clocks change it is an hour off midnight, which is why the rule exists.
// Every instant here is a whole number of seconds since the Unix epoch.

export const SECONDS_PER_DAY = 86_400

/** A calendar date written as YYYY-MM-DD. */
export type IsoDate = string

/** Seconds since the service day's reference point, or null if the text is not a GTFS time. */
export function parseGtfsTime(text: string): number | null {
  const m = /^\s*(\d{1,3}):([0-5]\d):([0-5]\d)\s*$/.exec(text)
  if (!m) return null
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

/** HH:MM:SS with hours past 23 kept, the inverse of parseGtfsTime. */
export function formatGtfsTime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** A GTFS date (YYYYMMDD) as YYYY-MM-DD, or null if it is not a real calendar date. */
export function parseGtfsDate(text: string): IsoDate | null {
  const m = /^\s*(\d{4})(\d{2})(\d{2})\s*$/.exec(text)
  if (!m) return null
  const iso = `${m[1]}-${m[2]}-${m[3]}`
  return isIsoDate(iso) ? iso : null
}

export function isIsoDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!m) return false
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3])
}

function dateToUtcMs(date: IsoDate): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return Date.UTC(y, m - 1, d)
}

function utcMsToDate(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10)
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return utcMsToDate(dateToUtcMs(date) + days * SECONDS_PER_DAY * 1000)
}

/** Whole days from a to b. */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.round((dateToUtcMs(b) - dateToUtcMs(a)) / (SECONDS_PER_DAY * 1000))
}

/** 0 for Sunday through 6 for Saturday. */
export function weekday(date: IsoDate): number {
  return new Date(dateToUtcMs(date)).getUTCDay()
}

const dateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** A calendar date for people: "Sat, Nov 14, 2026". */
export function formatIsoDate(date: IsoDate): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return dateFormat.format(new Date(Date.UTC(y, m - 1, d)))
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formatters.set(timeZone, f)
  }
  return f
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone.trim()) return false
  try {
    formatterFor(timeZone)
    return true
  } catch {
    return false
  }
}

/** The local calendar date and seconds after local midnight of an instant in a timezone. */
export function localParts(epoch: number, timeZone: string): { date: IsoDate; seconds: number } {
  const parts: Record<string, string> = {}
  for (const p of formatterFor(timeZone).formatToParts(new Date(epoch * 1000))) parts[p.type] = p.value
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    seconds: Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second),
  }
}

/** Local time minus UTC, in seconds, at an instant. */
function offsetAt(epoch: number, timeZone: string): number {
  const { date, seconds } = localParts(epoch, timeZone)
  return dateToUtcMs(date) / 1000 + seconds - epoch
}

/**
 * The instant at which the wall clock in a timezone shows a date and time of day.
 * Only used for local noon, which no timezone in use skips or repeats.
 */
export function zonedToEpoch(date: IsoDate, secondsOfDay: number, timeZone: string): number {
  const asIfUtc = dateToUtcMs(date) / 1000 + secondsOfDay
  const first = asIfUtc - offsetAt(asIfUtc, timeZone)
  return asIfUtc - offsetAt(first, timeZone)
}

/** The instant GTFS times on a service day are counted from: local noon minus 12 hours. */
export function serviceDayBase(date: IsoDate, timeZone: string): number {
  return zonedToEpoch(date, 12 * 3600, timeZone) - 12 * 3600
}

/** The instant of a GTFS time on a service day. */
export function gtfsInstant(date: IsoDate, gtfsSeconds: number, timeZone: string): number {
  return serviceDayBase(date, timeZone) + gtfsSeconds
}

/** "7:45 am", "12:25 am", "4:05 pm" for seconds after local midnight. */
export function formatClock(secondsOfDay: number): string {
  const minutes = Math.floor(secondsOfDay / 60) % (24 * 60)
  const h24 = Math.floor(minutes / 60)
  const m = minutes % 60
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'am' : 'pm'}`
}

/** A local clock time for an instant, with a note when it falls on another date than the service day. */
export function formatInstant(epoch: number, timeZone: string, serviceDate?: IsoDate): string {
  const { date, seconds } = localParts(epoch, timeZone)
  const clock = formatClock(seconds)
  if (!serviceDate || date === serviceDate) return clock
  const diff = daysBetween(serviceDate, date)
  if (diff === 1) return `${clock} next day`
  if (diff === -1) return `${clock} day before`
  return `${clock} on ${date}`
}

/** Whole minutes in a span of seconds, rounded toward zero, so 1 min 59 s reads as 1 min. */
export function wholeMinutes(seconds: number): number {
  return Math.trunc(seconds / 60)
}
