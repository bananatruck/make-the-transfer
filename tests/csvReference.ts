// The first, character-by-character reader, kept as the reference the fast reader is checked against.
export function parseCsvReference(text: string): { header: string[]; rows: string[][] } {
  const records: string[][] = []
  let field = ''
  let record: string[] = []
  let quoted = false
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0
  const n = text.length
  // A record is only kept if it holds something, so blank lines and a final newline add nothing.
  const endRecord = () => {
    record.push(field)
    field = ''
    if (record.length > 1 || record[0] !== '') records.push(record)
    record = []
  }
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
    } else if (c === '\r') {
      endRecord()
      i += text[i + 1] === '\n' ? 2 : 1
    } else if (c === '\n') {
      endRecord()
      i++
    } else {
      field += c
      i++
    }
  }
  if (field !== '' || record.length > 0) endRecord()
  const [header = [], ...rows] = records
  return { header: header.map((h) => h.trim()), rows }
}
