// A small RFC 4180 reader for GTFS text files: quoted fields, doubled quotes, CRLF or LF line ends,
// and a leading byte order mark, which many GTFS exports carry.

export interface CsvTable {
  header: string[]
  rows: string[][]
}

// Most GTFS lines hold no quote at all, so those are split directly; only a line with a quote goes
// through the character-by-character reader. tests/csv.property.test.ts holds the two to the same output.
export function parseCsv(text: string): CsvTable {
  const records: string[][] = []
  const n = text.length
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0
  while (i < n) {
    let nl = text.indexOf('\n', i)
    if (nl < 0) nl = n
    // Look for a lone CR only inside this line; searching the rest of the text would be quadratic.
    let line = text.slice(i, nl)
    const cr = line.indexOf('\r')
    if (cr >= 0) line = line.slice(0, cr)
    const end = i + line.length
    let record: string[]
    if (line.indexOf('"') < 0) {
      record = line.split(',')
      i = end + (text[end] === '\r' && text[end + 1] === '\n' ? 2 : 1)
    } else {
      ;[record, i] = quotedRecord(text, i)
    }
    // Blank lines add nothing.
    if (record.length > 1 || record[0] !== '') records.push(record)
  }
  const [header = [], ...rows] = records
  return { header: header.map((h) => h.trim()), rows }
}

/** Read one record that may hold quoted fields, which can span lines. Returns the record and where the next starts. */
function quotedRecord(text: string, start: number): [string[], number] {
  const record: string[] = []
  const n = text.length
  let field = ''
  let quoted = false
  let i = start
  while (i < n) {
    const c = text[i]!
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        quoted = false
        i++
        continue
      }
      field += c
      i++
      continue
    }
    if (c === '"' && field === '') {
      quoted = true
      i++
    } else if (c === ',') {
      record.push(field)
      field = ''
      i++
    } else if (c === '\r' || c === '\n') {
      record.push(field)
      return [record, i + (c === '\r' && text[i + 1] === '\n' ? 2 : 1)]
    } else {
      field += c
      i++
    }
  }
  record.push(field)
  return [record, n]
}

/** Rows as objects keyed by column name; missing trailing cells read as empty strings. */
export function csvObjects(text: string): { columns: Set<string>; rows: Record<string, string>[] } {
  const { header, rows } = parseCsv(text)
  return {
    columns: new Set(header),
    rows: rows.map((r) => {
      const o: Record<string, string> = {}
      header.forEach((h, k) => {
        o[h] = (r[k] ?? '').trim()
      })
      return o
    }),
  }
}
