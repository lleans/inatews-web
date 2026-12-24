/* miniSEED 2 decoder (SEED 2.4 data records). No DOM, so it also runs in a worker or in Node.
   Handles blockettes 100, 1000 and 1001, both byte orders, int16, int32, float32, float64,
   Steim-1 and Steim-2, time corrections, several records, gaps and overlaps.
   Checked sample for sample against ObsPy (2026-12-23). */

type Samples = Int32Array | Float32Array | Float64Array
interface MseedRecord { id: string, start: number, rate: number, samples: Samples, encoding: number }

/** Unbroken samples; `start` is ms since 1970 UTC. */
export interface Segment { start: number, samples: Int32Array | Float64Array }
export interface Channel { id: string, rate: number, segments: Segment[], gaps: number, overlaps: number }

const ENCODING_SIZE: Record<number, number> = { 1: 2, 3: 4, 4: 4, 5: 8 }

const ascii = (bytes: Uint8Array, at: number, len: number) => String.fromCharCode(...bytes.subarray(at, at + len)).trim()

function sampleRate(factor: number, multiplier: number): number {
  if (!factor || !multiplier) return 0
  if (factor > 0) return multiplier > 0 ? factor * multiplier : -factor / multiplier
  return multiplier > 0 ? -multiplier / factor : 1 / (factor * multiplier)
}

/* Signed bit field of `bits` bits, `shift` bits up from the bottom of a word. */
const field = (word: number, shift: number, bits: number) => (word << (32 - bits - shift)) >> (32 - bits)

/** Differences of one Steim frame set, integrated from the forward constant X0 and checked against Xn. */
function steim(view: DataView, start: number, end: number, count: number, version: number, le: boolean): Int32Array {
  const out = new Int32Array(count)
  let n = 0
  let x0 = 0
  let xn = 0
  let value = 0
  let first = true
  const push = (d: number) => {
    if (n >= count) return
    // The first difference refers to the previous record; X0 gives the first sample instead.
    value = first ? x0 : (value + d) | 0
    first = false
    out[n++] = value
  }
  for (let frame = start; frame + 64 <= end && n < count; frame += 64) {
    const nibbles = view.getUint32(frame, le)
    let w = 1
    if (frame === start) {
      x0 = view.getInt32(frame + 4, le)
      xn = view.getInt32(frame + 8, le)
      w = 3
    }
    for (; w < 16 && n < count; w += 1) {
      const code = (nibbles >>> (30 - 2 * w)) & 3
      const at = frame + 4 * w
      if (code === 0) continue
      if (code === 1) {
        for (let k = 0; k < 4; k += 1) push(view.getInt8(at + k))
      } else if (version === 1) {
        if (code === 2) { push(view.getInt16(at, le)); push(view.getInt16(at + 2, le)); }
        else push(view.getInt32(at, le))
      } else {
        const word = view.getUint32(at, le)
        const dnib = word >>> 30
        let num = 0
        let bits = 0
        if (code === 2) {
          if (dnib === 1) { num = 1; bits = 30; }
          else if (dnib === 2) { num = 2; bits = 15; }
          else if (dnib === 3) { num = 3; bits = 10; }
        } else if (dnib === 0) { num = 5; bits = 6; }
        else if (dnib === 1) { num = 6; bits = 5; }
        else if (dnib === 2) { num = 7; bits = 4; }
        if (!num) throw new Error('Steim-2: invalid difference code')
        for (let k = num - 1; k >= 0; k -= 1) push(field(word, k * bits, bits))
      }
    }
  }
  if (n !== count) throw new Error(`Steim-${version}: got ${n} of ${count} samples`)
  if (count && out[count - 1] !== xn) throw new Error(`Steim-${version}: last sample does not match the integration constant`)
  return out
}

function plain(view: DataView, start: number, end: number, count: number, encoding: number, le: boolean): Samples {
  const size = ENCODING_SIZE[encoding]!
  if (start + count * size > end) throw new Error('Record is shorter than its sample count')
  const out = encoding === 4 ? new Float32Array(count) : encoding === 5 ? new Float64Array(count) : new Int32Array(count)
  const read = ({ 1: 'getInt16', 3: 'getInt32', 4: 'getFloat32', 5: 'getFloat64' } as const)[encoding as 1 | 3 | 4 | 5]
  for (let i = 0; i < count; i += 1) out[i] = view[read](start + i * size, le)
  return out
}

