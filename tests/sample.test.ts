import { describe, expect, it } from 'vitest'
import { explain } from '../src/core/explain.ts'
import { parseFeed } from '../src/core/gtfs.ts'
import { plan } from '../src/core/plan.ts'
import { formatInstant, localParts } from '../src/core/time.ts'
import { SAMPLE_LEGS, SAMPLE_TARGET_SECONDS, sampleFeedFiles } from '../src/sample/sampleFeed.ts'
import { defaultTargetFor } from '../src/core/session.ts'

const feed = parseFeed(sampleFeedFiles())
const LA = feed.timezone

function samplePlan(date: string, walkMinutes = 3, marginMinutes = 5) {
  return plan(feed, { ...SAMPLE_LEGS, date, settings: { walkMinutes, marginMinutes }, defaultTarget: defaultTargetFor(feed, date, SAMPLE_TARGET_SECONDS) })
}

describe('the sample timetable', () => {
  it('names only invented agencies and is read with no notes', () => {
    expect(feed.agencyName).toBe('Quillmoor Transit (sample), Brindle Coast Rail (sample)')
    expect(feed.notes).toEqual([])
  })

  it('on a weekday, the obvious 7:22 bus leaves 1 minute for the 7:45 train, and the app picks the 7:07', () => {
    const p = samplePlan('2026-12-07')
    expect(formatInstant(p.target!.board, LA)).toBe('7:45 am')
    expect(formatInstant(p.obvious!.bus.board, LA)).toBe('7:22 am')
    expect((p.target!.board - p.obvious!.ready) / 60).toBe(1)
    expect(formatInstant(p.recommended!.bus.board, LA)).toBe('7:07 am')
    expect((p.target!.board - p.recommended!.ready) / 60).toBe(16)
    expect(explain(p, LA, '2026-12-07', 5)).toEqual({
      headline: 'Take the 7:07 am bus, not the 7:22 am.',
      detail:
        'The 7:22 am bus puts you on the platform 1 minute before the 7:45 am train, under your 5-minute margin. The 7:07 am bus leaves you 16 minutes.',
    })
  })

  it('with a 1-minute margin the obvious bus is enough', () => {
    const p = samplePlan('2026-12-07', 3, 1)
    expect(p.recommended!.bus.key).toBe(p.obvious!.bus.key)
    expect(explain(p, LA, '2026-12-07', 1).headline).toBe('Take the 7:22 am bus.')
  })

  it('a longer walk inside the station turns the 7:22 into a miss', () => {
    const p = samplePlan('2026-12-07', 5, 0)
    expect(formatInstant(p.obvious!.bus.board, LA)).toBe('7:07 am')
  })

  it('the last weekday bus meets the train written as 24:25 on the same service', () => {
    const p = samplePlan('2026-12-07')
    const last = p.connections.at(-1)!
    expect(formatInstant(last.bus.alight, LA, '2026-12-07')).toBe('12:11 am next day')
    expect(formatInstant(last.train!.board, LA, '2026-12-07')).toBe('12:25 am next day')
    expect(last.train!.serviceDate).toBe('2026-12-07')
    expect(last.buffer! / 60).toBe(11)
  })

  it('the last Saturday bus meets the train written as 00:45 on Sunday service', () => {
    const p = samplePlan('2026-12-12')
    const last = p.connections.at(-1)!
    expect(formatInstant(last.train!.board, LA, '2026-12-12')).toBe('12:45 am next day')
    expect(last.train!.serviceDate).toBe('2026-12-13')
    expect(last.buffer! / 60).toBe(31)
  })

  it('Christmas Day runs the Saturday timetable, and Sunday has no bus', () => {
    const xmas = samplePlan('2026-12-25')
    expect(xmas.connections).toHaveLength(36)
    expect(samplePlan('2026-12-24').connections).toHaveLength(73)
    expect(samplePlan('2026-12-13').connections).toHaveLength(0)
    expect(explain(samplePlan('2026-12-13'), LA, '2026-12-13', 5).headline).toBe('No bus runs on this day.')
  })

  it('the default train is the 7:45 am on the chosen day', () => {
    const p = samplePlan('2026-12-12')
    expect(localParts(p.target!.board, LA)).toEqual({ date: '2026-12-12', seconds: SAMPLE_TARGET_SECONDS })
  })
})
