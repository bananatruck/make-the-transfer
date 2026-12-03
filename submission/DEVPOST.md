# Make the Transfer - Devpost text

Demo video: https://youtu.be/tuBu1KvIoRU

## Title

Make the Transfer

## Tagline

Pick the bus that really makes your train: it counts the walk to the platform and your safety margin, and says which bus only looks fine on paper.

## The story

This is a scenario; Maya is not a real person.
Maya rides bus 9 to Calloway Junction, then takes the 7:45 train to her 8:30 lab.
The 7:22 bus is due at 7:41, four minutes early on paper.
The obvious fix is to read both timetables and pick the last bus that arrives before the train.
That fails because the timetables do not include the three-minute walk from the bus bay to the platform, so the "safe" bus leaves her one minute, and any delay costs her the train.
Make the Transfer does the subtraction for every bus of the day: arrival, plus her walk, against the train.
She sets a five-minute margin, and the timeline shows the 7:22 as a red crossed ring with "1 min spare, under your margin" and moves the recommendation to the 7:07, which leaves sixteen minutes.
One button puts that trip in her calendar.
The honest limit: it reads timetables, not live buses; the margin is how she absorbs a late one.
She leaves fifteen minutes earlier and stops running for the train.

## What it does

- Loads a timetable for one bus route and one rail line: a bundled sample (invented, and labelled as sample on every screen) or a GTFS zip you choose.
- For every bus of the day, shows when you are on the platform after your walk, the train it meets, and the spare minutes.
- For the train you need, recommends the latest bus that leaves at least your margin, and names the bus that only looks fine.
- Draws it as a timeline: buses on one line, trains on another, the spare minutes as the gap between them.
- Exports the chosen trip as a standard .ics file with a reminder 10 minutes before the bus.
- Imports a GTFS zip in the browser; nothing is uploaded, and what it cannot read correctly is refused or left out with a note.

## How we built it

React, TypeScript and Vite, with no server.
The time arithmetic follows the GTFS rule that stop times count from noon minus 12 hours on the service day, so trains written as 24:25:00 and the days the clocks change come out right.
The zip reader uses the browser's own `DecompressionStream` and checks every entry's CRC-32.
The calendar file follows RFC 5545 and is checked by parsing it back with ical.js, an independent parser.

## How it meets the judging criteria

### Originality

Trip planners pick a route; this one answers a narrower question they leave out: of the buses that reach the station "in time", which one actually leaves you enough time once you have walked to the platform.
The answer is shown as the gap between two lines, and the app says in one sentence why the obvious bus is the wrong one.

### Execution

The demo is the core feature running, not a mock: the hero of the page is the real planner on the sample timetable, moving the margin between 1 and 5 minutes so the recommendation visibly changes from the 7:22 to the 7:07.
`pnpm smoke` drives the production build in Chrome at 1440 and 390 px wide and passes 39 checks, including the planner by keyboard, the .ics download, and importing a synthetic GTFS zip with no network request.

### Usefulness and experience

The walk inside the station and the margin are the two settings, each a stepper; everything else follows.
It works on a phone at 390 px wide, keyboard focus is visible, "make" and "miss" each have a shape and words besides colour, and the motion is off under reduced motion.

### Clarity and iteration

`docs/ITERATION.md` lists what testing found and what changed, with commit hashes.
Two examples:
- A timing test showed the first fast CSV reader was quadratic: 80,000 rows took 2,980 ms and a regression test with 200,000 rows took 19.5 s; after the fix, 500,000 rows took between 386 and 1,078 ms over three runs (commit `d7eb03d`).
- The browser smoke test found the page 99 px wider than a 390 px phone; the bus table now scrolls in its own box and drops two columns on phones.
`pnpm test` runs 68 tests in 8 files, including 6 property tests of the buffer calculation and 3,000 generated inputs comparing the fast CSV reader with the original.

## Challenges we ran into

- Getting "which night" right: a train at 24:25 on Monday's service and one at 00:25 on Tuesday's are the same train, and the planner has to look at the service days on both sides of the chosen one.
- Deciding what not to guess: headway trips, missing times and transfer rules are left out with a note instead of filled in.

## What we learned

A schedule that "connects" on paper hides the one number that matters, and that number is a subtraction anyone can check.
Property tests caught nothing in the buffer code, which was the point: they pin the rule so later changes cannot quietly break it.

## What's next

- Live delays from GTFS-Realtime, shown as a warning, not a change to the timetable answer.
- Walking times from a feed's station pathways, where the agency publishes them.
- More than one bus route feeding the same train.

## Limits

- Timetables only, no live positions.
- One bus route and one rail line at a time.
- The sample timetable is invented; its agencies, routes and stations do not exist.
- The GTFS import leaves out headway-based trips, transfer rules, flexible services and realtime data, and refuses zip64, encrypted zips and feeds over 150 MB unpacked.

## Team roles and what was built during the event

Keshav Jindal: problem, scope, design direction and review.
The code, tests and text were written during the event (from December 2, 2026) by AI coding agents directed by Keshav; the commit history in the repository shows the order of the work.

## Third-party software and AI tools

- React Bits `SplitFlapText` by David Haz (MIT + Commons Clause), used inside the app with its notice.
- Space Grotesk, DM Sans and JetBrains Mono (SIL Open Font License 1.1), self-hosted.
- React (MIT); Vite, Vitest, TypeScript, ESLint, Testing Library, fast-check, ical.js and playwright-core as development tools.
- AI coding agents wrote the code and text under Keshav's direction.
- No dataset was reused: the sample timetable and the test feed were written for this project.
- The demo video's narration voice is ElevenLabs text-to-speech, reading a script written for this project.
- The demo video's opening image of Maya (a made-up scenario, not a real student) was made with Higgsfield.

## Built with

React, TypeScript, Vite, Vitest, Testing Library, fast-check, ical.js, playwright-core, GTFS, iCalendar, GitHub Actions, GitHub Pages.

## Try it out

- Live site: https://bananatruck.github.io/make-the-transfer/
- Source: https://github.com/bananatruck/make-the-transfer
