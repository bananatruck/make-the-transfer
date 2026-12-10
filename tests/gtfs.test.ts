import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/core/csv.ts'
import { FeedError, loadGtfsZip, parseFeed, routeEnds, routeStops, serviceRuns, stopsAfter } from '../src/core/gtfs.ts'
import { plan } from '../src/core/plan.ts'
import { localParts } from '../src/core/time.ts'
import { ZipError, crc32, readZip } from '../src/core/zip.ts'
import { filesToZip, makeZip } from '../scripts/zipWriter.ts'

const FIXTURE = join(import.meta.dirname, 'fixtures', 'tiny-gtfs')
const NY = 'America/New_York'

function fixtureFiles(): Map<string, string> {
  const m = new Map<string, string>()
  for (const f of readdirSync(FIXTURE)) if (f.endsWith('.txt')) m.set(f, readFileSync(join(FIXTURE, f), 'utf8'))
  return m
}

const BUS = { routeId: 'BUS1', fromStopId: 'A', toStopId: 'X' }
const TRAM = { routeId: 'TRAM', fromStopId: 'P', toStopId: 'Z' }

function clockOf(epoch: number): string {
  const s = localParts(epoch, NY).seconds
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`
}

describe('csv', () => {
  it('reads quoted fields, doubled quotes, CRLF and a byte order mark', () => {
    const t = parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n\r\n3,\n')
    expect(t.header).toEqual(['a', 'b'])
    expect(t.rows).toEqual([
      ['x, y', 'say "hi"'],
      ['3', ''],
    ])
  })

  it('keeps line breaks inside quotes', () => {
    expect(parseCsv('a\n"one\ntwo"\n').rows).toEqual([['one\ntwo']])
  })
})

describe('zip reader', () => {
  it('reads the Info-ZIP fixture and every entry passes its checksum', async () => {
    const files = await readZip(new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'tiny-gtfs.zip'))))
    expect([...files.keys()].sort()).toEqual(readdirSync(FIXTURE).filter((f) => f.endsWith('.txt')).sort())
    expect(new TextDecoder().decode(files.get('routes.txt'))).toBe(readFileSync(join(FIXTURE, 'routes.txt'), 'utf8'))
  })

  it('reads stored and deflated entries', async () => {
    const zip = makeZip([
      { name: 'a.txt', data: 'stored', method: 0 },
      { name: 'b.txt', data: 'deflated '.repeat(50), method: 8 },
    ])
    const files = await readZip(zip)
    expect(new TextDecoder().decode(files.get('a.txt'))).toBe('stored')
    expect(new TextDecoder().decode(files.get('b.txt'))).toBe('deflated '.repeat(50))
  })

  it('refuses a file that is not a zip', async () => {
    await expect(readZip(new TextEncoder().encode('route_id\nB9\n'))).rejects.toThrow(ZipError)
  })

  it('refuses an encrypted entry', async () => {
    await expect(readZip(makeZip([{ name: 'a.txt', data: 'x', flags: 1 }]))).rejects.toThrow(/encrypted/)
  })

  it('refuses an entry whose bytes do not match its checksum', async () => {
    const zip = makeZip([{ name: 'a.txt', data: 'hello world', method: 0 }])
    zip[30 + 'a.txt'.length] = 'j'.charCodeAt(0)
    await expect(readZip(zip)).rejects.toThrow(/checksum/)
  })

  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
})

describe('the synthetic test feed', () => {
  it('reads the same feed from the folder and from the Info-ZIP zip', async () => {
    const fromZip = await loadGtfsZip(new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'tiny-gtfs.zip'))))
    const fromFiles = parseFeed(fixtureFiles())
    expect(fromZip.timezone).toBe(NY)
    expect([...fromZip.trips.keys()]).toEqual([...fromFiles.trips.keys()])
    expect(fromZip.stops.get('A')!.name).toBe('Elm St, north side')
  })

  it('leaves out frequency-based trips and says so, and says it ignores transfers.txt', () => {
    const feed = parseFeed(fixtureFiles())
    expect(feed.trips.has('bf')).toBe(false)
    expect(feed.notes.join(' ')).toMatch(/1 trip in frequencies.txt .* leaves them out/)
    expect(feed.notes.join(' ')).toMatch(/transfers.txt.*ignores them/)
  })

  it('applies calendar_dates.txt: Wednesday 9 December runs the Saturday service instead', () => {
    const feed = parseFeed(fixtureFiles())
    expect(serviceRuns(feed, 'S1', '2026-12-08')).toBe(true)
    expect(serviceRuns(feed, 'S1', '2026-12-09')).toBe(false)
    expect(serviceRuns(feed, 'S2', '2026-12-09')).toBe(true)
    expect(serviceRuns(feed, 'S2', '2026-12-10')).toBe(false)
    expect(serviceRuns(feed, 'S1', '2027-01-04')).toBe(false)
  })

  it('connects each Monday bus to the first train that picks up, across midnight, and counts the untimed trip', () => {
    const feed = parseFeed(fixtureFiles())
    const p = plan(feed, { bus: BUS, rail: TRAM, date: '2026-12-07', settings: { walkMinutes: 2, marginMinutes: 5 }, targetKey: 't1@2026-12-07' })
    const rows = p.connections.map((c) => [c.bus.tripId, c.train?.tripId, c.buffer! / 60])
    // b1 reaches the platform at 8:22; t2 at 8:38 does not pick up, so it connects to t1 at 8:40.
    // b4 arrives at 25:05 (1:05 Tuesday) and meets t4, which Tuesday's service lists at 1:15.
    expect(rows).toEqual([
      ['b1', 't1', 18],
      ['b2', 't1', 3],
      ['b4', 't4', 8],
    ])
    expect(p.connections[2]!.train!.serviceDate).toBe('2026-12-08')
    expect(p.untimed).toBe(1)
    expect(p.target!.tripId).toBe('t1')
    expect(p.obvious!.bus.tripId).toBe('b2')
    expect(p.recommended!.bus.tripId).toBe('b1')
  })

  it('never offers a train going the other way', () => {
    const feed = parseFeed(fixtureFiles())
    const p = plan(feed, { bus: BUS, rail: TRAM, date: '2026-12-07', settings: { walkMinutes: 2, marginMinutes: 5 } })
    expect(p.trains.map((t) => t.tripId)).not.toContain('tr')
    expect(p.trains.map((t) => t.tripId)).not.toContain('t2')
  })

  it('uses the Saturday trips on the exception day', () => {
    const feed = parseFeed(fixtureFiles())
    const p = plan(feed, { bus: BUS, rail: TRAM, date: '2026-12-09', settings: { walkMinutes: 2, marginMinutes: 5 } })
    expect(p.connections.map((c) => [c.bus.tripId, clockOf(c.bus.alight), c.train?.tripId])).toEqual([['bs1', '9:20', 'ts1']])
  })

  it('lists the route stops in travel order', () => {
    const feed = parseFeed(fixtureFiles())
    expect(routeStops(feed, 'BUS1').map((s) => s.id)).toEqual(['A', 'X', 'Q'])
  })

  it('lists the stops of both directions when each direction has its own stop IDs', () => {
    // Like Caltrain, where every station has a northbound and a southbound platform stop.
    const f = fixtureFiles()
    f.set('routes.txt', `${f.get('routes.txt')}RAIL,GT,R,Two Platform Rail,2\n`)
    f.set('stops.txt', `${f.get('stops.txt')}CN,Cove North\nDN,Dock North\nEN,End North\nES,End South\nDS,Dock South\nCS,Cove South\n`)
    f.set('trips.txt', `${f.get('trips.txt')}RAIL,S1,rn,End\nRAIL,S1,rs1,Dock\nRAIL,S1,rs2,Cove\n`)
    f.set(
      'stop_times.txt',
      `${f.get('stop_times.txt')}rn,07:00:00,07:00:00,CN,1,,\nrn,07:10:00,07:10:00,DN,2,,\nrn,07:20:00,07:20:00,EN,3,,\n` +
        `rs1,07:00:00,07:00:00,ES,1,,\nrs1,07:10:00,07:10:00,DS,2,,\nrs2,07:30:00,07:30:00,DS,1,,\nrs2,07:40:00,07:40:00,CS,2,,\n`,
    )
    const feed = parseFeed(f)
    expect(routeStops(feed, 'RAIL').map((s) => s.id)).toEqual(['CN', 'DN', 'EN', 'ES', 'DS', 'CS'])
    // The default leg runs one way, and from a stop the rider can only get off further along that way.
    expect(routeEnds(feed, 'RAIL')).toEqual({ fromStopId: 'CN', toStopId: 'EN' })
    expect([...stopsAfter(feed, 'RAIL', 'DS')]).toEqual(['CS'])
    expect([...stopsAfter(feed, 'RAIL', 'CN')].sort()).toEqual(['DN', 'EN'])
  })

  it('reads a feed zipped inside one folder and notes it', async () => {
    const feed = await loadGtfsZip(filesToZip(fixtureFiles(), 'my-feed/'))
    expect(feed.trips.has('b1')).toBe(true)
    expect(feed.notes[0]).toMatch(/inside the folder "my-feed"/)
  })
})

describe('feeds this app refuses', () => {
  const without = (name: string) => {
    const f = fixtureFiles()
    f.delete(name)
    return f
  }

  it('refuses a feed with a required file missing', () => {
    expect(() => parseFeed(without('stop_times.txt'))).toThrow(FeedError)
  })

  it('refuses a feed that does not say which days trips run', () => {
    const f = without('calendar.txt')
    f.delete('calendar_dates.txt')
    expect(() => parseFeed(f)).toThrow(/neither calendar.txt nor calendar_dates.txt/)
  })

  it('refuses two timezones rather than pick one', () => {
    const f = fixtureFiles()
    f.set('agency.txt', 'agency_id,agency_name,agency_timezone\nA,One,America/New_York\nB,Two,America/Chicago\n')
    expect(() => parseFeed(f)).toThrow(/more than one timezone/)
  })

  it('refuses a timezone the browser does not know', () => {
    const f = fixtureFiles()
    f.set('agency.txt', 'agency_id,agency_name,agency_timezone\nA,One,Mars/Olympus_Mons\n')
    expect(() => parseFeed(f)).toThrow(/does not know/)
  })

  it('refuses a zip holding two feeds', async () => {
    const files = fixtureFiles()
    const zip = makeZip([...files].flatMap(([name, data]) => [{ name: `one/${name}`, data }, { name: `two/${name}`, data }]))
    await expect(loadGtfsZip(zip)).rejects.toThrow(/more than one feed/)
  })
})
