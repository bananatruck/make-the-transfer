// Writes public/sample-gtfs.zip from the bundled sample timetable, so visitors can try the import.
// Usage: node scripts/make-sample-zip.ts   (tests/sampleZip.test.ts fails if the file is out of date)
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sampleFeedFiles } from '../src/sample/sampleFeed.ts'
import { filesToZip } from './zipWriter.ts'

export const SAMPLE_ZIP_PATH = join(import.meta.dirname, '..', 'public', 'sample-gtfs.zip')

export function sampleZip(): Uint8Array {
  return filesToZip(sampleFeedFiles())
}

if (process.argv[1] === import.meta.filename) {
  writeFileSync(SAMPLE_ZIP_PATH, sampleZip())
  console.log(`wrote ${SAMPLE_ZIP_PATH}`)
}
