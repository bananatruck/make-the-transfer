// The sentence the app shows above the timeline: which bus to take and why.

import type { Plan } from './plan.ts'
import { formatInstant, wholeMinutes, type IsoDate } from './time.ts'

export interface Explanation {
  headline: string
  detail: string
}

export function minutes(n: number): string {
  return `${n} ${n === 1 ? 'minute' : 'minutes'}`
}

export function explain(p: Plan, timezone: string, date: IsoDate, marginMinutes: number): Explanation {
  const t = (epoch: number) => formatInstant(epoch, timezone, date)
  if (p.connections.length === 0) {
    return { headline: 'No bus runs on this day.', detail: 'Pick another day.' }
  }
  if (!p.target) {
    return { headline: 'No train to connect to on this day.', detail: 'Pick another day.' }
  }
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
