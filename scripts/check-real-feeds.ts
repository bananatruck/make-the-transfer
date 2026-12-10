// Plans one transfer from a bus agency's GTFS zip and a train agency's, the way the app does after "Add the train
// agency's zip", and prints the answer. The feeds are not part of this repository; download them from the agencies.
//
// Usage:
//   node scripts/check-real-feeds.ts <bus.zip> <train.zip> --date 2026-11-12 \
//     --bus-route 296 --bus-from "E Bayshore Rd & Donohoe St" --bus-to "Redwood City Caltrain-Lane A" \
//     --rail-route "Local Weekday" --rail-from "Redwood City Caltrain Northbound" --rail-to "San Francisco Caltrain Northbound" \
//     --train "8:03 am" [--walk 3] [--margin 5] [--any-route]
//
// --any-route lets the train leg take any of the train zip's routes between the two stops, as the app does by default
// (Caltrain publishes Local, Limited and Express as separate routes).
//
// Routes match by short name, long name or the label the app shows. Stops match by name; when several stops share a
// name (two bus bays called "Lane A"), the one the route actually serves in that direction on that date is used.

import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { explain } from '../src/core/explain.ts'
import { feedPrefix, loadGtfsZip, mergeFeeds, routeLabel, routeStops, serviceRange, stopsAfter, type Feed, type Route } from '../src/core/gtfs.ts'
import { plan, ridesOn, type Leg } from '../src/core/plan.ts'
import { defaultTargetFor } from '../src/core/session.ts'
import { formatInstant, isIsoDate, localParts, wholeMinutes } from '../src/core/time.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    date: { type: 'string' },
    'bus-route': { type: 'string' },
    'bus-from': { type: 'string' },
    'bus-to': { type: 'string' },
    'rail-route': { type: 'string' },
    'rail-from': { type: 'string' },
    'rail-to': { type: 'string' },
    train: { type: 'string' },
    walk: { type: 'string', default: '3' },
    margin: { type: 'string', default: '5' },
    'any-route': { type: 'boolean', default: false },
  },
})

function fail(message: string): never {
  console.error(message)
  process.exit(2)
}

const [busZip, railZip] = positionals
if (!busZip || !railZip) fail('Give two zip paths: the bus agency first, then the train agency.')
const date = values.date ?? fail('Give --date YYYY-MM-DD.')
if (!isIsoDate(date)) fail(`--date ${date} is not a date (YYYY-MM-DD).`)
for (const k of ['bus-route', 'bus-from', 'bus-to', 'rail-route', 'rail-from', 'rail-to'] as const) if (!values[k]) fail(`Give --${k}.`)

const files = [busZip, railZip].map((path) => ({ path, feed: null as Feed | null }))
for (const f of files) f.feed = await loadGtfsZip(new Uint8Array(readFileSync(f.path)))
const feed = mergeFeeds(files.map((f) => f.feed!))

function findRoute(index: number, name: string): Route {
  const own = [...feed.routes.values()].filter((r) => r.id.startsWith(feedPrefix(index)))
  const found = own.filter((r) => r.shortName === name || r.longName === name || routeLabel(r) === name)
  if (found.length !== 1) fail(`Route "${name}" matches ${found.length} routes in ${files[index]!.path}.`)
  return found[0]!
}

function findLeg(index: number, route: string, from: string, to: string): Leg {
  const r = findRoute(index, route)
  const stops = routeStops(feed, r.id)
  const named = (name: string, among: string[]) => among.filter((id) => feed.stops.get(id)?.name === name)
  const froms = named(from, stops.map((s) => s.id))
  if (froms.length === 0) fail(`No stop named "${from}" on ${routeLabel(r)}.`)
  // Every pairing of a boarding stop and an alighting stop with those names that some trip runs, busiest first.
  const legs: { leg: Leg; rides: number }[] = []
  for (const f of froms) {
    for (const t of named(to, [...stopsAfter(feed, r.id, f)])) {
      const leg = { routeId: r.id, fromStopId: f, toStopId: t }
      legs.push({ leg, rides: ridesOn(feed, leg, date).rides.length })
    }
  }
  legs.sort((a, b) => b.rides - a.rides)
  if (!legs[0]) fail(`No trip on ${routeLabel(r)} runs from "${from}" to "${to}".`)
  return legs[0].leg
}

