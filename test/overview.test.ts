import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Quake, QuakeDetail } from '~/types/api'
import { inArea, matches, parseAlert } from '~/lib/area'
import { since, sinceShort, wibShort } from '~/lib/format'
import { placeLang, placeName } from '~/lib/places'
import { instructions, nearby, tsunamiState } from '~/lib/overview'
import { headline } from '~/lib/quakeList'

const quakeFile = (id: string): QuakeDetail => JSON.parse(readFileSync(new URL(`./fixtures/quake-${id}.json`, import.meta.url)).toString())
it('finds the place BMKG measures from', () => {
  expect(nearby(quakeFile('bmg2026yrvr'))).toEqual({ km: 103, direction: 'northwest', place: 'Saburaijua' })
  expect(nearby(quakeFile('20260815073130'))).toEqual({ km: 30, direction: 'northeast', place: 'Mbay' })
  expect(nearby(quakeFile('bmg2026zazw'))).toBeNull()
})

it('leaves the country out of place names', () => {
  expect(placeName('South of Sumba, Indonesia')).toBe('South of Sumba')
  expect(placeName('Savu Sea')).toBe('Savu Sea')
})

it('puts BMKG’s distances from a town into English', () => {
  expect(placeName('di darat 42 km tenggara Palu')).toBe('On land, 42 km southeast of Palu')
  expect(placeName('Pusat gempa berada di laut 18 km Barat Laut Lombok Barat')).toBe('At sea, 18 km northwest of Lombok Barat')
  expect(placeName('Pusat gempa berada di darat, 2 km timur laut Gianyar')).toBe('On land, 2 km northeast of Gianyar')
  expect(placeName('244 km BaratLaut PULAUKARATUNG-SULUT')).toBe('244 km northwest of Pulau Karatung')
  expect(placeName('31km BaratDaya BENGKULUSELATAN')).toBe('31 km southwest of Bengkulu Selatan')
  expect(placeName('di darat 9 km BaratDaya Tojo Una-Una')).toBe('On land, 9 km southwest of Tojo Una-Una')
  expect(placeLang({ place: 'di darat 42 km tenggara Palu', placeLang: 'id' })).toBe('en')
  expect(placeLang({ place: 'Laut Banda', placeLang: 'id' })).toBe('id')
})

it('is not held up by a hostile place name', () => {
  const long = 200_000
  const hostile = ['1'.repeat(long), `1${' '.repeat(long)}`, `di laut${' '.repeat(long)}`, `1 km Timur${' '.repeat(long)}\nx`, `${'1 km Timur '.repeat(long / 11)}\nx`, 'a'.repeat(long)]
  for (const text of hostile) {
    const start = performance.now()
    placeName(text)
    // a few ms each; the quadratic pattern took many seconds
    expect(performance.now() - start).toBeLessThan(200)
  }
})

describe('tsunami', () => {
  const NOW = Date.parse('2026-12-23T00:00:00Z')
  it('only repeats what BMKG says', () => {
    expect(tsunamiState(quakeFile('bmg2026yrvr'), NOW)).toEqual({ kind: 'clear', quote: 'tidak berpotensi TSUNAMI' })
    expect(tsunamiState(quakeFile('bmg2026zazw'), NOW)).toEqual({ kind: 'no-alert' })
    const real = quakeFile('20260815073130')
    expect(tsunamiState(real, NOW).kind).toBe('ended')
    const open = { ...real, quake: { ...real.quake, tsunami: { ...real.quake.tsunami!, ended: false } } }
    const hours = (n: number) => Date.parse(real.quake.time) + n * 3600e3
    expect(tsunamiState(open, hours(23)).kind).toBe('active')
    expect(tsunamiState(open, hours(25)).kind).toBe('unknown')
  })
  it('does not read a felt notice as all clear', () => {
    const detail = quakeFile('bmg2026yrvr')
    expect(tsunamiState({ ...detail, alerts: detail.alerts.filter(a => a.felt) }, NOW).kind).toBe('silent')
  })
})

it('translates only sentences it knows', () => {
  expect(instructions(quakeFile('bmg2026yrvr').alerts)).toEqual([{ text: 'Hati-hati terhadap gempabumi susulan yang mungkin terjadi', english: 'Watch out for aftershocks.' }])
  expect(instructions(quakeFile('20260815073130').alerts)[0]!.english).toBeNull()
})

