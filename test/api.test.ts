import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '~/lib/api'

const answer = (status: number, code: string) => vi.stubGlobal('fetch', async () => Response.json({ error: { code, message: 'Why.' } }, { status }))

describe('what went wrong', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([[404, 'unknown_quake', 'not-found'], [400, 'bad_id', 'not-found'], [400, 'bad_query', 'server'], [503, 'no_data', 'server']])('%i %s is read as %s', async (status, code, kind) => {
    answer(status, code)
    await expect(api.quake('<script>')).rejects.toMatchObject({ kind, message: 'Why.' })
  })
})
