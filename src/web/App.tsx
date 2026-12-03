// The landing page and the planner on one route. Every product piece shown here is computed live by the
// same code the planner uses; nothing is a screenshot or a mock.

import { FeedError, firstDate, parseFeed, serviceRuns } from '../core/gtfs.ts'
import { buildIcs } from '../core/ics.ts'
import { formatGtfsTime, formatInstant, serviceDayBase, wholeMinutes } from '../core/time.ts'
import { tripEvent } from '../core/trip.ts'
import { SAMPLE_LABEL, sampleFeedFiles } from '../sample/sampleFeed.ts'
import { HeroDemo } from './HeroDemo.tsx'
import { SAMPLE_FEED, SAMPLE_SOURCE, planFor, sampleChoice, tripRequest } from './model.ts'
import { Planner } from './Planner.tsx'

const REPO = 'https://github.com/bananatruck/make-the-transfer'

function initialDate(): string | undefined {
  if (typeof window === 'undefined') return undefined
  return new URLSearchParams(window.location.search).get('date') ?? undefined
}

/** The reader's own words about a feed it can only partly use, and about one it refuses. */
function readerOutput(): { notes: string[]; refusal: string } {
  const files = sampleFeedFiles()
  files.set('frequencies.txt', 'trip_id,start_time,end_time,headway_secs\nB9-WK-0722-N,07:22:00,09:00:00,600\n')
  files.set('transfers.txt', 'from_stop_id,to_stop_id,transfer_type,min_transfer_time\nCJ_BUS,CJ_RAIL,2,120\n')
  const notes = parseFeed(files).notes
  const bad = sampleFeedFiles()
  bad.set('agency.txt', 'agency_id,agency_name,agency_timezone\nQT,Quillmoor,America/Los_Angeles\nBCR,Brindle,America/Denver\n')
  let refusal = ''
  try {
    parseFeed(bad)
  } catch (e) {
    if (e instanceof FeedError) refusal = e.problems.join(' ')
  }
  return { notes, refusal }
}

function lateNight(date: string) {
  // The weekday service has the train written past 24:00, so use the first weekday on or after the date.
  const weekdayDate = firstDate(date, (d) => serviceRuns(SAMPLE_FEED, 'WK', d)) ?? date
  const choice = sampleChoice(weekdayDate)
  const last = planFor(SAMPLE_SOURCE, choice).connections.at(-1)
  // The time as the feed writes it, counted from its own service day.
  const written = last?.train ? formatGtfsTime(last.train.board - serviceDayBase(last.train.serviceDate, SAMPLE_FEED.timezone)) : ''
  return { choice, last, written }
}

