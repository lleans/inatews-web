// @vitest-environment happy-dom
import { TooltipProvider } from 'reka-ui'
import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, type App } from 'vue'
import PlaceLink from '~/components/PlaceLink.vue'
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

describe('the line that opens it', () => {
  let app: App
  function link(at: { lat: number, lon: number }, attrs = {}) {
    app = createApp(() => h(TooltipProvider, () => h(PlaceLink, { at, ...attrs })))
    app.mount(document.body.appendChild(document.createElement('div')))
    return document.querySelector('a')!
  }
  afterEach(() => {
    app.unmount()
    document.body.replaceChildren()
  })
  it('is the coordinates and an arrow, and nothing else', () => {
    const line = link({ lat: -5.0142, lon: 119.7517 })
    expect(line.textContent).toBe('5.014° S, 119.752° E')
    expect(line.querySelectorAll('svg')).toHaveLength(1)
    expect(line.getAttribute('aria-label')).toBe('5.014° S, 119.752° E, open in Google Maps')
    expect(new URL(line.href).searchParams.get('query')).toBe('-5.0142,119.7517')
  })
  it('takes the place’s own marks and spacing', () => {
    const line = link({ lat: 1, lon: 109 }, { 'data-shrink': 'rest', 'class': 'mt-2' })
    expect([line.dataset.shrink, line.classList.contains('mt-2'), line.classList.contains('t-caption')]).toEqual(['rest', true, true])
  })
})
