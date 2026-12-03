import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/core/csv.ts'
import { parseCsvReference } from './csvReference.ts'

// Fields drawn from the characters that matter to CSV: quotes, commas, both line ends and plain text.
const field = fc.string({ unit: fc.constantFrom('a', 'b', ' ', '"', ',', '\n', '\r', '7', ':'), maxLength: 8 })
const quote = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

describe('csv fast path', () => {
  it('reads well-formed CSV exactly like the reference reader', () => {
    fc.assert(
      fc.property(fc.array(fc.array(field, { minLength: 1, maxLength: 5 }), { minLength: 1, maxLength: 12 }), fc.constantFrom('\n', '\r\n'), fc.boolean(), (rows, eol, bom) => {
        const text = (bom ? '﻿' : '') + rows.map((r) => r.map(quote).join(',')).join(eol) + eol
        expect(parseCsv(text)).toEqual(parseCsvReference(text))
      }),
      { numRuns: 1000 },
    )
  })

  it('reads arbitrary text, even malformed, exactly like the reference reader', () => {
    fc.assert(
      fc.property(fc.string({ unit: fc.constantFrom('a', '"', ',', '\n', '\r', ' '), maxLength: 60 }), (text) => {
        expect(parseCsv(text)).toEqual(parseCsvReference(text))
      }),
      { numRuns: 2000 },
    )
  })
})

describe('csv speed', () => {
  // A first fast path searched the whole remaining text for "\r" on every line, which is quadratic on
  // files with LF line ends: 80,000 rows took 3 s that way and 200,000 far longer. The bound is loose on purpose.
  it('reads 200,000 LF-terminated rows of varied text in well under two seconds', () => {
    const rows = ['trip_id,arrival_time,stop_id,stop_sequence']
    for (let i = 0; i < 200_000; i++) rows.push(`trip${i >> 5},08:${String(i % 60).padStart(2, '0')}:00,stop${i % 997},${i % 32}`)
    const text = rows.join('\n') + '\n'
    const t = performance.now()
    expect(parseCsv(text).rows).toHaveLength(200_000)
    expect(performance.now() - t).toBeLessThan(2000)
  })
})