export function App() {
  const date = initialDate()
  const { notes, refusal } = readerOutput()
  const { choice: night, last, written } = lateNight(date ?? sampleChoice().date)
  const choice = sampleChoice(date)
  const p = planFor(SAMPLE_SOURCE, choice)
  const ics = (() => {
    const e = tripEvent(SAMPLE_FEED, tripRequest(choice), p, { sample: true, stamp: p.recommended?.bus.board ?? 0 })
    return e ? buildIcs(e).split('\r\n').filter((l) => /^(BEGIN:VEVENT|DTSTART|DTEND|SUMMARY|LOCATION|TRIGGER)/.test(l)).join('\n') : ''
  })()
  const tz = SAMPLE_FEED.timezone
  const tn = (epoch: number) => formatInstant(epoch, tz, night.date)

  return (
    <>
      <a className="skip" href="#app">
        Skip to the planner
      </a>
      <header className="site-header">
        <a className="wordmark" href="#top">
          <span className="wordmark-dot" aria-hidden="true" />
          Make the Transfer
        </a>
        <nav aria-label="Sections">
          <a href="#how">How it works</a>
          <a href="#example">Example</a>
          <a href="#limits">Limits</a>
        </nav>
        <div className="header-end">
          <a className="quiet-link" href={REPO}>
            Source
          </a>
          <a className="button button-ink button-small" href="#app">
            Open the planner
          </a>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <p className="status-pill">Runs in your browser. Sample timetable, no account.</p>
            <h1>Make the train, not the one after it</h1>
          </div>
          <div className="hero-side">
            <p>A bus that reaches the station at 7:41 looks fine for a 7:45 train, until you count the walk to the platform.</p>
            <p>Set the walk and the margin you trust, and see which bus really gets you there.</p>
            <a className="button button-accent" href="#app">
              Try the sample <span aria-hidden="true">→</span>
            </a>
          </div>
          <ul className="tags" aria-label="What it handles">
            <li>Walk inside the station</li>
            <li>Your own safety margin</li>
            <li>Trains after midnight</li>
            <li>Holiday timetables</li>
            <li>Your own GTFS file</li>
            <li>Calendar export</li>
          </ul>
        </section>

        <section className="hero-art" aria-label="The planner, running on the sample timetable">
          <div className="painted" aria-hidden="true" />
          <HeroDemo initialDate={date} />
        </section>

        <section className="facts" aria-label="Facts you can check">
          <div className="fact">
            <p className="fact-big">1 min</p>
            <p>What the obvious 7:22 bus leaves on the platform in the sample. The planner picks the 7:07.</p>
          </div>
          <div className="fact">
            <p className="fact-big">0 uploads</p>
            <p>A GTFS zip you choose is unpacked and read in this tab. The browser test checks that no request leaves the page.</p>
          </div>
          <div className="fact">
            <p className="fact-big">24:25</p>
            <p>How timetables write a train 25 minutes after midnight. It stays on the right night.</p>
          </div>
          <div className="fact">
            <p className="fact-big">.ics</p>
            <p>The chosen trip goes into any calendar app, with a reminder 10 minutes before the bus.</p>
          </div>
        </section>

        <section id="how" className="section">
          <h2>How it works</h2>
          <p className="lede">One subtraction, done for every bus of the day, then one choice.</p>
          <div className="diagram">
            <ol className="flow">
              <li>
                <span className="flow-n">1</span>
                <strong>The bus reaches the bus bay</strong>
                <span>From the timetable</span>
              </li>
              <li>
                <span className="flow-n">2</span>
                <strong>You walk to the platform</strong>
                <span>Your setting, 3 minutes by default</span>
              </li>
              <li className="flow-spare">
                <span className="flow-n">3</span>
                <strong>You wait</strong>
                <span>The spare minutes. Must cover your margin</span>
              </li>
              <li>
                <span className="flow-n">4</span>
                <strong>The train leaves</strong>
                <span>From the timetable</span>
              </li>
            </ol>
            <div className="formula">
              <code>spare = train leaves - (bus arrives + walk)</code>
              <p>The planner recommends the latest bus whose spare minutes are at least your margin, and tells you which bus only looks fine.</p>
            </div>
          </div>
        </section>

        <section className="section proofs">
          <div className="proof">
            <div className="proof-text">
              <h2>It knows which night a 12:25 am train is on</h2>
              <p>Timetables write late trains as 24:25, counted from the evening's service. Every time is turned into a real moment before anything is compared.</p>
            </div>
            <div className="proof-piece">
              {last && last.train ? (
                <dl className="late">
                  <div>
                    <dt>Last weekday bus reaches the bus bay</dt>
                    <dd>{tn(last.bus.alight)}</dd>
                  </div>
                  <div>
                    <dt>Train it meets, written {written} in the feed</dt>
                    <dd>{tn(last.train.board)}</dd>
                  </div>
                  <div>
                    <dt>Spare after a {night.walkMinutes}-minute walk</dt>
                    <dd>{wholeMinutes(last.buffer ?? 0)} min</dd>
                  </div>
                </dl>
              ) : (
                <p>No late bus on this day of the sample.</p>
              )}
              <p className="piece-caption">Computed live from the {SAMPLE_LABEL.toLowerCase()}.</p>
            </div>
          </div>
          <div className="proof proof-flip">
            <div className="proof-text">
              <h2>It says what it left out instead of guessing</h2>
              <p>Bring your agency's GTFS file. What the planner cannot read correctly is left out with a note, or the file is refused with the reason.</p>
            </div>
            <div className="proof-piece">
              <ul className="reader-notes">
                {notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
                <li className="refused">{refusal}</li>
              </ul>
              <p className="piece-caption">The reader's own output for the sample with a headway trip and transfer rules added, and with two timezones.</p>
            </div>
          </div>
          <div className="proof">
            <div className="proof-text">
              <h2>It goes in your calendar</h2>
              <p>One button writes a standard .ics file for the trip. The tests read it back with an independent iCalendar parser.</p>
            </div>
            <div className="proof-piece">
              <pre className="ics">{ics}</pre>
              <p className="piece-caption">Lines from the file the planner writes for the sample trip. Times are in UTC.</p>
            </div>
          </div>
        </section>

        <section id="example" className="section example">
          <p className="scenario-pill">Scenario, not a real person</p>
          <h2>Maya and the 7:45</h2>
          <div className="example-grid">
            <p>
              Maya takes bus 9 from Orchard Ave to Calloway Junction, then the 7:45 train to her 8:30 lab. The 7:22 bus is due at the bus bay at 7:41. On paper that is four
              minutes early.
            </p>
            <p>
              The walk from the bus bay to platform 2 takes three. So she has one minute, and any late bus or slow crossing means the 8:05 and a late mark.
            </p>
            <p>
              She sets a 5-minute margin. The planner moves her to the 7:07 bus, which leaves 16 minutes, and puts it in her calendar with a reminder.
            </p>
          </div>
        </section>

        <section id="app" className="section app-section" aria-labelledby="app-title" tabIndex={-1}>
          <h2 id="app-title">The planner</h2>
          <p className="lede">Change the day, the train, the walk or the margin. Everything below follows.</p>
          <Planner initialDate={date} />
        </section>

        <section id="limits" className="section limits">
          <h2>Honest limits</h2>
          <ul>
            <li>It reads timetables, not live positions. A bus running late is exactly what the margin is for.</li>
            <li>The sample timetable is invented. Its agencies, routes and stations do not exist.</li>
            <li>One bus route and one rail line at a time. It does not search for routes.</li>
            <li>The walk inside the station is your estimate. Pathway data in a feed is not read.</li>
            <li>Headway-based trips, transfer rules, realtime and flexible services in a GTFS feed are left out with a note.</li>
          </ul>
        </section>

        <section className="cta">
          <p className="cta-line">Leave on the bus that makes the train</p>
          <a className="button button-ink" href="#app">
            Open the planner
          </a>
        </section>
      </main>

      <footer className="site-footer">
        <a href={REPO}>Source code</a>
        <a href={`${REPO}#how-it-was-made`}>How it was made</a>
        <a href={`${REPO}/blob/main/LICENSE`}>MIT licence</a>
        <a href={`${REPO}/blob/main/THIRD_PARTY_NOTICES.md`}>Third-party notices</a>
      </footer>
    </>
  )
}