/** One record at `at`. Returns { length, record } where record is null when it holds no waveform. */
function readRecord(bytes: Uint8Array, view: DataView, at: number): { length: number, record: MseedRecord | null } {
  if (at + 48 > bytes.length) throw new Error('Truncated record header')
  const plausible = (le: boolean) => {
    const year = view.getUint16(at + 20, le)
    const day = view.getUint16(at + 22, le)
    return year >= 1900 && year <= 2100 && day >= 1 && day <= 366
  }
  const le = !plausible(false)
  if (le && !plausible(true)) throw new Error('Not a miniSEED 2 record')

  const count = view.getUint16(at + 30, le)
  let rate = sampleRate(view.getInt16(at + 32, le), view.getInt16(at + 34, le))
  const activity = view.getUint8(at + 36)
  const correction = view.getInt32(at + 40, le)
  const dataAt = view.getUint16(at + 44, le)

  let encoding = -1
  let dataLe = le
  let length = 0
  let micros = 0
  let next = view.getUint16(at + 46, le)
  for (let guard = 0; next && at + next + 8 <= bytes.length && guard < 20; guard += 1) {
    const type = view.getUint16(at + next, le)
    if (type === 1000) {
      encoding = view.getUint8(at + next + 4)
      dataLe = view.getUint8(at + next + 5) === 0
      length = 2 ** view.getUint8(at + next + 6)
    } else if (type === 1001) {
      micros = view.getInt8(at + next + 5)
    } else if (type === 100) {
      rate = view.getFloat32(at + next + 4, le)
    }
    const following = view.getUint16(at + next + 2, le)
    if (following && following <= next) break
    next = following
  }
  if (!length || length < 64) throw new Error('Record has no usable blockette 1000')
  if (at + length > bytes.length) throw new Error('Truncated record')
  // Text and log records have no sample rate.
  if (!count || !rate || encoding === 0) return { length, record: null }

  const year = view.getUint16(at + 20, le)
  let start = Date.UTC(year, 0, 1)
    + (view.getUint16(at + 22, le) - 1) * 86400e3
    + view.getUint8(at + 24) * 3600e3
    + view.getUint8(at + 25) * 60e3
    + view.getUint8(at + 26) * 1e3
    + view.getUint16(at + 28, le) / 10
    + micros / 1000
  // Bit 1 of the activity flags says the correction is already in the start time.
  if (correction && !(activity & 0x02)) start += correction / 10

  const from = at + dataAt
  const to = at + length
  let samples: Samples
  if (encoding === 10 || encoding === 11) samples = steim(view, from, to, count, encoding - 9, dataLe)
  else if (ENCODING_SIZE[encoding]) samples = plain(view, from, to, count, encoding, dataLe)
  else throw new Error(`Unsupported miniSEED encoding ${encoding}`)

  const id = [ascii(bytes, at + 18, 2), ascii(bytes, at + 8, 5), ascii(bytes, at + 13, 2), ascii(bytes, at + 15, 3)].join('.')
  return { length, record: { id, start, rate, samples, encoding } }
}

/** Every waveform record in the buffer, in file order. */
export function readRecords(buffer: ArrayBuffer | Uint8Array): MseedRecord[] {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const records: MseedRecord[] = []
  let at = 0
  while (at + 48 <= bytes.length) {
    const { length, record } = readRecord(bytes, view, at)
    if (record) records.push(record)
    at += length
  }
  return records
}

/**
 * Join records into continuous segments per channel.
 * A jump of more than half a sample forward starts a new segment (a gap); samples that repeat
 * time already covered are dropped (an overlap), keeping what came first.
 * Returns [{ id, rate, segments: [{ start (ms since 1970 UTC), samples }], gaps, overlaps }].
 */
export function assemble(records: MseedRecord[]): Channel[] {
  const channels = new Map<string, MseedRecord[]>()
  for (const r of records) {
    const key = `${r.id}@${r.rate}`
    const list = channels.get(key)
    if (list) list.push(r)
    else channels.set(key, [r])
  }
  return [...channels.values()].map((list) => {
    list.sort((a, b) => a.start - b.start)
    const { id, rate } = list[0]!
    const step = 1000 / rate
    const runs: { start: number, count: number, parts: Samples[] }[] = []
    let gaps = 0
    let overlaps = 0
    for (const r of list) {
      const run = runs[runs.length - 1]
      const expected = run ? run.start + run.count * step : 0
      if (!run || r.start - expected > step / 2) {
        if (run) gaps += 1
        runs.push({ start: r.start, count: r.samples.length, parts: [r.samples] })
        continue
      }
      const repeated = Math.max(0, Math.round((expected - r.start) / step))
      if (repeated) overlaps += 1
      if (repeated >= r.samples.length) continue
      const part = repeated ? r.samples.subarray(repeated) : r.samples
      run.parts.push(part)
      run.count += part.length
    }
    const segments = runs.map(({ start, count, parts }) => {
      const Type = parts.some((p) => p instanceof Float64Array || p instanceof Float32Array) ? Float64Array : Int32Array
      const samples = new Type(count)
      let i = 0
      for (const p of parts) { samples.set(p, i); i += p.length; }
      return { start, samples }
    })
    return { id, rate, segments, gaps, overlaps }
  })
}

export const decodeMseed = (buffer: ArrayBuffer | Uint8Array): Channel[] => assemble(readRecords(buffer))
