// The sentence the app shows above the timeline: which bus to take and why.

import type { DateRange } from './gtfs.ts'
import type { Plan } from './plan.ts'
import { formatInstant, formatIsoDate, wholeMinutes, type IsoDate } from './time.ts'

export interface Explanation {
  headline: string
  detail: string
}

export function minutes(n: number): string {
  return `${n} ${n === 1 ? 'minute' : 'minutes'}`
}

/** When the bus route's and the train route's trips run, for saying why a day has none. */
export interface Coverage {
  bus?: DateRange | null
  rail?: DateRange | null
}

/** Why no bus (or train) runs: the day is outside the timetable, or the timetable has none that day. */
function noService(what: 'bus' | 'train', whose: string, date: IsoDate, range: DateRange | null | undefined): Explanation {
  const covers = range ? `${whose} covers ${formatIsoDate(range.first)} to ${formatIsoDate(range.last)}.` : ''
  if (range && (date < range.first || date > range.last)) {
    const after = date > range.last
    return {
      headline: covers,
      detail:
        `No ${what} runs on ${formatIsoDate(date)}, which is ${after ? 'after it ends' : 'before it starts'}. Pick a day in that range` +
        (after ? ', or get a newer timetable from the agency.' : '.'),
    }
  }
  const headline = what === 'bus' ? 'No bus runs on this day.' : 'No train to connect to on this day.'
  return { headline, detail: covers ? `Pick another day. ${covers}` : 'Pick another day.' }
}

export function explain(p: Plan, timezone: string, date: IsoDate, marginMinutes: number, coverage: Coverage = {}): Explanation {
  const t = (epoch: number) => formatInstant(epoch, timezone, date)
  if (p.connections.length === 0) return noService('bus', 'This timetable', date, coverage.bus)
  if (!p.target) return noService('train', 'The train timetable', date, coverage.rail)
  const train = `${t(p.target.board)} train`
  // A compound adjective: "your 5-minute margin", not "your 5 minutes margin".
  const margin = `${marginMinutes}-minute`
  const { obvious, recommended } = p
  if (recommended && obvious && recommended.bus.key === obvious.bus.key) {
    const spare = wholeMinutes(p.target.board - recommended.ready)
    return {
      headline: `Take the ${t(recommended.bus.board)} bus.`,
      detail: `It puts you on the platform at ${t(recommended.ready)}, ${minutes(spare)} before the ${train}. That covers your ${margin} margin.`,
    }
  }
  if (recommended && obvious) {
    const tight = wholeMinutes(p.target.board - obvious.ready)
    const spare = wholeMinutes(p.target.board - recommended.ready)
    return {
      headline: `Take the ${t(recommended.bus.board)} bus, not the ${t(obvious.bus.board)}.`,
      detail: `The ${t(obvious.bus.board)} bus puts you on the platform ${minutes(tight)} before the ${train}, under your ${margin} margin. The ${t(recommended.bus.board)} bus leaves you ${minutes(spare)}.`,
    }
  }
  if (obvious) {
    const tight = wholeMinutes(p.target.board - obvious.ready)
    return {
      headline: `No bus leaves you ${minutes(marginMinutes)} for the ${train}.`,
      detail: `The closest is the ${t(obvious.bus.board)} bus, with ${minutes(tight)} on the platform. Lower your margin or choose a later train.`,
    }
  }
  return {
    headline: `No bus reaches the platform before the ${train}.`,
    detail: 'Choose a later train.',
  }
}
