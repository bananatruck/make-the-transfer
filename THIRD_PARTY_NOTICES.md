# Third-party notices

## React Bits: SplitFlapText

Source: https://github.com/DavidHDev/react-bits, `src/ts-default/TextAnimations/SplitFlapText`, commit `f6ca0448b525380bf8ee724df0dbe368cf3aaaac`.
Location here: `src/web/vendor/SplitFlapText/`.
It shows the departure time of the recommended bus as a flap board.

Changes made here:
- a header comment naming the source and licence;
- `// @ts-nocheck` on the first line, because this project's stricter compiler settings flag upstream code that type-checks upstream;
- `CSSProperties` and `HTMLAttributes` imported with `type`, as this project's `verbatimModuleSyntax` setting requires.
The component code and styles are otherwise unchanged; the app overrides its font family in `src/web/styles.css`.

Licence: MIT + Commons Clause License Condition v1.0.

    Copyright (c) 2026 David Haz

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, and distribute the Software as part of an
    application, website, or product, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    Commons Clause Restriction: You may use this Software, including for any
    commercial purpose, so long as you do not sell, sublicense, or redistribute the
    components themselves - whether alone, in a bundle, or as a ported version.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

The full upstream text, which also covers the React Bits tools and sounds (not used here), is in the upstream `LICENSE.md`.

## Fonts

Space Grotesk, DM Sans and JetBrains Mono, self-hosted from the `@fontsource/space-grotesk`, `@fontsource/dm-sans` and `@fontsource/jetbrains-mono` packages, under the SIL Open Font License 1.1.

## Runtime libraries

React and React DOM (MIT).

## Development tools (not shipped in the page)

Vite, Vitest, TypeScript (Apache-2.0), ESLint, typescript-eslint, Testing Library, jsdom, fast-check (MIT), ical.js (MPL-2.0, used only in tests to parse the calendar file back), playwright-core (Apache-2.0, drives the browser smoke test).
