// Splits the hand-written test feed (tests/fixtures/tiny-gtfs) into a bus-only and a rail-only feed, the way a bus
// agency and a train agency publish separately. The rail feed reuses the bus feed's IDs on purpose (route BUS1,
// stops A and X, trips b1 to b4, services S1 and S2), so merging the two must keep them apart.
// Used by tests/merge.test.ts and scripts/smoke.ts.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export const TINY_FEED = join(import.meta.dirname, '..', 'tests', 'fixtures', 'tiny-gtfs')

export function tinyFeedFiles(): Map<string, string> {
  const m = new Map<string, string>()
  for (const f of readdirSync(TINY_FEED)) if (f.endsWith('.txt')) m.set(f, readFileSync(join(TINY_FEED, f), 'utf8'))
  return m
}

const RAIL_IDS: Record<string, string> = { TRAM: 'BUS1', P: 'A', Z: 'X', t1: 'b1', t2: 'b2', t3: 'b3', t4: 'b4', tr: 'bf', ts1: 'bs1' }

function rows(text: string): string[][] {
  return text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l !== '')
    .map((l) => l.split(','))
}

/** Keep the header and the rows `keep` accepts, renaming the given columns through RAIL_IDS when `rename` is set. */
function pick(text: string, keep: (r: Record<string, string>) => boolean, rename: string[] = []): string {
  const [header, ...body] = rows(text)
  const out = [header!.join(',')]
  for (const cells of body) {
    const r = Object.fromEntries(header!.map((h, i) => [h, cells[i] ?? '']))
    if (!keep(r)) continue
    out.push(header!.map((h) => (rename.includes(h) ? (RAIL_IDS[r[h]!] ?? r[h]!) : r[h]!)).join(','))
  }
  return `${out.join('\n')}\n`
}

export function tinyFeedSplit(): { bus: Map<string, string>; rail: Map<string, string> } {
  const f = tinyFeedFiles()
  const tripRoute = new Map(rows(f.get('trips.txt')!).slice(1).map((c) => [c[2]!, c[0]!]))
  const isRail = (tripId: string) => tripRoute.get(tripId) === 'TRAM'
  // Stops.txt has a quoted name with a comma, so it is written out rather than split.
  const bus = new Map<string, string>([
    ['agency.txt', f.get('agency.txt')!],
    ['calendar.txt', f.get('calendar.txt')!],
    ['calendar_dates.txt', f.get('calendar_dates.txt')!],
    ['frequencies.txt', f.get('frequencies.txt')!],
    ['transfers.txt', f.get('transfers.txt')!],
    ['routes.txt', pick(f.get('routes.txt')!, (r) => r.route_id === 'BUS1')],
    ['stops.txt', 'stop_id,stop_name\nA,"Elm St, north side"\nX,Gullwing Exchange bus stand\nQ,Quarry Rd\n'],
    ['trips.txt', pick(f.get('trips.txt')!, (r) => r.route_id === 'BUS1')],
    ['stop_times.txt', pick(f.get('stop_times.txt')!, (r) => !isRail(r.trip_id!))],
  ])
  const rail = new Map<string, string>([
    ['agency.txt', 'agency_id,agency_name,agency_url,agency_timezone\nGT,Gullwing Test Rail (synthetic),https://example.org/gullwing-rail,America/New_York\n'],
    ['calendar.txt', f.get('calendar.txt')!],
    ['calendar_dates.txt', f.get('calendar_dates.txt')!],
    ['routes.txt', pick(f.get('routes.txt')!, (r) => r.route_id === 'TRAM', ['route_id'])],
    ['stops.txt', 'stop_id,stop_name\nA,Gullwing Exchange platform\nX,Zephyr Point\n'],
    ['trips.txt', pick(f.get('trips.txt')!, (r) => r.route_id === 'TRAM', ['route_id', 'trip_id'])],
    ['stop_times.txt', pick(f.get('stop_times.txt')!, (r) => isRail(r.trip_id!), ['trip_id', 'stop_id'])],
  ])
  return { bus, rail }
}
