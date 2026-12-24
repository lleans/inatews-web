import { describe, expect, it } from 'vitest'
import { direction, settle, turn } from '../app/lib/gesture'

describe('the phone panel', () => {
  const stops = [0, 420, 506] // tall, as it opens, at its smallest
  it('rests at the nearest stop', () => {
    expect(settle(180, 0, stops)).toBe(0)
    expect(settle(400, 0, stops)).toBe(420)
    expect(settle(480, 0.1, stops)).toBe(506)
  })
  it('goes one stop on with a flick, and never past the last', () => {
    expect(settle(20, 1, stops)).toBe(420)
    expect(settle(430, 1, stops)).toBe(506)
    expect(settle(500, -1, stops)).toBe(420)
    expect(settle(410, -1, stops)).toBe(0)
    expect(settle(506, 1, stops)).toBe(506)
    expect(settle(0, -1, stops)).toBe(0)
  })
})

describe('swiping between tabs', () => {
  it('turns after a third of the width or a flick', () => {
    expect(turn(-130, 0, 390)).toBe(1)
    expect(turn(130, 0, 390)).toBe(-1)
    expect(turn(-60, 0, 390)).toBe(0)
    expect(turn(-60, -0.8, 390)).toBe(1)
  })
  it('does not turn for a twitch or a flick back', () => {
    expect(turn(-12, -2, 390)).toBe(0)
    expect(turn(-60, 0.8, 390)).toBe(0)
  })
  it('leaves scrolling alone', () => {
    expect(direction(3, 4)).toBeNull()
    expect(direction(10, 30)).toBe('along')
    expect(direction(20, 19)).toBe('along')
    expect(direction(-30, 8)).toBe('side')
  })
})
