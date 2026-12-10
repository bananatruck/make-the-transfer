# What was tested and what changed

Each entry is a test that was run, what it showed, and the change it caused.
Where the fix landed in the same commit as the feature, the commit is named and that is said.

## 1. The CSV reader was quadratic on large feeds

- Test: a timing run of the reader on a generated 500,000-row `stop_times.txt` (18.1 MB), on a 2-core 2.1 GHz Xeon.
  The first, character-by-character reader took about 1.2 to 1.5 s.
- Change: a faster path that splits quote-free lines directly.
  Its first version searched the rest of the whole file for a carriage return on every line.
  Timing it at growing sizes showed 10,000 rows in 46 ms, 20,000 in 176 ms, 40,000 in 497 ms and 80,000 in 2,980 ms: doubling the rows roughly quadrupled the time.
- A first regression test built its text with `String.repeat` and passed anyway; it was rewritten to build varied lines, and then failed at 19.5 s for 200,000 rows.
- Fix: look for a carriage return only inside the current line.
  The 500,000-row run then took between 386 and 1,078 ms over three runs.
  The original reader is kept in `tests/csvReference.ts`, and a property test holds the fast reader to the same output on 3,000 generated inputs, well-formed and malformed.
- Commit: `d7eb03d`.

## 2. "Your 5 minutes margin"

- Test: `tests/sample.test.ts` pins the exact sentence the app shows for the sample weekday.
- It failed on the first run: the explanation said "under your 5 minutes margin".
- Change: the margin is written as a compound adjective, "your 5-minute margin", and a non-breaking hyphen keeps it on one line on phones.
- Commits: `7b33ad2` (wording, fixed before that commit), `2ffac0d` (no line break).

## 3. The tests read the wrong live region

- Test: the first component tests in `tests/planner.test.tsx` failed, reading "3 min" where the answer was expected.
- Cause: the steppers' `<output>` elements have an implicit status role, so the first status on the page was a stepper's value, not the answer.
- Change: the tests select the answer's own region by its class.
- Commit: `2ffac0d` (fixed before that commit).

## 4. Phone layout, found by the browser smoke test

- Test: `pnpm smoke` at 390 px wide checks that the page never scrolls sideways.
  It failed with 99 px of overflow: the planner grid grew to the width of the unwrapped bus table.
- Change: grid children may shrink, so the table scrolls inside its own box; on phones the table drops two columns and the "Take this one" tag sits under the time.
- Screenshot review at the same width showed timeline labels running into each other ("16 min spare" over the green bar, "5 min margin" over a train time).
  Gap labels now sit left of their bars, the margin label sits above its zone, and bus labels drop the word "bus" under 600 px.
- Commit: `2ffac0d` (fixed before that commit).

## 5. A 404 on every page load

- Test: the smoke test fails on any console error.
  At 1440 px it failed on "Failed to load resource: 404" from the browser asking for `/favicon.ico`.
- Change: an inline SVG favicon in `index.html`.
- Commit: `746a091`.

## 6. Checked and found correct

These are checks that passed the first time; they are listed so the record is complete.

- The buffer calculation and the choice of bus: 6 property tests in `tests/buffer.property.test.ts`, 100 generated timetables each.
- GTFS times past 24:00 and the clock-change days of 2026 in Los Angeles: `tests/time.test.ts`.
- The calendar file, parsed back with ical.js, including 300 generated pairs of summary and description in arbitrary Unicode text: `tests/ics.test.ts`.
- Importing the hand-written feed in `tests/fixtures/tiny-gtfs` makes no network request: `pnpm smoke`.

## 7. Real SamTrans and Caltrain feeds (December 10)

- Test: a review on December 10 loaded the agencies' own GTFS zips, downloaded that day from https://www.samtrans.com/developer and https://www.caltrain.com/developer-resources, for the Peninsula transfer the app is for: SamTrans route 296 to Redwood City, then a Caltrain train north.
  The feeds are not in this repository; `scripts/check-real-feeds.ts` takes their paths.
- Fault: the import took one zip, and SamTrans and Caltrain publish separate ones, so the transfer could not be planned at all.
  Change: `mergeFeeds` joins a bus zip and a train zip, prefixing every ID with its feed's number because the agencies' IDs can collide, and refuses two timezones with a plain sentence; the planner has "Add the train agency's zip", and each route picker offers only its own zip's routes.
  Test: the synthetic feed split into a bus-only and a rail-only zip that reuse each other's IDs gives the same plan as the single feed on every day of a week (`tests/merge.test.ts`); the smoke test imports the two zips with no network request.
  Commit: `d9da35e`.
- Fault: Caltrain's "Local Weekday" route offered 24 of its 48 stops, northbound only.
  Caltrain has a northbound and a southbound stop for each station, and the stop list came from the single trip with the most stops.
  Change: the stops of every trip are merged in travel order; a route defaults to the ends of its longest trip, and "Get off at" lists only stops a trip reaches after the boarding stop.
  Test: a fixture route whose two directions use different stop IDs, written to fail first (`tests/gtfs.test.ts`); on the real feed, Local Weekday now lists 48 stops.
  Commit: `bbc1e02`.
- Fault: the SamTrans zip on the developer page ends on 2026-11-14, so on December 10 the planner said only "No bus runs on this day."
  Change: the answer now names the range ("This timetable covers Sun, Sep 20, 2026 to Sat, Nov 14, 2026.") and says the day is after it ends; an expired timetable opens on its last weekday with a bus.
  Test: `tests/coverage.test.ts`.
  Commit: `c2e358f`.
- Result on the real zips, for 2026-11-12, with the default 3-minute walk (not measured at Redwood City) and a 5-minute margin, for the 8:03 am Local Weekday train north: "Take the 6:45 am bus, not the 7:00 am. The 7:00 am bus puts you on the platform 1 minute before the 8:03 am train, under your 5-minute margin. The 6:45 am bus leaves you 16 minutes."
  The full output is in the README under "Try it with SamTrans and Caltrain".
- Fault: Caltrain lists its Local, Limited and Express trains as separate routes, and the train leg rode only the one chosen, so with "Local Weekday" the planner never offered the Limited at 7:18 am or the Express at 7:49 am from Redwood City.
  Change: a leg may also take other routes between the same two stops; for an imported feed the train picker has "Also take this agency's other routes between these two stops", on by default, and every train names its route.
  Test: `tests/anyRoute.test.ts`, written to fail first, with an express added to the synthetic feed as its own route; `check-real-feeds.ts --any-route` lists the real Limited and Express trains.
  Commit: `588609a`.
- Fault: the new "Add the train agency's zip" button showed no focus ring when reached by keyboard, because the style passed the hidden input's focus to its label only for the first button.
  Change: the same rule covers both buttons (`5e26002`); the smoke test now presses Tab to the second button and checks its outline, and fails without the fix (`588609a`).

## 8. A test that depended on the Node version

- Test: `tests/sampleZip.test.ts` compared the committed `public/sample-gtfs.zip` with a freshly written one byte for byte.
  On Node 26.13.1 the fresh zip was 8,274 bytes against the committed 8,244, with the same files inside: a newer zlib compresses the same text differently.
- Change: the test compares the entry names in order and each entry's unpacked text, and still fails when the sample timetable changes without the zip being rewritten.
- Commit: `d794f1a`.
