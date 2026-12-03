// Writes the chosen trip as an iCalendar (RFC 5545) file: CRLF line ends, lines folded at 75 octets,
// text values escaped, and times in UTC so no timezone definition is needed.

export interface TripEvent {
  uid: string
  /** Seconds since the epoch. */
  start: number
  end: number
  /** When the file was made, seconds since the epoch. */
  stamp: number
  summary: string
  location: string
  description: string
  /** Minutes before the start for a reminder; omit for none. */
  alarmMinutes?: number
}

export function icsDateTime(epoch: number): string {
  return new Date(epoch * 1000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

export function escapeText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n')
}

const encoder = new TextEncoder()

/** Fold a content line so no physical line exceeds 75 octets, never splitting a UTF-8 character. */
export function foldLine(line: string): string {
  const out: string[] = []
  let current = ''
  let size = 0
  let limit = 75
  for (const ch of line) {
    const n = encoder.encode(ch).length
    if (size + n > limit) {
      out.push(current)
      current = ''
      size = 0
      // Continuation lines start with a space, which counts toward their 75 octets.
      limit = 74
    }
    current += ch
    size += n
  }
  out.push(current)
  return out.join('\r\n ')
}

export function buildIcs(e: TripEvent): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//make-the-transfer//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}`,
    `DTSTAMP:${icsDateTime(e.stamp)}`,
    `DTSTART:${icsDateTime(e.start)}`,
    `DTEND:${icsDateTime(e.end)}`,
    `SUMMARY:${escapeText(e.summary)}`,
    `LOCATION:${escapeText(e.location)}`,
    `DESCRIPTION:${escapeText(e.description)}`,
  ]
  if (e.alarmMinutes !== undefined) {
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(e.summary)}`, `TRIGGER:-PT${e.alarmMinutes}M`, 'END:VALARM')
  }
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
