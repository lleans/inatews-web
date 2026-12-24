import { expect, it } from 'vitest'
import { AGES, ageStep } from '~/lib/age'

it('sorts quakes into the steps of the map key', () => {
  const now = Date.parse('2026-12-24T12:00:00Z')
  const step = (hoursAgo: number) => AGES[ageStep(new Date(now - hoursAgo * 3600e3).toISOString(), now)]!.name
  expect([0.5, 1, 23.9, 24, 71, 72, 700].map(step)).toEqual(['1 h', '24 h', '24 h', '3 d', '3 d', 'older', 'older'])
  expect(step(-0.1)).toBe('1 h') // a clock that is slow
})
