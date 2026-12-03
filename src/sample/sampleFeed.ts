// The bundled sample timetable: a GTFS feed written for this project.
// Every agency, route and station in it is invented; it describes no real service.
// The app reads it through the same GTFS reader as an imported feed.

import { formatGtfsTime } from '../core/time.ts'

export const SAMPLE_LABEL = 'Sample timetable, invented for this demo'

/** The rider's trip in the sample: bus 9 from Orchard Ave to Calloway Junction, then the Saltmarsh Line north. */
export const SAMPLE_LEGS = {
  bus: { routeId: 'B9', fromStopId: 'ORCH', toStopId: 'CJ_BUS' },
  rail: { routeId: 'SALT', fromStopId: 'CJ_RAIL', toStopId: 'NGC' },
}

/** The train the sample rider needs on a weekday: 7:45 am from Calloway Junction. */
export const SAMPLE_TARGET_SECONDS = 7 * 3600 + 45 * 60

const hm = (h: number, m: number) => h * 3600 + m * 60

function csv(header: string[], rows: (string | number)[][]): string {
  return [header.join(','), ...rows.map((r) => r.map(String).join(','))].join('\n') + '\n'
}

interface TripSpec {
  id: string
  route: string
  service: string
  headsign: string
  stops: [string, number][]
}

function every(start: number, end: number, step: number): number[] {
  const out: number[] = []
  for (let t = start; t <= end; t += step) out.push(t)
  return out
}

function trips(): TripSpec[] {
  const out: TripSpec[] = []
  const bus = (service: string, deps: number[]) => {
    for (const d of deps) {
      out.push({
        id: `B9-${service}-${formatGtfsTime(d).slice(0, 5).replace(':', '')}-N`,
        route: 'B9',
        service,
        headsign: 'Calloway Junction',
        stops: [
          ['ORCH', d],
          ['MILL', d + hm(0, 8)],
          ['CJ_BUS', d + hm(0, 19)],
        ],
      })
    }
  }
  const busBack = (service: string, deps: number[]) => {
    for (const d of deps) {
      out.push({
        id: `B9-${service}-${formatGtfsTime(d).slice(0, 5).replace(':', '')}-S`,
        route: 'B9',
        service,
        headsign: 'Orchard Ave',
        stops: [
          ['CJ_BUS', d],
          ['MILL', d + hm(0, 11)],
          ['ORCH', d + hm(0, 19)],
        ],
      })
    }
  }
  // `at` is the departure from Calloway Junction.
  const north = (service: string, deps: number[]) => {
    for (const at of deps) {
      out.push({
        id: `SALT-${service}-${formatGtfsTime(at).slice(0, 5).replace(':', '')}-N`,
        route: 'SALT',
        service,
        headsign: 'Northgate College',
        stops: [
          ['PW', at - hm(0, 9)],
          ['CJ_RAIL', at],
          ['ASH', at + hm(0, 7)],
          ['NGC', at + hm(0, 16)],
        ],
      })
    }
  }
  const south = (service: string, deps: number[]) => {
    for (const at of deps) {
      out.push({
        id: `SALT-${service}-${formatGtfsTime(at).slice(0, 5).replace(':', '')}-S`,
        route: 'SALT',
        service,
        headsign: 'Port Wendle',
        stops: [
          ['NGC', at - hm(0, 16)],
          ['ASH', at - hm(0, 9)],
          ['CJ_RAIL', at],
          ['PW', at + hm(0, 9)],
        ],
      })
    }
  }

  // Weekdays: a bus every 15 minutes, a northbound train at :05, :25 and :45.
  bus('WK', every(hm(5, 52), hm(23, 52), hm(0, 15)))
  busBack('WK', every(hm(6, 0), hm(23, 30), hm(0, 30)))
  // The last weekday train is written past midnight on the weekday's own service, as GTFS allows.
  north('WK', [...every(hm(5, 45), hm(23, 45), hm(0, 20)), hm(24, 25)])
  south('WK', every(hm(6, 15), hm(23, 45), hm(0, 30)))

  // Saturdays: a bus every 30 minutes, a northbound train at :45.
  bus('SA', every(hm(6, 22), hm(23, 52), hm(0, 30)))
  busBack('SA', every(hm(7, 0), hm(23, 0), hm(1, 0)))
  north('SA', every(hm(6, 45), hm(23, 45), hm(1, 0)))
  south('SA', every(hm(7, 15), hm(23, 15), hm(1, 0)))

  // The Saturday-night last train is written on Sunday's service at 00:45, the other way GTFS allows.
  north('SU', [hm(0, 45)])
  return out
}

export function sampleFeedFiles(): Map<string, string> {
  const all = trips()
  const files = new Map<string, string>()
  files.set(
    'agency.txt',
    csv(
      ['agency_id', 'agency_name', 'agency_url', 'agency_timezone'],
      [
        ['QT', 'Quillmoor Transit (sample)', 'https://example.org/quillmoor-sample', 'America/Los_Angeles'],
        ['BCR', 'Brindle Coast Rail (sample)', 'https://example.org/brindle-sample', 'America/Los_Angeles'],
      ],
    ),
  )
  files.set(
    'routes.txt',
    csv(
      ['route_id', 'agency_id', 'route_short_name', 'route_long_name', 'route_type'],
      [
        ['B9', 'QT', '9', 'Orchard Loop', 3],
        ['SALT', 'BCR', '', 'Saltmarsh Line', 2],
      ],
    ),
  )
  files.set(
    'stops.txt',
    csv(
      ['stop_id', 'stop_name', 'stop_lat', 'stop_lon'],
      [
        ['ORCH', 'Orchard Ave & Pell St', '0.0100', '0.0100'],
        ['MILL', 'Millrace Rd & 3rd St', '0.0200', '0.0150'],
        ['CJ_BUS', 'Calloway Junction bus bay', '0.0300', '0.0200'],
        ['PW', 'Port Wendle', '0.0200', '0.0300'],
        ['CJ_RAIL', 'Calloway Junction', '0.0301', '0.0201'],
        ['ASH', 'Ashby Fields', '0.0400', '0.0250'],
        ['NGC', 'Northgate College', '0.0500', '0.0300'],
      ],
    ),
  )
  files.set(
    'calendar.txt',
    csv(
      ['service_id', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'start_date', 'end_date'],
      [
        ['WK', 1, 1, 1, 1, 1, 0, 0, '20260101', '20271231'],
        ['SA', 0, 0, 0, 0, 0, 1, 0, '20260101', '20271231'],
        ['SU', 0, 0, 0, 0, 0, 0, 1, '20260101', '20271231'],
      ],
    ),
  )
  // Holidays run the Saturday timetable.
  files.set(
    'calendar_dates.txt',
    csv(
      ['service_id', 'date', 'exception_type'],
      [
        ['WK', '20261225', 2],
        ['SA', '20261225', 1],
        ['WK', '20270101', 2],
        ['SA', '20270101', 1],
      ],
    ),
  )
  files.set('trips.txt', csv(['route_id', 'service_id', 'trip_id', 'trip_headsign'], all.map((t) => [t.route, t.service, t.id, t.headsign])))
  files.set(
    'stop_times.txt',
    csv(
      ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence'],
      all.flatMap((t) => t.stops.map(([stop, s], k) => [t.id, formatGtfsTime(s), formatGtfsTime(s), stop, k + 1])),
    ),
  )
  return files
}
