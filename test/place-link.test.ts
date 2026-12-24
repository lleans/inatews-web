import { describe, expect, it } from 'vitest'
import { digitsOf, formatPlace, mapsUrl } from '~/lib/geo'

describe('the place of an instrument', () => {
  it('is written as exactly as it was published', () => {
    const [station, gauge] = [{ lat: -8.273, lon: 124.723 }, { lat: -8.5, lon: 121.81 }]
    expect(formatPlace(station, digitsOf(station))).toBe('8.273° S, 124.723° E')
    expect(formatPlace(gauge, digitsOf(gauge))).toBe('8.50° S, 121.81° E')
    expect(digitsOf(gauge)).toBe(2)
  })
  it('never claims more than about 10 m', () => {
    expect(digitsOf({ lat: 3.6579, lon: 97.37439 })).toBe(4)
    expect(digitsOf({ lat: 1, lon: 109 })).toBe(2)
  })
  it('opens as a pin, west and south included', () => {
    expect(mapsUrl({ lat: -8.731, lon: 116.072 })).toBe('https://www.google.com/maps/search/?api=1&query=-8.731%2C116.072')
    expect(mapsUrl({ lat: 21.593, lon: -158.103 })).toContain('query=21.593%2C-158.103')
  })
})
