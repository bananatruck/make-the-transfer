# Make the Transfer

A bus-to-train planner for people who keep missing the train by two minutes.
It loads a timetable for one bus route and one rail line, shows for each bus the train it connects to and the spare minutes on the platform, and picks the latest bus that still leaves the safety margin you choose.
The chosen trip exports to any calendar app as an .ics file.

Live site: https://bananatruck.github.io/make-the-transfer/

Built for the [Peninsula Innovation Hackathon](https://peninsula-innovation-hackathon.devpost.com/).

## Try it in one minute

1. Open the live site. The hero runs the real planner on the sample timetable.
2. Watch the margin move between 1 and 5 minutes: at 1 minute the 7:22 am bus is enough; at 5 it is not, and the recommendation settles on the 7:07 am.
   Press "Pause the walkthrough" to stop it and change the margin yourself.
3. Press "Open the planner", change the day, the train, the walk inside the station or the margin, and press "Add the trip to my calendar".
4. Download "the sample as a GTFS zip" from the planner and choose it again with "Choose a GTFS zip" to see the import.

## Try it with SamTrans and Caltrain

On the Peninsula the transfer this app is for is a SamTrans bus to a Caltrain train, and the two agencies publish separate GTFS feeds.
The planner reads both: choose the bus agency's zip, then press "Add the train agency's zip".

1. Download the feeds from the agencies' developer pages (read on 2026-12-10):
   - SamTrans, https://www.samtrans.com/developer, "Download SamTrans GTFS File" (https://www.samtrans.com/media/37770/download, served as `SamTransRB155_GTFS_rev2_20260920_20261114.zip`).
   - Caltrain, https://www.caltrain.com/developer-resources (https://data.trilliumtransit.com/gtfs/caltrain-ca-us/caltrain-ca-us.zip).
2. In the planner, press "Choose a GTFS zip" and pick the SamTrans zip, then "Add the train agency's zip" and pick the Caltrain zip.
3. Your bus: route 296, get on at "E Bayshore Rd & Donohoe St", get off at "Redwood City Caltrain-Lane A".
   Your train: "Local Weekday", get on at "Redwood City Caltrain Northbound", get off at "San Francisco Caltrain Northbound".
   "Also take this agency's other routes between these two stops" is on, so Caltrain's Limited and Express trains between the two stations are offered too; each train names its route.
4. Set the day to 2026-11-12 and the train to 8:03 am.

The SamTrans zip on the developer page, as read on 2026-12-10, covers only 2026-09-20 to 2026-11-14 (its `feed_info.txt` and its file name say so), so pick a day up to November 14.
On a later day the app says "This timetable covers Sun, Sep 20, 2026 to Sat, Nov 14, 2026." rather than showing an empty day.

The same check runs without a browser:

    node scripts/check-real-feeds.ts samtrans.zip caltrain.zip --date 2026-11-12 \
      --bus-route 296 --bus-from "E Bayshore Rd & Donohoe St" --bus-to "Redwood City Caltrain-Lane A" \
      --rail-route "Local Weekday" --rail-from "Redwood City Caltrain Northbound" --rail-to "San Francisco Caltrain Northbound" \
      --train "8:03 am"

On 2026-12-10, with the zips downloaded that day, it printed:

    Bus:   SamTrans 296 Redwood City Transit Center - Bayshore/Donohoe, E Bayshore Rd & Donohoe St to Redwood City Caltrain-Lane A
    Train: Caltrain Local Weekday, Redwood City Caltrain Northbound to San Francisco Caltrain Northbound
    Date 2026-11-12, walk 3 min, margin 5 min, timezone America/Los_Angeles
    Bus route runs 2026-09-20 to 2026-11-14; train route runs 2026-02-02 to 2027-01-29

    Take the 6:45 am bus, not the 7:00 am.
    The 7:00 am bus puts you on the platform 1 minute before the 8:03 am train, under your 5-minute margin. The 6:45 am bus leaves you 16 minutes.

      bus  6:30 am  reaches  7:18 am  on the platform  7:21 am  42 min before the 8:03 am
      bus  6:45 am  reaches  7:44 am  on the platform  7:47 am  16 min before the 8:03 am  <- take this one
      bus  7:00 am  reaches  7:59 am  on the platform  8:02 am  1 min before the 8:03 am  <- fine on paper

    Trains offered: 35, from 6:33 am (2026-11-12).

With `--any-route` (the app's default for imported feeds) the plan for the 8:03 am train is the same, and the trains it may take include Caltrain's other routes; it printed:

    Trains from 7:00 to 9:00 am:
       7:03 am  Local Weekday, reaches San Francisco Caltrain Northbound at 7:46 am
       7:18 am  Limited, reaches San Francisco Caltrain Northbound at 7:53 am
       7:33 am  Local Weekday, reaches San Francisco Caltrain Northbound at 8:16 am
       7:49 am  Express, reaches San Francisco Caltrain Northbound at 8:22 am
       8:03 am  Local Weekday, reaches San Francisco Caltrain Northbound at 8:46 am
       8:18 am  Limited, reaches San Francisco Caltrain Northbound at 8:53 am
       8:34 am  Local Weekday, reaches San Francisco Caltrain Northbound at 9:16 am
       8:49 am  Express, reaches San Francisco Caltrain Northbound at 9:22 am

    Trains offered: 50, from 6:18 am (2026-11-12).

The 3-minute walk from the bus bay to the platform is the app's default, not a walk anyone measured at Redwood City; set your own.
These are scheduled times, not live ones.

Licences.
Both developer pages carry a "Developer License Agreement".
SamTrans: "The San Mateo County Transit District hereby grants you (Licensee) non-exclusive, limited and revocable rights to use, reproduce, and redistribute Transit District Data (Data)".
Caltrain: "The Peninsula Corridor Joint Powers Board/PCJPB hereby grants you (Licensee) non-exclusive, limited and revocable rights to use, reproduce, and redistribute PCJPB Data (Data)".
Both say the agency's trademarks may not be used with the Data unless approved, and that the logo and system map need the agency's written consent.
This repository does not include either feed, uses no agency logo or map, and reads the zips you download only in your browser.

Make the Transfer is not affiliated with or endorsed by SamTrans or Caltrain.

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
  `mergeFeeds` joins a bus agency's feed and a train agency's by prefixing every route, stop, trip and service ID with its feed's number ("1:", "2:"), since agencies reuse each other's IDs; `serviceRange` finds the first and last day a route runs.
- `src/core/ics.ts`: an RFC 5545 file with CRLF line ends, lines folded at 75 octets without splitting a character, escaped text, UTC times and a 10-minute reminder.

### What the GTFS import does not handle

It refuses or leaves out, with a note, rather than guess:

- trips in `frequencies.txt` (headway-based, "every 10 minutes") are left out, and the app says how many;
- `transfers.txt` is ignored; your walking time is used instead;
- a trip with no time at your stop is left out, not interpolated, and counted on screen;
- GTFS-Flex rows (zones instead of stops) are left out with a note;
- a feed with more than one agency timezone, or a timezone the browser does not know, is refused, and so are a bus zip and a train zip whose agencies keep different timezones;
- zip64 archives, encrypted entries, other compression methods and feeds over 150 MB unpacked are refused;
- GTFS-Realtime, fares and station pathways are not read.

## Limits

- It reads timetables, not live positions. A late bus is what the margin is for.
- One bus route at a time; it does not search for routes.
  The train leg may take any route of the train feed between your two stations (on by default for an imported feed, since Caltrain lists Local, Limited and Express separately), but all its trains must stop at both stations.
- At most two zips: the bus agency's and the train agency's.
- The walk inside the station is your estimate.
- The default day is today in the feed's timezone, or the next day the bus runs; a timetable that has already ended opens on its last weekday with a bus.

## Run it

Requires Node 22.18 or later and pnpm 10.

    pnpm install
    pnpm dev          # local site
    pnpm lint
    pnpm typecheck
    pnpm test         # 82 tests in 11 files
    pnpm build
    pnpm smoke        # needs Chrome or Chromium; set CHROMIUM_PATH if it is not /usr/bin/google-chrome

`node scripts/make-sample-zip.ts` rewrites `public/sample-gtfs.zip`; a test fails if it is out of date.

## Tests

- `tests/buffer.property.test.ts`: 6 property tests (fast-check) for the buffer, the train each bus meets, and the recommended bus, including that a bigger margin or walk never moves the recommendation later.
- `tests/time.test.ts`: GTFS times past 24:00, the 2026 clock-change days in Los Angeles, and a property test that `24:00 + t` on one day equals `t` on the next.
- `tests/gtfs.test.ts`: the hand-written synthetic feed in `tests/fixtures/tiny-gtfs` (byte order mark, CRLF, quoted names, calendar exceptions, a headway trip, a blank time, a train that does not pick up, a bus past 24:00), read from its folder and from an Info-ZIP zip; and the feeds the reader refuses.
- `tests/merge.test.ts`: the synthetic feed split into a bus-only zip and a rail-only zip that reuse each other's IDs; merged, they give the same plan as the single feed on every day of a week, and feeds in two timezones are refused.
- `tests/coverage.test.ts`: the dates a timetable covers, the sentence for a day outside them, and the day an expired timetable opens on.
- `tests/anyRoute.test.ts`: a train leg that also takes an express published as its own route, and the calendar event naming the train's route.
- `tests/ics.test.ts`: the calendar file parsed back with ical.js, an independent parser.
- `tests/planner.test.tsx`: the planner and landing page with Testing Library, including the margin changed by keyboard.
- `scripts/smoke.ts`: the production build in Chrome at 1440 and 390 px wide and with reduced motion, plus a dark-scheme screenshot for review (53 checks); it imports the one-zip and the two-zip test feeds and checks no request leaves the page.
  With `REAL_BUS_ZIP` and `REAL_RAIL_ZIP` set to downloaded zips it also imports those (never in CI, as the feeds are not in the repository).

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
