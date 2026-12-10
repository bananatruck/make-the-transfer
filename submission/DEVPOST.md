# Make the Transfer - Devpost text

Demo video: https://youtu.be/tuBu1KvIoRU
The video was recorded before the two-zip import (SamTrans plus Caltrain) was added on December 10, so it shows the sample timetable and a one-zip import only.

## Title

Make the Transfer

## Tagline

Pick the bus that really makes your train: it counts the walk to the platform and your safety margin, and says which bus only looks fine on paper.

## The Peninsula problem

On the Peninsula, one way to reach a Caltrain train is a SamTrans bus to the station.
The two agencies publish separate timetables, and the bus timetable says when the bus reaches the station, not when you reach the platform, so a bus due a minute before the train looks like a connection.
Make the Transfer reads both agencies' own GTFS files in the browser and does the subtraction for every bus of the day.

On the real feeds, downloaded from the agencies' developer pages on December 10, 2026, for SamTrans route 296 from E Bayshore Rd & Donohoe St to Redwood City Caltrain (Lane A), the 8:03 am Local Weekday train north from Redwood City on Thursday, November 12, 2026, a 3-minute walk and a 5-minute margin, the app says:

> Take the 6:45 am bus, not the 7:00 am.
> The 7:00 am bus puts you on the platform 1 minute before the 8:03 am train, under your 5-minute margin.
> The 6:45 am bus leaves you 16 minutes.

The 3-minute walk is the app's default, not a walk measured at Redwood City; a rider sets their own.
The date is in November because the SamTrans file on the developer page, as of December 10, covers September 20 to November 14, 2026; on a later day the app now says so instead of showing an empty day.

## Built, tested, improved

- What each test or check found and what changed as a result, with commit hashes, is recorded in https://github.com/bananatruck/make-the-transfer/blob/main/docs/ITERATION.md.
- Loading the real SamTrans and Caltrain feeds on December 10 found four faults, each fixed the same day:
  - The import took one zip, and the two agencies publish separate ones; it now takes the bus agency's zip and the train agency's, and keeps their IDs apart (`d9da35e`).
  - Caltrain's Local Weekday route offered 24 of its 48 stops, one direction only, because each station has a stop per platform; it now offers all 48 (`bbc1e02`).
  - The expired SamTrans file made every day read "No bus runs on this day."; the app now names the dates the timetable covers (`c2e358f`).
  - Caltrain lists Local, Limited and Express trains as separate routes, so choosing "Local Weekday" hid the Limited at 7:18 am and the Express at 7:49 am from Redwood City; the train may now take any route between the two stations, and each train names its route (`588609a`).
- Earlier, a timing test showed the CSV reader was quadratic (80,000 rows took 2,980 ms); after the fix, 500,000 rows took between 386 and 1,078 ms over three runs (`d7eb03d`).
- `pnpm test` runs 82 tests in 11 files, and `pnpm smoke` drives the production build in Chrome at 1440 and 390 px wide through 53 checks, including both imports with no network request.

## The story (a scenario)

This is a scenario on the bundled sample timetable; Maya is not a real person, and bus 9 and Calloway Junction do not exist.
Maya rides bus 9 to Calloway Junction, then takes the 7:45 train to her 8:30 lab.
The 7:22 bus is due at 7:41, four minutes early on paper.
The obvious fix is to read both timetables and pick the last bus that arrives before the train.
That fails because the timetables do not include the three-minute walk from the bus bay to the platform, so the "safe" bus leaves her one minute, and any delay costs her the train.
She sets a five-minute margin, and the timeline shows the 7:22 as a red crossed ring with "1 min spare, under your margin" and moves the recommendation to the 7:07, which leaves sixteen minutes.
One button puts that trip in her calendar.
The honest limit: it reads timetables, not live buses; the margin is how she absorbs a late one.

## What it does

- Loads a timetable for one bus route and one rail line: a bundled sample (invented, and labelled as sample on every screen), a GTFS zip you choose, or a bus agency's zip plus a train agency's zip.
- For every bus of the day, shows when you are on the platform after your walk, the train it meets, and the spare minutes.
- For the train you need, recommends the latest bus that leaves at least your margin, and names the bus that only looks fine.
- Draws it as a timeline: buses on one line, trains on another, the spare minutes as the gap between them.
- Exports the chosen trip as a standard .ics file with a reminder 10 minutes before the bus.
- Reads every zip in the browser; nothing is uploaded, and what it cannot read correctly is refused or left out with a note.
- Says which dates a timetable covers when the chosen day is outside them.

## How we built it

React, TypeScript and Vite, with no server.
The time arithmetic follows the GTFS rule that stop times count from noon minus 12 hours on the service day, so trains written as 24:25:00 and the days the clocks change come out right.
The zip reader uses the browser's own `DecompressionStream` and checks every entry's CRC-32.
Two agencies' feeds are merged by prefixing every route, stop, trip and service ID with its feed's number, since agencies reuse IDs; feeds in different timezones are refused with a plain sentence.
The calendar file follows RFC 5545 and is checked by parsing it back with ical.js, an independent parser.

## How it meets the judging criteria

### Originality

