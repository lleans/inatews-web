import { describe, expect, it } from 'vitest'
import type { Quake } from '~/types/api'
import { shareTags } from '~/lib/share'

const quake: Quake = {
  id: 'bmg2026zcka', bmgId: 'bmg2026zcka', wibIds: [], time: '2026-12-24T01:43:18.020Z', lat: -8.1, lon: 121.2, depth: 5.2, mag: 5.25, place: 'Flores Region, Indonesia', placeLang: 'en',
  reviewed: true, phases: 20, felt: null, tsunami: null, firstSeen: '2026-12-24T01:45:24.000Z', updatedAt: '2026-12-24T01:47:25.000Z',
}

describe('a shared link', () => {
  it('names the quake, its time in WIB and its picture', () => {
    const { title, contents, address } = shareTags(quake, 'https://site.test', 'https://api.test')
    expect(title).toBe('M5.3 Flores Region')
    expect(contents['meta[property="og:description"]']).toBe('24 Dec 2026, 08:43 WIB, 5 km deep. Unofficial, from BMKG data.')
    expect(contents['meta[property="og:image"]']).toBe(`https://api.test/v1/quakes/bmg2026zcka/picture.png?v=${Date.parse(quake.updatedAt)}`)
    expect(address).toBe('https://site.test/quake/bmg2026zcka')
  })
  it('says first when BMKG has a tsunami message', () => {
    const warned = { ...quake, tsunami: { subject: 'PD-1', headline: 'x', ended: false } } as Quake
    expect(shareTags(warned, '', '').contents['meta[name="description"]']).toMatch(/^Tsunami message from BMKG\. 24 Dec/)
  })
})
