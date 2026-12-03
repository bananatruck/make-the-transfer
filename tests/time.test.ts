import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  addDays,
  daysBetween,
  formatClock,
  formatGtfsTime,
  formatInstant,
  gtfsInstant,
  isValidTimeZone,
  localParts,
  parseGtfsDate,
  parseGtfsTime,
  serviceDayBase,
  weekday,
} from '../src/core/time.ts'

const LA = 'America/Los_Angeles'

describe('GTFS times', () => {
  it('reads hours past 23 as the next morning of the same service day', () => {
    expect(parseGtfsTime('24:25:00')).toBe(24 * 3600 + 25 * 60)
    expect(parseGtfsTime('7:45:00')).toBe(7 * 3600 + 45 * 60)
    expect(parseGtfsTime(' 07:45:30 ')).toBe(7 * 3600 + 45 * 60 + 30)
  })

  it('refuses text that is not a time', () => {
    for (const bad of ['', '7:45', '07:60:00', '07:45:60', 'ab:cd:ef', '-1:00:00']) expect(parseGtfsTime(bad)).toBeNull()
  })

  it('formats and reads back every time up to 47:59:59', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 48 * 3600 - 1 }), (s) => {
        expect(parseGtfsTime(formatGtfsTime(s))).toBe(s)
      }),
    )
  })
})

describe('dates', () => {
  it('reads GTFS dates and refuses impossible ones', () => {
    expect(parseGtfsDate('20261207')).toBe('2026-12-07')
    expect(parseGtfsDate('20260230')).toBeNull()
    expect(parseGtfsDate('2026-12-07')).toBeNull()
  })

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
  })

  it('names the weekday with 0 for Sunday', () => {
    expect(weekday('2026-12-06')).toBe(0)
    expect(weekday('2026-12-07')).toBe(1)
    expect(weekday('2026-12-12')).toBe(6)
  })
})

describe('service day instants', () => {
  it('knows real timezones and refuses made-up ones', () => {
    expect(isValidTimeZone(LA)).toBe(true)
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false)
    expect(isValidTimeZone('')).toBe(false)
  })

  it('puts 07:45:00 at 7:45 local time on an ordinary day', () => {
    const t = gtfsInstant('2026-12-07', 7 * 3600 + 45 * 60, LA)
    expect(new Date(t * 1000).toISOString()).toBe('2026-12-07T15:45:00.000Z')
    expect(localParts(t, LA)).toEqual({ date: '2026-12-07', seconds: 7 * 3600 + 45 * 60 })
  })

  it('puts 24:25:00 at 00:25 on the next calendar day', () => {
    const t = gtfsInstant('2026-12-07', 24 * 3600 + 25 * 60, LA)
    expect(localParts(t, LA)).toEqual({ date: '2026-12-08', seconds: 25 * 60 })
    expect(t).toBe(gtfsInstant('2026-12-08', 25 * 60, LA))
  })

  it('counts from noon minus 12 hours on the day clocks go forward, so morning times stay on the wall clock', () => {
    // 2026-03-08: Los Angeles moves from 2:00 PST to 3:00 PDT.
    const base = serviceDayBase('2026-03-08', LA)
    expect(new Date(base * 1000).toISOString()).toBe('2026-03-08T07:00:00.000Z')
    expect(localParts(base, LA)).toEqual({ date: '2026-03-07', seconds: 23 * 3600 })
    expect(localParts(gtfsInstant('2026-03-08', 7 * 3600 + 45 * 60, LA), LA).seconds).toBe(7 * 3600 + 45 * 60)
  })

  it('counts from noon minus 12 hours on the day clocks go back', () => {
    // 2026-11-01: Los Angeles moves from 2:00 PDT back to 1:00 PST.
    const base = serviceDayBase('2026-11-01', LA)
    expect(localParts(base, LA)).toEqual({ date: '2026-11-01', seconds: 3600 })
    expect(localParts(gtfsInstant('2026-11-01', 7 * 3600 + 45 * 60, LA), LA).seconds).toBe(7 * 3600 + 45 * 60)
  })

  it('a time written past 24:00 on one service day equals the same moment written on the next, away from clock changes', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 360 }), fc.integer({ min: 0, max: 6 * 3600 }), (dayOffset, s) => {
        const d = addDays('2026-04-01', dayOffset)
        fc.pre(serviceDayBase(addDays(d, 1), LA) - serviceDayBase(d, LA) === 86_400)
        expect(gtfsInstant(d, 24 * 3600 + s, LA)).toBe(gtfsInstant(addDays(d, 1), s, LA))
      }),
    )
  })
})

describe('clock text', () => {
  it('writes a 12-hour clock', () => {
    expect(formatClock(0)).toBe('12:00 am')
    expect(formatClock(7 * 3600 + 5 * 60)).toBe('7:05 am')
    expect(formatClock(12 * 3600)).toBe('12:00 pm')
    expect(formatClock(23 * 3600 + 59 * 60 + 59)).toBe('11:59 pm')
  })

  it('marks a time that falls on the next calendar day', () => {
    const t = gtfsInstant('2026-12-07', 24 * 3600 + 25 * 60, LA)
    expect(formatInstant(t, LA, '2026-12-07')).toBe('12:25 am next day')
    expect(formatInstant(t, LA, '2026-12-08')).toBe('12:25 am')
  })
})
