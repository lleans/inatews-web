/* BMKG uploads the maps of a message some seconds after the message itself. */

/** How long after a miss the map is asked for again: first as the API does (`SEA_AGAIN`), then every LATER. */
const AGAIN = [3e3, 4e3, 5e3]
const LATER = 15e3
/** What is missing from an older message will not come any more. */
const YOUNG = 5 * 60e3

/** Asks until the map is there. Rejects with the last miss once the message is too old or the reader has `gone`; `missed`
    hears of those before. */
export async function untilThere<T>(ask: () => Promise<T>, sentAt: string | null, gone: AbortSignal, missed: () => void): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await ask()
    } catch (miss) {
      const left = Date.parse(sentAt ?? '') + YOUNG - Date.now()
      if (gone.aborted || !(left > 0)) throw miss
      missed()
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, Math.min(AGAIN[n] ?? LATER, left))
        gone.addEventListener('abort', () => {
          clearTimeout(timer)
          reject(miss)
        })
      })
    }
  }
}
