// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from '../src/web/App.tsx'
import { Planner } from '../src/web/Planner.tsx'

afterEach(cleanup)

/** The live region that says which bus to take. */
const answer = () => screen.getAllByRole('status').find((el) => el.classList.contains('answer-text'))!

describe('the planner', () => {
  it('labels the sample and recommends the 7:07 bus over the 7:22 on a weekday', () => {
    render(<Planner initialDate="2026-12-07" />)
    expect(screen.getByText(/Sample timetable, invented for this demo/)).toBeTruthy()
    const status = answer()
    expect(status.textContent).toContain('Take the 7:07 am bus, not the 7:22 am.')
    expect(status.textContent).toContain('1 minute before the 7:45 am train')
  })

  it('moves to the 7:22 bus when the margin drops to 1 minute, by keyboard', async () => {
    const user = userEvent.setup()
    render(<Planner initialDate="2026-12-07" />)
    const less = screen.getByRole('button', { name: 'Safety margin: one minute less' })
    less.focus()
    for (let k = 0; k < 4; k++) await user.keyboard('{Enter}')
    expect(screen.getByText('1 min', { selector: 'output#margin' })).toBeTruthy()
    expect(answer().textContent).toContain('Take the 7:22 am bus.')
  })

  it('shows each bus with the train it meets and the spare minutes', () => {
    render(<Planner initialDate="2026-12-07" />)
    const rec = screen.getByText('Take this one').closest('tr')!
    const cells = within(rec).getAllByRole('cell').map((c) => c.textContent)
    expect(cells).toEqual(['7:07 amTake this one', '7:26 am', '7:29 am', '7:45 am', '16 minenough'])
    const obvious = screen.getByText('Fine on paper').closest('tr')!
    expect(within(obvious).getAllByRole('cell').map((c) => c.textContent)).toEqual(['7:22 amFine on paper', '7:41 am', '7:44 am', '7:45 am', '1 minunder margin'])
  })

  it('offers the calendar file for the recommended trip', () => {
    render(<Planner initialDate="2026-12-07" />)
    expect(screen.getByRole('button', { name: 'Add the 7:07 am trip to my calendar' })).toBeTruthy()
  })

  it('says so when no bus runs, and offers no calendar file', () => {
    render(<Planner initialDate="2026-12-13" />)
    expect(answer().textContent).toContain('No bus runs on this day.')
    expect((screen.getByRole('button', { name: 'No trip to add' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('the landing page', () => {
  it('opens on the outcome and runs the real planner in the hero', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Make the train, not the one after it')
    expect(screen.getAllByText(/Sample timetable, invented for this demo/).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole('link', { name: 'Skip to the planner' })).toBeTruthy()
  })

  it('shows the late train as the feed writes it, computed from the sample', () => {
    render(<App />)
    expect(screen.getByText('Train it meets, written 24:25:00 in the feed')).toBeTruthy()
  })

  it('shows the reader refusing two timezones in its own words', () => {
    render(<App />)
    expect(screen.getByText(/more than one timezone \(America\/Los_Angeles, America\/Denver\)/)).toBeTruthy()
  })
})
