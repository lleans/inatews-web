import { readFileSync } from 'node:fs'
import type { FeatureCollection } from 'geojson'
import { describe, expect, it } from 'vitest'
import { FAULT_STYLES, faultLayers, faultNote, FAULTS_URL, type Fault } from '~/lib/map/faults'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const shipped = read(`../public${FAULTS_URL}`)
const lines = (JSON.parse(shipped) as FeatureCollection).features.map(f => f.properties as Fault)

describe('fault lines', () => {
  it('names a fault and says in a phrase how it moves', () => {
    expect(faultNote({ kind: 'strike-slip', name: 'Matano' })).toEqual({ title: 'Matano', lines: ['strike-slip, sides slide past each other'] })
    expect(faultNote({ kind: 'thrust', name: 'Flores Backarc Thrust' }).lines).toEqual(['thrust, one side pushed up'])
    expect(faultNote({ kind: 'normal', name: 'Sorong Fault' }).lines).toEqual(['normal, one side dropped'])
  })

  it('says only what a line without a name is', () => {
    expect(faultNote({ kind: 'trench' })).toEqual({ title: 'Subduction trench', lines: [] })
    expect(faultNote({ kind: 'plate' })).toEqual({ title: 'Plate boundary', lines: [] })
  })

  it('has a style and words for every kind in the file', () => {
    const drawn = faultLayers('#000').map(layer => layer.id)
    for (const kind of new Set(lines.map(line => line.kind))) {
      expect(FAULT_STYLES[kind], kind).toBeDefined()
      expect(drawn).toContain(`faults-${kind}`)
    }
    for (const line of lines) expect(faultNote(line).title).toBeTruthy()
  })
})
