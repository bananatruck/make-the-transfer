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
