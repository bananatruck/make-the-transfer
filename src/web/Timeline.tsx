// The core view: a time axis with the bus arrivals on one line, the trains on another, and the spare
// minutes drawn as the gap between them. Colour is never the only cue: a miss is a ring with a cross and
// the words "under your margin"; a make is a filled dot with a tick.

import { Fragment } from 'react'
import type { Connection, Plan } from '../core/plan.ts'
import { formatClock, localParts, wholeMinutes } from '../core/time.ts'

interface Props {
  plan: Plan
  timezone: string
  marginMinutes: number
  busLabel: string
  trainLabel: string
  summary: string
}

const BEFORE = 50 * 60
const AFTER = 12 * 60

export function verdict(c: Connection, targetBoard: number, marginMinutes: number): 'make' | 'miss' {
  return targetBoard - c.ready >= marginMinutes * 60 ? 'make' : 'miss'
}

function Mark({ kind }: { kind: 'make' | 'miss' }) {
  return (
    <svg className={`mark mark-${kind}`} viewBox="0 0 16 16" aria-hidden="true">
      {kind === 'make' ? (
        <>
          <circle cx="8" cy="8" r="7" />
          <path d="M4.6 8.3 7 10.6l4.4-4.8" />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="6.2" />
          <path d="m5.5 5.5 5 5m0-5-5 5" />
        </>
      )}
    </svg>
  )
}

export function Timeline({ plan, timezone, marginMinutes, busLabel, trainLabel, summary }: Props) {
  const target = plan.target
  if (!target) {
    return (
      <figure className="timeline timeline-empty" aria-label={summary}>
        <p>{summary}</p>
      </figure>
    )
  }
  const start = target.board - BEFORE
  const end = target.board + AFTER
  const x = (t: number) => `${(((t - start) / (end - start)) * 100).toFixed(3)}%`
  const inWindow = (t: number) => t >= start && t <= end
  const buses = plan.connections.filter((c) => inWindow(c.bus.alight) || inWindow(c.ready))
  const trains = plan.connections.length ? uniqueTrains(plan).filter((t) => inWindow(t.board)) : []
  const ticks: number[] = []
  const firstTick = Math.ceil(start / 600) * 600
  for (let t = firstTick; t <= end; t += 600) ticks.push(t)
  const clock = (t: number) => formatClock(localParts(t, timezone).seconds)
  const marginStart = target.board - marginMinutes * 60
  const { obvious, recommended } = plan
  const bar = (c: Connection, kind: 'make' | 'miss', row: string) => {
    const spare = wholeMinutes(target.board - c.ready)
    const left = Math.max(c.ready, start)
    return (
      <div className={`gap gap-${kind} ${row}`} style={{ left: x(left), width: `calc(${x(target.board)} - ${x(left)})` }}>
        <span className="gap-label">
          <Mark kind={kind} />
          {spare} min spare{kind === 'miss' ? ', under your margin' : ''}
        </span>
      </div>
    )
  }

  return (
    <figure className="timeline" role="img" aria-label={summary}>
      <div className="track">
        <div className="target-line" style={{ left: x(target.board) }} aria-hidden="true" />
        <div className="lane-label">{busLabel}</div>
        <div className="lane lane-bus">
          {buses.map((c) => {
            const kind = verdict(c, target.board, marginMinutes)
            return (
              <Fragment key={c.bus.key}>
                <div className="walk" style={{ left: x(c.bus.alight), width: `calc(${x(c.ready)} - ${x(c.bus.alight)})` }} />
                <div className={`bus bus-${kind}`} style={{ left: x(c.bus.alight) }}>
                  <Mark kind={kind} />
                  <span className="bus-time">
                    {clock(c.bus.board).replace(/ (am|pm)$/, '')}
                    <span className="bus-suffix"> bus</span>
                  </span>
                </div>
              </Fragment>
            )
          })}
          {recommended && inWindow(recommended.bus.alight) && (
            <div className="take" style={{ left: x(recommended.bus.alight) }}>
              Take this bus
            </div>
          )}
        </div>
        <div className="lane lane-gap">
          {recommended && bar(recommended, 'make', 'row-a')}
          {obvious && obvious.bus.key !== recommended?.bus.key && bar(obvious, 'miss', 'row-b')}
        </div>
        <div className="lane-label">{trainLabel}</div>
        <div className="lane lane-train">
          <div className="margin-zone" style={{ left: x(Math.max(marginStart, start)), width: `calc(${x(target.board)} - ${x(Math.max(marginStart, start))})` }}>
            <span>{marginMinutes} min margin</span>
          </div>
          {trains.map((t) => (
            <div key={t.key} className={`train${t.key === target.key ? ' train-target' : ''}`} style={{ left: x(t.board) }}>
              <span className="train-time">{clock(t.board)}</span>
            </div>
          ))}
        </div>
        <div className="axis">
          {ticks.map((t) => (
            <span key={t} className="tick" style={{ left: x(t) }}>
              {clock(t).replace(/ (am|pm)$/, '')}
            </span>
          ))}
        </div>
      </div>
    </figure>
  )
}

function uniqueTrains(plan: Plan) {
  const seen = new Map<string, NonNullable<Plan['target']>>()
  for (const t of plan.trains) seen.set(t.key, t)
  for (const c of plan.connections) if (c.train) seen.set(c.train.key, c.train)
  return [...seen.values()].sort((a, b) => a.board - b.board)
}
