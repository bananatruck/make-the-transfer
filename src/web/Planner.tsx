// The full tool: the rider's choices, the answer, every bus with its train, the calendar file and the import.

import { useMemo, useRef, useState } from 'react'
import { FeedError, loadGtfsZip, routeEnds, routeLabel, routeStops, stopsAfter, type Feed, type Route } from '../core/gtfs.ts'
import { buildIcs } from '../core/ics.ts'
import type { Leg } from '../core/plan.ts'
import { formatInstant, isIsoDate, localParts, wholeMinutes } from '../core/time.ts'
import { trainName, tripEvent } from '../core/trip.ts'
import { ZipError } from '../core/zip.ts'
import { SAMPLE_LABEL } from '../sample/sampleFeed.ts'
import { SAMPLE_SOURCE, guessChoice, importedSource, legRoutes, planFor, sampleChoice, tripRequest, type Choice, type Source } from './model.ts'
import { Answer, Stepper, stopName } from './parts.tsx'
import { verdict } from './Timeline.tsx'

export function Planner({ initialDate }: { initialDate?: string }) {
  const [source, setSource] = useState<Source>(SAMPLE_SOURCE)
  const [choice, setChoice] = useState<Choice>(() => sampleChoice(initialDate))
  const [showAll, setShowAll] = useState(false)
  const plan = useMemo(() => planFor(source, choice), [source, choice])
  const update = (patch: Partial<Choice>) => setChoice((c) => ({ ...c, ...patch }))
  const { feed } = source
  const t = (epoch: number) => formatInstant(epoch, feed.timezone, choice.date)
  // With other routes allowed, each train says which route it is on ("8:03 am Local Weekday").
  const line = (routeId: string) => (choice.railAnyRoute ? ` ${trainName(feed, routeId)}` : '')

  const target = plan.target
  const near = target ? plan.connections.filter((c) => c.bus.alight >= target.board - 50 * 60 && c.bus.alight <= target.board + 12 * 60) : []
  const rows = showAll || near.length === 0 ? plan.connections : near

  const download = () => {
    const e = tripEvent(feed, tripRequest(choice), plan, { sample: source.sample, stamp: Math.floor(Date.now() / 1000) })
    if (!e) return
    const url = URL.createObjectURL(new Blob([buildIcs(e)], { type: 'text/calendar;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `make-the-transfer-${choice.date}.ics`
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="planner">
      <div className={`source-banner${source.sample ? ' is-sample' : ''}`}>
        {source.sample ? (
          <p>
            <strong>{SAMPLE_LABEL}.</strong> Quillmoor Transit and Brindle Coast Rail do not exist.
          </p>
        ) : (
          <p>
            <strong>{source.files.length > 1 ? 'Your timetables:' : 'Your timetable:'}</strong>{' '}
            {source.files.map((f) => `${f.fileName} (${f.feed.agencyName || 'no agency name'})`).join(' and ')}, read on this device. Times are as
            scheduled, not live.
          </p>
        )}
      </div>

      <div className="controls">
        <label className="field">
          <span className="field-label">Day you travel</span>
          <input type="date" id="day" value={choice.date} onChange={(e) => isIsoDate(e.target.value) && update({ date: e.target.value, targetKey: null })} />
        </label>
        <label className="field field-wide">
          <span className="field-label">Train you need</span>
          <select
            id="train"
            value={target?.key ?? ''}
            disabled={plan.trains.length === 0}
            onChange={(e) => {
              const tr = plan.trains.find((x) => x.key === e.target.value)
              if (tr) update({ targetKey: tr.key, targetClock: localParts(tr.board, feed.timezone).seconds })
            }}
          >
            {plan.trains.length === 0 && <option value="">No trains this day</option>}
            {plan.trains.map((tr) => (
              <option key={tr.key} value={tr.key}>
                {t(tr.board)}
                {line(tr.routeId)} to {tr.headsign || stopName(feed, choice.rail.toStopId)}
              </option>
            ))}
          </select>
        </label>
        <Stepper id="walk" label="Walk inside the station" value={choice.walkMinutes} min={0} max={20} unit="min" onChange={(v) => update({ walkMinutes: v })} />
        <Stepper id="margin" label="Safety margin" value={choice.marginMinutes} min={0} max={30} unit="min" onChange={(v) => update({ marginMinutes: v })} />
      </div>

      <Answer feed={feed} plan={plan} choice={choice} />

      <div className="actions">
        <button type="button" className="button button-accent" id="ics" disabled={!plan.recommended} onClick={download}>
          {plan.recommended ? `Add the ${t(plan.recommended.bus.board)} trip to my calendar` : 'No trip to add'}
        </button>
        <span className="hint">Downloads an .ics file with a reminder 10 minutes before the bus.</span>
      </div>

      <section className="board" aria-labelledby="board-title">
        <div className="board-head">
          <h3 id="board-title">Every bus and the train it meets</h3>
          {near.length > 0 && near.length < plan.connections.length && (
            <button type="button" className="button button-quiet" onClick={() => setShowAll((s) => !s)} aria-expanded={showAll}>
              {showAll ? 'Show buses near my train' : `Show all ${plan.connections.length} buses this day`}
            </button>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Bus leaves {stopName(feed, choice.bus.fromStopId)}</th>
                <th scope="col" className="optional">Reaches {stopName(feed, choice.bus.toStopId)}</th>
                <th scope="col" className="optional-narrow">On the platform</th>
                <th scope="col">Train it meets</th>
                <th scope="col">Spare</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const kind = c.buffer !== null && c.buffer >= choice.marginMinutes * 60 ? 'make' : 'miss'
                const isRec = c.bus.key === plan.recommended?.bus.key
                const isObv = c.bus.key === plan.obvious?.bus.key && !isRec
                return (
                  <tr key={c.bus.key} className={isRec ? 'row-rec' : isObv ? 'row-obv' : undefined}>
                    <td>
                      {t(c.bus.board)}
                      {isRec && <span className="tag tag-make">Take this one</span>}
                      {isObv && target && verdict(c, target.board, choice.marginMinutes) === 'miss' && <span className="tag tag-miss">Fine on paper</span>}
                    </td>
                    <td className="optional">{t(c.bus.alight)}</td>
                    <td className="optional-narrow">{t(c.ready)}</td>
                    <td>{c.train ? `${t(c.train.board)}${line(c.train.routeId)}` : 'None after this bus'}</td>
                    <td className={`spare spare-${kind}`}>
                      {c.buffer === null ? '-' : `${wholeMinutes(c.buffer)} min`}
                      <span className="spare-word">{c.buffer === null ? '' : kind === 'make' ? 'enough' : 'under margin'}</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {plan.untimed > 0 && (
          <p className="note">
            {plan.untimed} {plan.untimed === 1 ? 'trip has' : 'trips have'} no time at one of your stops in this feed and {plan.untimed === 1 ? 'is' : 'are'} left out rather than guessed.
          </p>
        )}
      </section>

      <ImportPanel
        source={source}
        choice={choice}
        onLoaded={(s) => {
          setSource(s)
          setChoice(s.sample ? sampleChoice(initialDate) : guessChoice(s))
          setShowAll(false)
        }}
        onLegs={(bus, rail) => update({ bus, rail, targetKey: null })}
        onAnyRoute={(railAnyRoute) => update({ railAnyRoute, targetKey: null })}
      />
    </div>
  )
}

function ImportPanel(props: {
  source: Source
  choice: Choice
  onLoaded: (s: Source) => void
  onLegs: (bus: Leg, rail: Leg) => void
  onAnyRoute: (on: boolean) => void
}) {
  const { source, choice, onLoaded, onLegs, onAnyRoute } = props
  const [status, setStatus] = useState<{ kind: 'idle' | 'busy' | 'error' | 'done'; text: string; problems?: string[] }>({ kind: 'idle', text: '' })
  const input = useRef<HTMLInputElement>(null)
  const railInput = useRef<HTMLInputElement>(null)

  /** `rail` adds the train agency's zip to the bus agency's one already read. */
  const onFile = async (file: File | undefined, rail: boolean) => {
    if (!file) return
    setStatus({ kind: 'busy', text: `Reading ${file.name} on this device...` })
    try {
      const feed = await loadGtfsZip(new Uint8Array(await file.arrayBuffer()))
      const read = `${feed.routes.size} routes, ${feed.trips.size} trips`
      if (rail) {
        const bus = source.files[0]!
        onLoaded(importedSource([bus, { fileName: file.name, feed }]))
        setStatus({ kind: 'done', text: `Added ${file.name}: ${read}. Your bus comes from ${bus.fileName} and your train from ${file.name}.` })
      } else {
        onLoaded(importedSource([{ fileName: file.name, feed }]))
        setStatus({ kind: 'done', text: `Read ${file.name}: ${read}. Pick your bus and train below, or add the train agency's zip if another agency runs your train.` })
      }
    } catch (err) {
      if (err instanceof FeedError) setStatus({ kind: 'error', text: `${file.name} cannot be used:`, problems: err.problems })
      else if (err instanceof ZipError) setStatus({ kind: 'error', text: `${file.name} cannot be opened:`, problems: [err.message] })
      else setStatus({ kind: 'error', text: `${file.name} could not be read.`, problems: [String(err)] })
    } finally {
      for (const el of [input.current, railInput.current]) if (el) el.value = ''
    }
  }

  const feed = source.feed
  return (
    <section className="import" aria-labelledby="import-title">
      <h3 id="import-title">Use your own timetable</h3>
      <p>
        Choose a GTFS schedule zip, the file transit agencies publish for trip planners. It is unpacked and read in this browser tab; nothing is uploaded.
        Try <a href="./sample-gtfs.zip" download>the sample as a GTFS zip</a> to see how it works.
      </p>
      <p>
        If two agencies run your bus and your train, such as SamTrans and Caltrain, choose the bus agency's zip first, then add the train agency's.
      </p>
      <div className="import-row">
        <input ref={input} id="gtfs" type="file" accept=".zip,application/zip" className="visually-hidden" onChange={(e) => void onFile(e.target.files?.[0], false)} />
        <label htmlFor="gtfs" className="button button-ink">
          Choose a GTFS zip
        </label>
        {!source.sample && (
          <>
            <input
              ref={railInput}
              id="gtfs-rail"
              type="file"
              accept=".zip,application/zip"
              className="visually-hidden"
              onChange={(e) => void onFile(e.target.files?.[0], true)}
            />
            <label htmlFor="gtfs-rail" className="button button-ink">
              {source.files.length > 1 ? "Replace the train agency's zip" : "Add the train agency's zip"}
            </label>
          </>
        )}
        {!source.sample && (
          <button type="button" className="button button-quiet" onClick={() => { onLoaded(SAMPLE_SOURCE); setStatus({ kind: 'idle', text: '' }) }}>
            Back to the sample
          </button>
        )}
      </div>
      <div className={`import-status status-${status.kind}`} role="status">
        {status.text && <p>{status.text}</p>}
        {status.problems && (
          <ul>
            {status.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </div>
      {!source.sample && (
        <>
          {feed.notes.length > 0 && (
            <div className="feed-notes">
              <p>What this app left out of your {source.files.length > 1 ? 'feeds' : 'feed'}:</p>
              <ul>
                {feed.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="legs">
            <LegPicker title="Your bus" feed={feed} routes={legRoutes(source, 'bus')} leg={choice.bus} onChange={(bus) => onLegs(bus, choice.rail)} idPrefix="bus" />
            <LegPicker
              title="Your train"
              feed={feed}
              routes={legRoutes(source, 'rail')}
              leg={choice.rail}
              onChange={(rail) => onLegs(choice.bus, rail)}
              idPrefix="rail"
              anyRoute={{ checked: !!choice.railAnyRoute, onChange: onAnyRoute }}
            />
          </div>
        </>
      )}
      <details className="unsupported">
        <summary>What the import does not handle</summary>
        <ul>
          <li>Trips in frequencies.txt ("every 10 minutes") are left out, with a note saying how many.</li>
          <li>transfers.txt is ignored; your walking time is used instead.</li>
          <li>A trip with no time at your stop is left out rather than interpolated.</li>
          <li>GTFS-Realtime delays, GTFS-Flex zones, fares and station pathways are not read.</li>
          <li>Zip64 archives, encrypted zips and feeds over 150 MB unpacked are refused.</li>
          <li>A feed with two agency timezones is refused, as GTFS requires one; so are a bus zip and a train zip in different timezones.</li>
        </ul>
      </details>
    </section>
  )
}

function LegPicker(props: {
  title: string
  feed: Feed
  routes: Route[]
  leg: Leg
  onChange: (l: Leg) => void
  idPrefix: string
  /** For the train: also take the other routes between the same two stops. */
  anyRoute?: { checked: boolean; onChange: (on: boolean) => void }
}) {
  const { title, feed, routes, leg, onChange, idPrefix, anyRoute } = props
  const stops = routeStops(feed, leg.routeId)
  // Only stops a trip reaches after the boarding stop, so the two stops never face opposite directions.
  const after = stopsAfter(feed, leg.routeId, leg.fromStopId)
  const ahead = stops.filter((s) => after.has(s.id))
  return (
    <fieldset className="leg">
      <legend>{title}</legend>
      <label className="field">
        <span className="field-label">Route</span>
        <select
          id={`${idPrefix}-route`}
          value={leg.routeId}
          onChange={(e) => {
            onChange({ routeId: e.target.value, ...routeEnds(feed, e.target.value) })
          }}
        >
          {routes.map((r) => (
            <option key={r.id} value={r.id}>
              {routeLabel(r)}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-label">Get on at</span>
        <select
          id={`${idPrefix}-from`}
          value={leg.fromStopId}
          onChange={(e) => {
            const reach = stopsAfter(feed, leg.routeId, e.target.value)
            const to = reach.has(leg.toStopId) ? leg.toStopId : (stops.filter((s) => reach.has(s.id)).at(-1)?.id ?? leg.toStopId)
            onChange({ ...leg, fromStopId: e.target.value, toStopId: to })
          }}
        >
          {stops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-label">Get off at</span>
        <select id={`${idPrefix}-to`} value={leg.toStopId} onChange={(e) => onChange({ ...leg, toStopId: e.target.value })}>
          {(ahead.length ? ahead : stops).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {anyRoute && (
        <label className="check">
          <input type="checkbox" id={`${idPrefix}-any`} checked={anyRoute.checked} onChange={(e) => anyRoute.onChange(e.target.checked)} />
          <span>Also take this agency's other routes between these two stops (Caltrain lists Local, Limited and Express separately)</span>
        </label>
      )}
    </fieldset>
  )
}
