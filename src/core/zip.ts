// A minimal zip reader for GTFS feeds, run in the browser so the feed never leaves the device.
// It reads the central directory, supports stored and deflated entries, checks each entry's CRC-32,
// and refuses what it cannot read correctly (zip64, encryption, other compression methods)
// instead of returning partial data.

export class ZipError extends Error {}

export interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  size: number
  crc: number
  localOffset: number
  encrypted: boolean
}

/** Refuse archives that would inflate past this many bytes in total. */
export const MAX_TOTAL_BYTES = 150 * 1024 * 1024

const EOCD = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50

export function listZip(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocd = -1
  for (let p = bytes.length - 22; p >= Math.max(0, bytes.length - 22 - 0xffff); p--) {
    if (view.getUint32(p, true) === EOCD) {
      eocd = p
      break
    }
  }
  if (eocd < 0) throw new ZipError('This file is not a zip archive (no end-of-archive record found).')
  const count = view.getUint16(eocd + 10, true)
  const cdSize = view.getUint32(eocd + 12, true)
  const cdOffset = view.getUint32(eocd + 16, true)
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new ZipError('This zip uses the zip64 format, which this reader does not support.')
  }
  if (cdOffset + cdSize > eocd) throw new ZipError('The zip directory points outside the file; the archive is damaged.')
  const entries: ZipEntry[] = []
  const decoder = new TextDecoder()
  let p = cdOffset
  for (let k = 0; k < count; k++) {
    if (p + 46 > bytes.length || view.getUint32(p, true) !== CENTRAL) {
      throw new ZipError('The zip directory is damaged.')
    }
    const flags = view.getUint16(p + 8, true)
    const nameLen = view.getUint16(p + 28, true)
    const extraLen = view.getUint16(p + 30, true)
    const commentLen = view.getUint16(p + 32, true)
    entries.push({
      name: decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen)),
      method: view.getUint16(p + 10, true),
      crc: view.getUint32(p + 16, true),
      compressedSize: view.getUint32(p + 20, true),
      size: view.getUint32(p + 24, true),
      localOffset: view.getUint32(p + 42, true),
      encrypted: (flags & 1) === 1,
    })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

let crcTable: Uint32Array | null = null

export function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Read the entries whose names pass `want`, checked against their CRC-32. */
export async function readZip(bytes: Uint8Array, want: (name: string) => boolean = () => true): Promise<Map<string, Uint8Array>> {
  const entries = listZip(bytes).filter((e) => !e.name.endsWith('/') && want(e.name))
  const total = entries.reduce((sum, e) => sum + e.size, 0)
  if (total > MAX_TOTAL_BYTES) {
    throw new ZipError(`The feed would take ${Math.round(total / 1048576)} MB once unpacked; this app reads feeds up to ${MAX_TOTAL_BYTES / 1048576} MB.`)
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const out = new Map<string, Uint8Array>()
  for (const e of entries) {
    if (e.encrypted) throw new ZipError(`${e.name} is encrypted; this reader cannot open it.`)
    if (e.method !== 0 && e.method !== 8) {
      throw new ZipError(`${e.name} uses compression method ${e.method}; only stored and deflated files are supported.`)
    }
    const p = e.localOffset
    if (p + 30 > bytes.length || view.getUint32(p, true) !== LOCAL) throw new ZipError(`The zip entry for ${e.name} is damaged.`)
    const start = p + 30 + view.getUint16(p + 26, true) + view.getUint16(p + 28, true)
    const end = start + e.compressedSize
    if (end > bytes.length) throw new ZipError(`${e.name} is cut short; the archive is incomplete.`)
    const raw = bytes.subarray(start, end)
    let data: Uint8Array
    try {
      data = e.method === 0 ? raw.slice() : await inflateRaw(raw)
    } catch {
      throw new ZipError(`${e.name} could not be decompressed; the archive is damaged.`)
    }
    if (data.length !== e.size || crc32(data) !== e.crc) throw new ZipError(`${e.name} failed its checksum; the archive is damaged.`)
    out.set(e.name, data)
  }
  return out
}
