# Make the Transfer

A bus-to-train planner for people who keep missing the train by two minutes.
It loads a timetable for one bus route and one rail line, shows for each bus the train it connects to and the spare minutes on the platform, and picks the latest bus that still leaves the safety margin you choose.
The chosen trip exports to any calendar app as an .ics file.

Live site (once GitHub Pages is enabled): https://bananatruck.github.io/make-the-transfer/

Built for the [Peninsula Innovation Hackathon](https://peninsula-innovation-hackathon.devpost.com/).

## Try it in one minute

1. Open the live site. The hero runs the real planner on the sample timetable.
2. Watch the margin move between 1 and 5 minutes: at 1 minute the 7:22 am bus is enough; at 5 it is not, and the recommendation settles on the 7:07 am.
   Press "Pause the walkthrough" to stop it and change the margin yourself.
3. Press "Open the planner", change the day, the train, the walk inside the station or the margin, and press "Add the trip to my calendar".
4. Download "the sample as a GTFS zip" from the planner and choose it again with "Choose a GTFS zip" to see the import.

## Who it is for

A student, or anyone, whose bus and train look compatible on paper.
The bus is due at the station four minutes before the train, but the walk from the bus bay to the platform takes three, so a one-minute delay costs the train.
The planner does the subtraction for every bus of the day and says which bus only looks fine.

## What is real and what is sample

- The sample timetable is invented for this project: Quillmoor Transit, Brindle Coast Rail, bus 9, the Saltmarsh Line, Calloway Junction and every other name in it do not exist.
  It is written in `src/sample/sampleFeed.ts` as a GTFS feed and read through the same reader as an imported feed.
  Every screen that shows it says "Sample timetable, invented for this demo".
- The planning, the GTFS reader, the zip reader and the calendar file are real and run in your browser.
- An imported GTFS zip is unpacked and read in the browser tab; nothing is uploaded.
  `pnpm smoke` checks that importing a feed makes no network request.
- No account, key, server or paid service is involved.

## How it works

- `src/core/time.ts`: GTFS counts stop times from "noon minus 12 hours" on the service day, and hours may run past 23 (`24:25:00` is 12:25 am the next morning).
  Every time is turned into an absolute instant with that rule before anything is compared, so the clock-change days and trains after midnight come out right.
- `src/core/plan.ts`: for each bus, the moment you are on the platform is its arrival plus your walk; the train it meets is the first one leaving at or after that; the buffer is the difference.
  For the train you need, the obvious bus is the latest one that reaches the platform at all, and the recommended bus is the latest one that reaches it at least your margin early.
  Trains from the service days before and after are included, so a late bus meets a train the feed lists on the next day.
- `src/core/gtfs.ts` and `src/core/zip.ts`: a zip reader (stored and deflated entries, CRC-32 checked, using the browser's own `DecompressionStream`) and a GTFS reader with `calendar.txt` and `calendar_dates.txt`, pickup and drop-off rules, and plain notes about what it leaves out.
- `src/core/ics.ts`: an RFC 5545 file with CRLF line ends, lines folded at 75 octets without splitting a character, escaped text, UTC times and a 10-minute reminder.

### What the GTFS import does not handle

It refuses or leaves out, with a note, rather than guess:

- trips in `frequencies.txt` (headway-based, "every 10 minutes") are left out, and the app says how many;
- `transfers.txt` is ignored; your walking time is used instead;
- a trip with no time at your stop is left out, not interpolated, and counted on screen;
- GTFS-Flex rows (zones instead of stops) are left out with a note;
- a feed with more than one agency timezone, or a timezone the browser does not know, is refused;
- zip64 archives, encrypted entries, other compression methods and feeds over 150 MB unpacked are refused;
- GTFS-Realtime, fares and station pathways are not read.

## Limits

- It reads timetables, not live positions. A late bus is what the margin is for.
- One bus route and one rail line at a time; it does not search for routes.
- The walk inside the station is your estimate.
- The default day is today in the feed's timezone, or the next day the bus runs.

## Run it

Requires Node 22.18 or later and pnpm 10.

    pnpm install
    pnpm dev          # local site
    pnpm lint
    pnpm typecheck
    pnpm test         # 68 tests in 8 files
    pnpm build
    pnpm smoke        # needs Chrome or Chromium; set CHROMIUM_PATH if it is not /usr/bin/google-chrome

`node scripts/make-sample-zip.ts` rewrites `public/sample-gtfs.zip`; a test fails if it is out of date.

## Tests

- `tests/buffer.property.test.ts`: 6 property tests (fast-check) for the buffer, the train each bus meets, and the recommended bus, including that a bigger margin or walk never moves the recommendation later.
- `tests/time.test.ts`: GTFS times past 24:00, the 2026 clock-change days in Los Angeles, and a property test that `24:00 + t` on one day equals `t` on the next.
- `tests/gtfs.test.ts`: the hand-written synthetic feed in `tests/fixtures/tiny-gtfs` (byte order mark, CRLF, quoted names, calendar exceptions, a headway trip, a blank time, a train that does not pick up, a bus past 24:00), read from its folder and from an Info-ZIP zip; and the feeds the reader refuses.
- `tests/ics.test.ts`: the calendar file parsed back with ical.js, an independent parser.
- `tests/planner.test.tsx`: the planner and landing page with Testing Library, including the margin changed by keyboard.
- `scripts/smoke.ts`: the production build in Chrome at 1440 and 390 px wide and with reduced motion, plus a dark-scheme screenshot for review.

What testing found and what changed as a result is in [docs/ITERATION.md](docs/ITERATION.md).

## Design

Light tokens are the house neutrals (canvas `#efebe4`, surface `#f7f5f0`, ink `#151413`) with a signal-red accent `#ff5a4e`.
The accent is used only as a fill behind ink text (5.98:1), never as text on the canvas, where it would be 2.59:1.
"You will make it" is green `#146c35` with a filled tick; "you will miss it" is red `#b91c1c` (5.45:1 on the canvas) with a crossed ring and the words "under your margin", so colour is never the only cue.
Type: Space Grotesk, DM Sans and JetBrains Mono, self-hosted.
The one moment of motion is the recommended bus sliding to its new place when the margin changes, and the flap board turning to its time; both are off under `prefers-reduced-motion`, and so is the hero walkthrough.

## How it was made

Built during the hackathon window (from December 2, 2026) by AI coding agents directed by the author, Keshav Jindal, who chose the problem, the scope and the design direction.
The code, tests and text in this repository were written for this entry, except the third-party parts below.

## Third-party notices

- React Bits `SplitFlapText` (MIT + Commons Clause), in `src/web/vendor/`, with its notice; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Fonts under the SIL Open Font License 1.1; React (MIT); development tools listed in the notices file.

## Licence

MIT, see [LICENSE](LICENSE). The vendored React Bits component keeps its own licence.
