// Property tests for the buffer calculation and the choice of bus.
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { connect, firstTrainAfter, type Ride, type Settings } from '../src/core/plan.ts'

const T0 = 1_796_000_000 // an arbitrary instant; only differences matter

function ride(kind: string, k: number, board: number, alight: number): Ride {
  return { key: `${kind}${k}@d`, tripId: `${kind}${k}`, routeId: kind, serviceDate: '2026-12-07', headsign: '', board, alight }
}

// Buses: arrival times at the station within a six-hour window, any order, duplicates allowed.
const busesArb = fc
  .array(fc.integer({ min: 0, max: 6 * 3600 }), { maxLength: 40 })
  .map((arr) => arr.map((a, k) => ride('bus', k, T0 + a - 1200, T0 + a)))
// Trains: departures in a slightly wider window, sorted, as the planner receives them.
const trainsArb = fc
  .array(fc.integer({ min: -1800, max: 7 * 3600 }), { maxLength: 40 })
  .map((arr) => [...arr].sort((a, b) => a - b).map((d, k) => ride('train', k, T0 + d, T0 + d + 900)))
const settingsArb = fc.record({ walkMinutes: fc.integer({ min: 0, max: 20 }), marginMinutes: fc.integer({ min: 0, max: 30 }) })

describe('buffer at the station', () => {
  it('is the train departure minus bus arrival minus the walk, never negative, to the first train the rider can reach', () => {
    fc.assert(
      fc.property(busesArb, trainsArb, settingsArb, (buses, trains, s) => {
        const { connections } = connect(buses, trains, s, null)
        expect(connections).toHaveLength(buses.length)
        for (const c of connections) {
          expect(c.ready).toBe(c.bus.alight + s.walkMinutes * 60)
          if (c.train) {
            expect(c.buffer).toBe(c.train.board - c.bus.alight - s.walkMinutes * 60)
            expect(c.buffer).toBeGreaterThanOrEqual(0)
            // No train the rider could have caught leaves earlier.
            expect(trains.some((t) => t.board >= c.ready && t.board < c.train!.board)).toBe(false)
          } else {
            expect(c.buffer).toBeNull()
            expect(trains.every((t) => t.board < c.ready)).toBe(true)
          }
        }
      }),
    )
  })

  it('shrinks by exactly the extra walk while the same train is still reachable', () => {
    fc.assert(
      fc.property(busesArb, trainsArb, settingsArb, fc.integer({ min: 1, max: 10 }), (buses, trains, s, extra) => {
        const a = connect(buses, trains, s, null).connections
        const b = connect(buses, trains, { ...s, walkMinutes: s.walkMinutes + extra }, null).connections
        a.forEach((ca, k) => {
          const cb = b[k]!
          expect(cb.bus.key).toBe(ca.bus.key)
          if (ca.train && ca.buffer! >= extra * 60) {
            expect(cb.train!.board).toBe(ca.train.board)
            expect(cb.buffer).toBe(ca.buffer! - extra * 60)
          }
        })
      }),
    )
  })
})

describe('the recommended bus', () => {
  const targetArb = (trains: Ride[]) => (trains.length ? fc.constantFrom(...trains) : fc.constant(null))

  it('is the latest bus that leaves at least the margin before the chosen train', () => {
    fc.assert(
      fc.property(
        busesArb,
        trainsArb.chain((trains) => fc.tuple(fc.constant(trains), targetArb(trains))),
        settingsArb,
        (buses, [trains, target], s) => {
          const p = connect(buses, trains, s, target)
          if (!target) {
            expect(p.recommended).toBeNull()
            return
          }
          const margin = s.marginMinutes * 60
          const ok = p.connections.filter((c) => target.board - c.ready >= margin)
          if (ok.length === 0) {
            expect(p.recommended).toBeNull()
            return
          }
          expect(p.recommended).not.toBeNull()
          expect(target.board - p.recommended!.ready).toBeGreaterThanOrEqual(margin)
          // Every bus arriving later than the recommended one leaves less than the margin.
          for (const c of p.connections) {
            if (c.bus.alight > p.recommended!.bus.alight) expect(target.board - c.ready).toBeLessThan(margin)
          }
        },
      ),
    )
  })

  it('is never later than the obvious bus, the latest one that reaches the platform at all', () => {
    fc.assert(
      fc.property(
        busesArb,
        trainsArb.chain((trains) => fc.tuple(fc.constant(trains), targetArb(trains))),
        settingsArb,
        (buses, [trains, target], s) => {
          const p = connect(buses, trains, s, target)
          if (p.obvious) expect(target!.board - p.obvious.ready).toBeGreaterThanOrEqual(0)
          for (const c of p.connections) {
            if (p.obvious && c.bus.alight > p.obvious.bus.alight) expect(target!.board - c.ready).toBeLessThan(0)
          }
          if (p.recommended) expect(p.recommended.bus.alight).toBeLessThanOrEqual(p.obvious!.bus.alight)
        },
      ),
    )
  })

  it('moves earlier or stays put, never later, when the margin or the walk grows', () => {
    fc.assert(
      fc.property(
        busesArb,
        trainsArb.chain((trains) => fc.tuple(fc.constant(trains), targetArb(trains))),
        settingsArb,
        fc.integer({ min: 0, max: 15 }),
        fc.integer({ min: 0, max: 10 }),
        (buses, [trains, target], s, moreMargin, moreWalk) => {
          const a = connect(buses, trains, s, target).recommended
          const bigger: Settings = { marginMinutes: s.marginMinutes + moreMargin, walkMinutes: s.walkMinutes + moreWalk }
          const b = connect(buses, trains, bigger, target).recommended
          if (!a) expect(b).toBeNull()
          if (a && b) expect(b.bus.alight).toBeLessThanOrEqual(a.bus.alight)
        },
      ),
    )
  })
})

describe('firstTrainAfter', () => {
  it('agrees with a linear scan', () => {
    fc.assert(
      fc.property(trainsArb, fc.integer({ min: -3600, max: 8 * 3600 }), (trains, at) => {
        const expected = trains.find((t) => t.board >= T0 + at) ?? null
        expect(firstTrainAfter(trains, T0 + at)).toBe(expected)
      }),
    )
  })
})