Trip planners pick a route; this one answers a narrower question they leave out: of the buses that reach the station "in time", which one actually leaves you enough time once you have walked to the platform.
The answer is shown as the gap between two lines, and the app says in one sentence why the obvious bus is the wrong one.

### Execution

The hero of the page is the real planner on the sample timetable, moving the margin between 1 and 5 minutes so the recommendation visibly changes from the 7:22 to the 7:07.
The same planner reads the real SamTrans and Caltrain files and gives the answer quoted above.
`pnpm smoke` passes 53 checks in Chrome, including the planner by keyboard, the .ics download, and importing one zip and two zips with no network request.

### Usefulness and experience

The walk inside the station and the margin are the two settings, each a stepper; everything else follows.
With two zips, the bus picker offers only the bus agency's routes and the train picker only the train agency's, and "Get off at" lists only stops the route reaches after your boarding stop.
The train may be on any of the train agency's routes between your two stations, and each one is named: "8:03 am Local Weekday", "7:49 am Express".
It works on a phone at 390 px wide, keyboard focus is visible, "make" and "miss" each have a shape and words besides colour, and the motion is off under reduced motion.

### Clarity and iteration

See "Built, tested, improved" above and https://github.com/bananatruck/make-the-transfer/blob/main/docs/ITERATION.md.

## Challenges we ran into

- Getting "which night" right: a train at 24:25 on Monday's service and one at 00:25 on Tuesday's are the same train, and the planner has to look at the service days on both sides of the chosen one.
- Real feeds are shaped differently from a hand-written one: a stop per platform, separate agencies with overlapping IDs, and a published file that had already expired.
- Deciding what not to guess: headway trips, missing times and transfer rules are left out with a note instead of filled in.

## What we learned

A schedule that "connects" on paper hides the one number that matters, and that number is a subtraction anyone can check.
A hand-written test feed proves the rules; only the agencies' own files showed what riders would actually hit.

## What's next

- More than one bus route feeding the same train.
- Live delays from GTFS-Realtime, shown as a warning, not a change to the timetable answer.
- Walking times from a feed's station pathways, where the agency publishes them.

## Limits

- Timetables only, no live positions.
- One bus route at a time; at most two zips.
- The walk inside the station is the rider's estimate; 3 minutes is only the default.
- The sample timetable is invented; its agencies, routes and stations do not exist.
- The GTFS import leaves out headway-based trips, transfer rules, flexible services and realtime data, and refuses zip64, encrypted zips and feeds over 150 MB unpacked.

## Team roles and what was built during the event

Keshav Jindal: problem, scope, design direction and review.
The code, tests and text were written during the event (from December 2, 2026) by AI coding agents directed by Keshav; the commit history in the repository shows the order of the work.

Added on December 10, 2026:
- The two-zip import ("Add the train agency's zip"), with each route picker limited to its own zip (`d9da35e`).
- Both directions' stops for a route, so Caltrain offers all 48 (`bbc1e02`).
- The dates a timetable covers, in the answer and in the day an expired timetable opens on (`c2e358f`).
- The train leg taking any of the train agency's routes between the two stations, on by default, with each train naming its route (`588609a`).
- `scripts/check-real-feeds.ts` and the README section "Try it with SamTrans and Caltrain" (`6aa8a62`).
- A visible keyboard focus ring on the second zip button (`5e26002`).
- A test of the sample zip that no longer depends on the Node version's zlib (`d794f1a`).

## Third-party software, data and AI tools

- SamTrans GTFS feed (San Mateo County Transit District), https://www.samtrans.com/developer, and Caltrain GTFS feed (Peninsula Corridor Joint Powers Board), https://www.caltrain.com/developer-resources, both downloaded on December 10, 2026 under each agency's Developer License Agreement, which grants "non-exclusive, limited and revocable rights to use, reproduce, and redistribute" the Data.
  They were used to test the app and for the result above; neither is bundled with the app or committed to the repository, and the app reads a rider's own download only in their browser.
  No agency logo or system map is used.
- Make the Transfer is not affiliated with or endorsed by SamTrans or Caltrain.
- The sample timetable and the synthetic test feed were written for this project.
- React Bits `SplitFlapText` by David Haz (MIT + Commons Clause), used inside the app with its notice.
- Space Grotesk, DM Sans and JetBrains Mono (SIL Open Font License 1.1), self-hosted.
- React (MIT); Vite, Vitest, TypeScript, ESLint, Testing Library, fast-check, ical.js and playwright-core as development tools.
- AI coding agents wrote the code and text under Keshav's direction.
- The demo video's narration voice is ElevenLabs text-to-speech, reading a script written for this project.
- The demo video's opening image of Maya (a made-up scenario, not a real student) was made with Higgsfield.

## Built with

React, TypeScript, Vite, Vitest, Testing Library, fast-check, ical.js, playwright-core, GTFS, iCalendar, GitHub Actions, GitHub Pages.

## Try it out

- Live site: https://bananatruck.github.io/make-the-transfer/
- Source: https://github.com/bananatruck/make-the-transfer
- With real data: download the SamTrans and Caltrain zips from the links above and follow "Try it with SamTrans and Caltrain" in the README.
