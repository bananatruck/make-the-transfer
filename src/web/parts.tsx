// Small pieces shared by the hero demo and the full planner.

import { explain } from '../core/explain.ts'
import { serviceRange, type Feed } from '../core/gtfs.ts'
import type { Plan } from '../core/plan.ts'
import { formatClock, localParts } from '../core/time.ts'
import { busName, trainName } from '../core/trip.ts'
import type { Choice } from './model.ts'
import { Timeline } from './Timeline.tsx'
import SplitFlapText from './vendor/SplitFlapText/SplitFlapText.tsx'

export function Stepper(props: { id: string; label: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  const { id, label, value, min, max, unit, onChange } = props
  return (
    <div className="stepper" role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} className="field-label">
        {label}
      </span>
      <div className="stepper-row">
        <button type="button" id={`${id}-less`} aria-label={`${label}: one minute less`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          <span aria-hidden="true">-</span>
        </button>
        <output id={id} aria-live="off">
          {value} {unit}
        </output>
        <button type="button" id={`${id}-more`} aria-label={`${label}: one minute more`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <span aria-hidden="true">+</span>
        </button>
      </div>
    </div>
  )
}

/** Keep "5-minute" on one line. */
function noBreak(text: string): string {
  return text.replace(/(\d+)-minute/g, '$1\u2011minute')
}

export function stopName(feed: Feed, id: string): string {
  return feed.stops.get(id)?.name ?? id
}

/** The sentence, the flap board with the bus to take, and the timeline. */
export function Answer({ feed, plan, choice, live = true }: { feed: Feed; plan: Plan; choice: Choice; live?: boolean }) {
  // The timetables' date ranges matter only when the day has no bus or no train, so they are worked out only then.
  const empty = plan.connections.length === 0 || !plan.target
  const e = explain(
    plan,
    feed.timezone,
    choice.date,
    choice.marginMinutes,
    empty ? { bus: serviceRange(feed, [choice.bus.routeId]), rail: serviceRange(feed, [choice.rail.routeId]) } : {},
  )
  const rec = plan.recommended
  const clock = rec ? formatClock(localParts(rec.bus.board, feed.timezone).seconds) : null
  const [hm, ampm] = clock ? clock.split(' ') : ['', '']
  return (
    <div className="answer">
      <div className="answer-head">
        <div className="flap" aria-hidden={!rec}>
          {rec ? (
            <>
              <span className="flap-caption">Take the bus at</span>
              <span className="flap-board">
                <SplitFlapText text={hm!} padTo={hm!.length} align="right" charset="0123456789" loop={false} intro={false} fontSize={40} tileRadius={6} gap={4} tileColor="#151413" textColor="#f7f5f0" flipsPerChar={4} />
                <span className="flap-ampm">{ampm}</span>
              </span>
            </>
          ) : (
            <span className="flap-caption">No bus fits</span>
          )}
        </div>
        <div className="answer-text" role={live ? 'status' : undefined}>
          <p className="answer-headline">{e.headline}</p>
          <p className="answer-detail">{noBreak(e.detail)}</p>
        </div>
      </div>
      <Timeline
        plan={plan}
        timezone={feed.timezone}
        marginMinutes={choice.marginMinutes}
        busLabel={`When each ${busName(feed, choice.bus.routeId)} reaches ${stopName(feed, choice.bus.toStopId)}, then your ${choice.walkMinutes} min walk`}
        trainLabel={`${choice.railAnyRoute ? 'Trains on any route' : `${trainName(feed, choice.rail.routeId)} trains`} leave ${stopName(feed, choice.rail.fromStopId)}`}
        summary={`${e.headline} ${e.detail}`}
      />
    </div>
  )
}
