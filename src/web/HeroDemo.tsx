// The live planner inside the hero panel. Its walkthrough moves the margin between 1 and 5 minutes so the
// recommended bus can be seen settling on the earlier one; it pauses on request, on any use of the
// controls, and never runs under prefers-reduced-motion.

import { useEffect, useMemo, useState } from 'react'
import { SAMPLE_LABEL } from '../sample/sampleFeed.ts'
import { SAMPLE_FEED, SAMPLE_SOURCE, planFor, sampleChoice, type Choice } from './model.ts'
import { Answer, Stepper } from './parts.tsx'

const STEPS = [1, 5]
const STEP_MS = 3600

function useReducedMotion(): boolean {
  const query = useMemo(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null), [])
  const [reduced, setReduced] = useState(() => query?.matches ?? false)
  useEffect(() => {
    if (!query) return
    const on = () => setReduced(query.matches)
    query.addEventListener('change', on)
    return () => query.removeEventListener('change', on)
  }, [query])
  return reduced
}

export function HeroDemo({ initialDate }: { initialDate?: string }) {
  const reduced = useReducedMotion()
  const [choice, setChoice] = useState<Choice>(() => sampleChoice(initialDate))
  const [paused, setPaused] = useState(false)
  const running = !reduced && !paused
  const plan = useMemo(() => planFor(SAMPLE_SOURCE, choice), [choice])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      setChoice((c) => ({ ...c, marginMinutes: STEPS[(STEPS.indexOf(c.marginMinutes) + 1) % STEPS.length]! }))
    }, STEP_MS)
    return () => clearInterval(id)
  }, [running])

  return (
    <div className="window" data-walkthrough={running ? 'on' : 'off'}>
      <div className="window-bar">
        <span className="window-title">Planner, live</span>
        <span className="window-sample">{SAMPLE_LABEL}</span>
      </div>
      <div className="window-body">
        <div className="hero-controls">
          <Stepper
            id="hero-margin"
            label="Safety margin"
            value={choice.marginMinutes}
            min={0}
            max={30}
            unit="min"
            onChange={(v) => {
              setPaused(true)
              setChoice((c) => ({ ...c, marginMinutes: v }))
            }}
          />
          {!reduced && (
            <button type="button" className="pill" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
              {paused ? 'Play the walkthrough' : 'Pause the walkthrough'}
            </button>
          )}
        </div>
        <Answer feed={SAMPLE_FEED} plan={plan} choice={choice} live={false} />
      </div>
    </div>
  )
}