const bus = findLeg(0, values['bus-route']!, values['bus-from']!, values['bus-to']!)
const chosenRail = findLeg(1, values['rail-route']!, values['rail-from']!, values['rail-to']!)
const otherRoutes = values['any-route']
  ? [...feed.routes.keys()].filter((id) => id.startsWith(feedPrefix(1)) && id !== chosenRail.routeId)
  : []
const rail = { ...chosenRail, otherRouteIds: otherRoutes }
const settings = { walkMinutes: Number(values.walk), marginMinutes: Number(values.margin) }
const first = plan(feed, { bus, rail, date, settings, defaultTarget: defaultTargetFor(feed, date, 8 * 3600) })
const t = (epoch: number) => formatInstant(epoch, feed.timezone, date)
const wanted = values.train
const target = wanted ? first.trains.find((tr) => t(tr.board) === wanted && tr.routeId === chosenRail.routeId) : first.target
if (wanted && !target) fail(`No train at ${wanted}; the trains this day are ${first.trains.map((tr) => t(tr.board)).join(', ')}.`)
const p = plan(feed, { bus, rail, date, settings, targetKey: target?.key ?? null })

const name = (id: string) => feed.stops.get(id)?.name ?? id
console.log(`Bus:   ${files[0]!.feed!.agencyName} ${routeLabel(feed.routes.get(bus.routeId)!)}, ${name(bus.fromStopId)} to ${name(bus.toStopId)}`)
console.log(
  `Train: ${files[1]!.feed!.agencyName} ${values['any-route'] ? 'any route' : routeLabel(feed.routes.get(rail.routeId)!)}, ${name(rail.fromStopId)} to ${name(rail.toStopId)}`,
)
console.log(`Date ${date}, walk ${settings.walkMinutes} min, margin ${settings.marginMinutes} min, timezone ${feed.timezone}`)
const busRange = serviceRange(feed, [bus.routeId])
const railRange = serviceRange(feed, [rail.routeId])
console.log(`Bus route runs ${busRange?.first} to ${busRange?.last}; train route runs ${railRange?.first} to ${railRange?.last}`)
const e = explain(p, feed.timezone, date, settings.marginMinutes, { bus: busRange, rail: railRange })
console.log(`\n${e.headline}\n${e.detail}\n`)
if (p.target) {
  for (const c of p.connections) {
    if (c.bus.alight < p.target.board - 50 * 60 || c.bus.alight > p.target.board + 12 * 60) continue
    const spare = wholeMinutes(p.target.board - c.ready)
    const mark = c.bus.key === p.recommended?.bus.key ? '  <- take this one' : c.bus.key === p.obvious?.bus.key ? '  <- fine on paper' : ''
    console.log(`  bus ${t(c.bus.board).padStart(8)}  reaches ${t(c.bus.alight).padStart(8)}  on the platform ${t(c.ready).padStart(8)}  ${spare} min before the ${t(p.target.board)}${mark}`)
  }
}
if (values['any-route']) {
  console.log('\nTrains from 7:00 to 9:00 am:')
  for (const tr of p.trains) {
    const s = localParts(tr.board, feed.timezone).seconds
    if (s >= 7 * 3600 && s <= 9 * 3600) console.log(`  ${t(tr.board).padStart(8)}  ${routeLabel(feed.routes.get(tr.routeId)!)}, reaches ${name(rail.toStopId)} at ${t(tr.alight)}`)
  }
}
if (p.untimed) console.log(`\n${p.untimed} trips have no time at one of these stops and are left out.`)
console.log(`\nTrains offered: ${p.trains.length}, from ${p.trains[0] ? t(p.trains[0].board) : '-'} (${p.trains[0] ? localParts(p.trains[0].board, feed.timezone).date : '-'}).`)
