// The calendar file is checked by parsing it back with ical.js, an independent iCalendar parser.
import fc from 'fast-check'
import ICAL from 'ical.js'
import { describe, expect, it } from 'vitest'
import { buildIcs, escapeText, foldLine, type TripEvent } from '../src/core/ics.ts'
import { tripEvent } from '../src/core/trip.ts'
import { parseFeed } from '../src/core/gtfs.ts'
import { plan } from '../src/core/plan.ts'
import { defaultTargetFor } from '../src/core/session.ts'
import { SAMPLE_LEGS, SAMPLE_TARGET_SECONDS, sampleFeedFiles } from '../src/sample/sampleFeed.ts'

const base: TripEvent = {
  uid: 'trip-1@make-the-transfer',
  start: Date.UTC(2026, 11, 7, 15, 7) / 1000,
  end: Date.UTC(2026, 11, 7, 16, 1) / 1000,
  stamp: Date.UTC(2026, 11, 2, 12, 0) / 1000,
  summary: 'Bus 9, then the 7:45 am train',
  location: 'Orchard Ave & Pell St',
  description: 'Walk 3 minutes; margin 5 minutes.\nSample timetable, invented for this demo.',
  alarmMinutes: 10,
}

function parseEvent(text: string) {
  const cal = new ICAL.Component(ICAL.parse(text))
  const vevent = cal.getFirstSubcomponent('vevent')!
  return { cal, vevent, event: new ICAL.Event(vevent) }
}

describe('the .ics file', () => {
  it('parses back to the same event', () => {
    const text = buildIcs(base)
    const { cal, vevent, event } = parseEvent(text)
    expect(cal.getFirstPropertyValue('version')).toBe('2.0')
    expect(event.uid).toBe(base.uid)
    expect(event.summary).toBe(base.summary)
    expect(event.location).toBe(base.location)
    expect(event.description).toBe(base.description)
    expect(event.startDate.toUnixTime()).toBe(base.start)
    expect(event.endDate.toUnixTime()).toBe(base.end)
    expect(vevent.getFirstPropertyValue('dtstamp')!.toString()).toBe('2026-12-02T12:00:00Z')
    const alarm = vevent.getFirstSubcomponent('valarm')!
    expect(alarm.getFirstPropertyValue('trigger')!.toString()).toBe('-PT10M')
  })

  it('uses CRLF line ends and no line longer than 75 octets', () => {
    const text = buildIcs({ ...base, description: 'é'.repeat(200) + ' long; text, with \\ backslash' })
    expect(text.endsWith('\r\n')).toBe(true)
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    for (const line of text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })

  it('round-trips any summary and description through escaping and folding', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme', maxLength: 300 }), fc.string({ maxLength: 120 }), (description, summary) => {
        // iCalendar text cannot carry a bare carriage return; the app's own text never contains one.
        fc.pre(!description.includes('\r') && !summary.includes('\r'))
        const { event } = parseEvent(buildIcs({ ...base, description, summary }))
        expect(event.description ?? '').toBe(description)
        expect(event.summary ?? '').toBe(summary)
      }),
      { numRuns: 300 },
    )
  })

  it('escapes the characters RFC 5545 reserves in text', () => {
    expect(escapeText('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne')
  })

  it('never splits a multi-byte character when folding', () => {
    const folded = foldLine('X:' + '🚌'.repeat(40))
    for (const part of folded.split('\r\n ')) expect(() => new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode(part))).not.toThrow()
    expect(folded.split('\r\n ').join('')).toBe('X:' + '🚌'.repeat(40))
  })
})

describe('the sample trip as a calendar event', () => {
  it('runs from the bus leaving Orchard Ave to the train reaching Northgate College', () => {
    const feed = parseFeed(sampleFeedFiles())
    const date = '2026-12-07'
    const p = plan(feed, { ...SAMPLE_LEGS, date, settings: { walkMinutes: 3, marginMinutes: 5 }, defaultTarget: defaultTargetFor(feed, date, SAMPLE_TARGET_SECONDS) })
    const e = tripEvent(feed, { ...SAMPLE_LEGS, date, settings: { walkMinutes: 3, marginMinutes: 5 } }, p, { sample: true, stamp: base.stamp })!
    const { event } = parseEvent(buildIcs(e))
    // 7:07 am and 8:01 am Pacific standard time.
    expect(event.startDate.toUnixTime()).toBe(Date.UTC(2026, 11, 7, 15, 7) / 1000)
    expect(event.endDate.toUnixTime()).toBe(Date.UTC(2026, 11, 7, 16, 1) / 1000)
    expect(event.summary).toBe('Bus 9 at 7:07 am, then the 7:45 am Saltmarsh Line train')
    expect(event.location).toBe('Orchard Ave & Pell St')
    expect(event.description).toContain('16 minutes on the platform at Calloway Junction')
    expect(event.description).toContain('Sample timetable, invented for this demo')
  })
})
