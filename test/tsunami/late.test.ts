/* BMKG uploads the maps of a message some seconds after it. What the page does until then, and when a map hangs. */
import type { TsunamiEvent, TsunamiMessage } from '~/types/api'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { untilThere } from '~/lib/tsunami/late'
import { loadLayer } from '~/lib/tsunami/layers'
import { readPictures } from './pictures'

const SENT = Date.parse('2026-12-24T11:00:00.000Z')
beforeEach(() => { vi.useFakeTimers({ now: SENT }) })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a map that is not there', () => {
  /** `asked`: when, in seconds after the message. The map is there `from` then on. */
  function look(from: number, { since = 1, sentAt = new Date(SENT).toISOString() as string | null } = {}) {
    vi.setSystemTime(SENT + since * 1000)
    const [asked, missed, gone] = [[] as number[], vi.fn(), new AbortController()]
    const result = untilThere(async () => {
      const now = (Date.now() - SENT) / 1000
      asked.push(now)
      await new Promise(answer => setTimeout(answer, 100))
      if (now < from) throw new Error('not there')
      return 'the map'
    }, sentAt, gone.signal, missed).catch(String)
    return { asked, missed, gone, result }
  }
  const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)

  it('is asked for again after 3, 4 and 5 seconds and then every 15, until it is there', async () => {
    const { asked, missed, result } = look(60)
    await pass(600)
    expect(asked.map(Math.floor)).toEqual([1, 4, 8, 13, 28, 43, 58, 73])
    expect(missed).toHaveBeenCalledTimes(7)
    expect(await result).toBe('the map')
  })
  it('is given up when its message is five minutes old', async () => {
    const { asked, missed, result } = look(Infinity)
    await pass(600)
    expect(asked.at(-1)).toBe(300)
    expect(missed).toHaveBeenCalledTimes(asked.length - 1)
    expect(await result).toBe('Error: not there')
  })
  it.each([['five minutes old', { since: 300 }], ['of unknown age', { sentAt: null }]])('is asked for once when its message is %s', async (_, message) => {
    const { asked, missed, result } = look(Infinity, message)
    await pass(600)
    expect(asked).toHaveLength(1)
    expect(missed).not.toHaveBeenCalled()
    expect(await result).toBe('Error: not there')
  })
  it('is not asked for any more once the reader has gone', async () => {
    const waiting = look(Infinity)
    await pass(2)
    waiting.gone.abort()
    expect(vi.getTimerCount()).toBe(0)
    await pass(600)
    expect(waiting.asked).toHaveLength(1)
    expect(await waiting.result).toBe('Error: not there')

    const asking = look(Infinity)
    asking.gone.abort()
    await pass(600)
    expect(asking.asked).toHaveLength(1)
    expect(asking.missed).not.toHaveBeenCalled()
  })
})

describe('a picture of BMKG’s', () => {
  const set = readPictures().find(s => s.id === '20251010085144')!
  const PICTURES: Record<string, typeof set.arrival> = { 'tt.png': set.arrival, 'ssh.png': set.height, 'wz.png': set.warning }
  /** BMKG takes the request for these and does not answer. */
  let hanging: string[]
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (!hanging.includes(url)) return new Response(url, { headers: { etag: url } })
    return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)))
  })
  beforeEach(() => {
    hanging = []
    request.mockClear()
    vi.stubGlobal('fetch', request)
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const limit = new AbortController()
      setTimeout(() => limit.abort(new DOMException('took too long', 'TimeoutError')), ms)
      return limit.signal
    })
  })

  it('counts as missing when BMKG does not say within 20 seconds whether it is there', async () => {
    hanging = ['ssh.png']
    const message = { wibId: '20261224180000', lat: 7.34, lon: 126.87, maps: { arrival: 'tt.png', height: 'ssh.png', warning: 'wz.png' } } as TsunamiMessage
    const ended = vi.fn()
    loadLayer({ messages: [message] } as TsunamiEvent, message, 'height').then(() => ended('there'), () => ended('missing'))
    await vi.advanceTimersByTimeAsync(19e3)
    expect(ended).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2e3)
    expect(ended).toHaveBeenCalledExactlyOnceWith('missing')
  })

  describe('in the worker', () => {
    interface Answer { id: string, made?: unknown, error?: string }
    let answers: Answer[]
    let ask: (name: 'height' | 'coast', own: string) => void
    beforeEach(async () => {
      answers = []
      const self = { postMessage: (answer: Answer) => answers.push(answer) } as { postMessage: unknown, onmessage: (e: unknown) => void }
      vi.stubGlobal('self', self)
      vi.stubGlobal('WorkerGlobalScope', Object)
      vi.stubGlobal('createImageBitmap', async (file: Blob) => PICTURES[await file.text()])
      vi.stubGlobal('OffscreenCanvas', class {
        getContext() {
          let drawn: unknown
          return { drawImage: (picture: unknown) => { drawn = picture }, getImageData: () => drawn }
        }
      })
      vi.resetModules()
      await import('~/lib/tsunami/worker')
      ask = (name, own) => self.onmessage({ data: { id: name, request: { name, base: 'tt.png', own, epicentres: [set.epicentre] } } })
    })

    it('is read once for both layers when they ask at the same time', async () => {
      ask('height', 'ssh.png')
      ask('coast', 'wz.png')
      await vi.waitFor(() => expect(answers).toHaveLength(2))
      expect(request.mock.calls.map(([url]) => url).sort()).toEqual(['ssh.png', 'tt.png', 'wz.png'])
      // one after the other they get the same, and BMKG is asked anew
      ask('height', 'ssh.png')
      await vi.waitFor(() => expect(answers).toHaveLength(3))
      ask('coast', 'wz.png')
      await vi.waitFor(() => expect(answers).toHaveLength(4))
      const made = answers.map(answer => answer.made)
      expect(made).not.toContain(null)
      expect(made.slice(2)).toEqual(made.slice(0, 2))
      expect(request).toHaveBeenCalledTimes(7)
    })
    it('has a minute to come, as over a crowded network, and is given up after that', async () => {
      hanging = ['ssh.png']
      ask('height', 'ssh.png')
      await vi.advanceTimersByTimeAsync(59e3)
      expect(answers).toEqual([])
      await vi.advanceTimersByTimeAsync(2e3)
      expect(answers).toMatchObject([{ id: 'height', error: expect.stringContaining('took too long') }])
    })
  })
})