describe('headline', () => {
  const now = Date.parse('2026-12-23T10:00:00Z')
  const at = (minutes: number, more: Partial<Quake>) => ({ ...quakeFile('bmg2026zazw').quake, time: new Date(now - minutes * 60e3).toISOString(), ...more })
  it('keeps a strong quake on top while smaller ones follow', () => {
    expect(headline([at(1, { id: 'small' }), at(30, { id: 'big', mag: 5.4 })], now)).toMatchObject({ quake: { id: 'big' }, notable: true })
    expect(headline([at(1, { id: 'small' }), at(130, { id: 'big', mag: 5.4 })], now)).toMatchObject({ quake: { id: 'small' }, notable: false })
    expect(headline([], now)).toBeNull()
  })

  const warning = { subject: 'Warning Tsunami PD-2', headline: 'x', ended: false }
  const warned = (minutes: number, more: Partial<Quake> = {}) => at(minutes, { id: 'warned', mag: 7.7, tsunami: warning, ...more })
  const strong = at(3, { id: 'strong', mag: 5.2 })
  const later = [at(1, { id: 'small' }), at(2, { id: 'felt', felt: 'III Ende' }), strong]
  it('leads with the quake of a tsunami warning for as long as it is in force, whatever follows', () => {
    for (const minutes of [5, 121, 24 * 60 - 1]) expect(headline([...later, warned(minutes)], now)?.quake.id, `after ${minutes} minutes`).toBe('warned')
    expect(headline([...later, warned(60, { id: 'second' }), warned(90)], now)?.quake.id).toBe('second')
  })
  it('goes back to its rule when BMKG ends the warning, and a day after one that it never closes', () => {
    const ended = { tsunami: { ...warning, ended: true } }
    expect(headline([...later, warned(30, ended)], now)?.quake.id).toBe('felt')
    expect(headline([later[0]!, warned(30, ended)], now)?.quake.id).toBe('warned')
    expect(headline([later[0]!, warned(130, ended)], now)?.quake.id).toBe('small')
    expect(headline([...later, warned(24 * 60)], now)?.quake.id).toBe('felt')
    expect(headline([later[0]!, warned(24 * 60)], now)?.quake.id).toBe('small')
  })
  it('calls the warned quake the latest strong or felt one only until another follows', () => {
    expect(headline([later[0]!, warned(200)], now)).toMatchObject({ notable: true, latest: true })
    expect(headline([strong, warned(200)], now)).toMatchObject({ notable: true, latest: false })
    expect(headline([strong], now)).toMatchObject({ notable: true, latest: true })
    expect(headline([later[0]!], now)).toMatchObject({ notable: false, latest: true })
  })
})

describe('area alert', () => {
  const quake = quakeFile('bmg2026yrvr').quake // 9.79 S, 121.37 E, M5.9
  it('matches a box, a distance and a strength', () => {
    const box = { kind: 'box', west: 120, east: 122, south: -10, north: -9 } as const
    expect(matches({ area: box, minMag: 5 }, quake)).toBe(true)
    expect(matches({ area: box, minMag: 6 }, quake)).toBe(false)
    expect(matches({ area: box, minMag: 2 }, { ...quake, mag: null })).toBe(false)
    expect(inArea({ kind: 'near', lat: -10.17, lon: 123.6 }, quake)).toBe(true) // Kupang, 250 km
    expect(inArea({ kind: 'near', lat: -6.2, lon: 106.8 }, quake)).toBe(false) // Jakarta
  })
  it('ignores a damaged saved setting', () => {
    expect(parseAlert(null)).toBeNull()
    expect(parseAlert('{oops')).toBeNull()
    expect(parseAlert('{"area":{"kind":"box","west":1},"minMag":4}')).toBeNull()
    const good = { area: { kind: 'near', lat: -6, lon: 106 }, minMag: 4 }
    expect(parseAlert(JSON.stringify(good))).toEqual(good)
  })
})

it('writes times', () => {
  const now = Date.parse('2026-12-20T00:00:00Z')
  expect(wibShort('2026-12-18T07:06:48Z', now)).toBe('18 Dec, 14:06 WIB')
  // a date without a year is read as the last such day
  expect(sinceShort('2025-07-29T23:24:50Z', Date.parse('2026-01-02T00:00:00Z'))).toBe('30 Jul, 06:24 WIB')
  expect(sinceShort('2025-07-29T23:24:50Z', now)).toBe('30 Jul 2025, 06:24 WIB')
  expect(since('2026-12-18T07:06:48Z', Date.parse('2026-12-18T07:07:49Z'))).toBe('61 seconds ago')
  expect(since('2026-12-18T07:06:48Z', Date.parse('2026-12-18T10:06:48Z'))).toBe('3 hours ago')
  // 11 min 31 s, but a list was last drawn at 11 min 22 s
  expect(since('2026-12-18T07:06:48Z', Date.parse('2026-12-18T07:18:19Z'))).toBe('11 minutes ago')
})
