// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, type App } from 'vue'
import MagnitudeSlider from '~/components/alert/MagnitudeSlider.vue'
import { fromMag, matches } from '~/lib/area'
import type { Quake } from '~/types/api'

/** The thumb is 44 px wide and travels 300: 30 px a step. */
const [THUMB, TRAVEL] = [44, 300]
let app: App
const value = ref(4)
/** Every value it was given, in order. */
let chosen: number[]

async function slider(start: number, note?: string) {
  value.value = start
  chosen = []
  app = createApp(() => h(MagnitudeSlider, { 'modelValue': value.value, note, 'onUpdate:modelValue': (v: number) => { chosen.push(v); value.value = v } }))
  app.mount(document.body.appendChild(document.createElement('div')))
  await nextTick() // only then does the thumb know its place
  return document.querySelector<HTMLElement>('[role=slider]')!
}
const root = () => document.querySelector<HTMLElement>('[data-slider-impl]')!
const at = (mag: number) => (mag - 2) / 5 * TRAVEL + THUMB / 2
async function pointer(type: string, target: Element, x: number) {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, clientX: x }))
  await nextTick()
}
async function press(key: string) {
  document.querySelector('[role=slider]')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  await nextTick()
  return value.value
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const thumb = this.getAttribute('role') === 'slider'
    return new DOMRect(thumb ? at(value.value) - THUMB / 2 : 0, 0, thumb ? THUMB : TRAVEL + THUMB, 44)
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(THUMB)
  const held = new Set<Element>()
  Object.assign(Element.prototype, {
    setPointerCapture(this: Element) { held.add(this) },
    hasPointerCapture(this: Element) { return held.has(this) },
    releasePointerCapture(this: Element) { held.delete(this) },
  })
})
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('the magnitude slider', () => {
  it('says its name, its value and the note', async () => {
    const thumb = await slider(3.5, 'A note.')
    const named = (attr: string) => document.getElementById(thumb.getAttribute(attr)!)!.textContent
    expect(named('aria-labelledby')).toBe('From magnitude')
    expect(named('aria-describedby')).toBe('A note.')
    expect(['aria-valuenow', 'aria-valuetext', 'aria-valuemin', 'aria-valuemax', 'tabindex'].map(a => thumb.getAttribute(a))).toEqual(['3.5', '3.5', '2', '7', '0'])
    expect(document.body.textContent).toBe('From magnitudeM3.5+234567A note.')
    expect(document.querySelectorAll('i[class*=w-px]')).toHaveLength(11)
  })

  it('goes from step to step with the keys, and stops at the ends', async () => {
    await slider(3.5)
    expect([await press('ArrowRight'), await press('ArrowUp'), await press('ArrowLeft'), await press('ArrowDown')]).toEqual([4, 4.5, 4, 3.5])
    expect([await press('Home'), await press('ArrowLeft'), await press('End'), await press('ArrowRight')]).toEqual([2, 2, 7, 7])
  })

  it('rests on steps only while it is dragged, and leaves one halfway to the next', async () => {
    const thumb = await slider(3.5)
    // held at its edge, not in its middle
    const grab = at(3.5) + 15
    await pointer('pointerdown', thumb, grab)
    for (const by of [0, 14, 16, 31, 44, 46, 30, 14]) await pointer('pointermove', thumb, grab + by)
    expect(chosen).toEqual([4, 4.5, 4, 3.5])
    for (let x = -200; x < 400; x += 7) await pointer('pointermove', thumb, x)
    await pointer('pointerup', thumb, 400)
    expect(chosen.every(v => v >= 2 && v <= 7 && Number.isInteger(v * 2))).toBe(true)
    expect(value.value).toBe(7)
  })

  it('takes the step nearest to a tap', async () => {
    await slider(4)
    for (const [x, mag] of [[at(5.5), 5.5], [at(2.5) + 14, 2.5], [at(2.5) + 16, 3], [0, 2], [TRAVEL + THUMB, 7]] as const) {
      await pointer('pointerdown', root(), x)
      await pointer('pointerup', root(), x)
      expect(value.value).toBe(mag)
    }
  })

  it('keeps its value when the finger scrolls the page', async () => {
    await slider(4)
    await pointer('pointerdown', root(), at(6))
    await pointer('pointercancel', root(), at(6))
    expect(value.value).toBe(4)
  })

  it('shows a stored value that is no step as it is, and leaves it alone', async () => {
    for (const [stored, left] of [[3.3, 26], [1.5, 0], [8, 100]] as const) {
      const thumb = await slider(stored)
      expect([thumb.getAttribute('aria-valuetext'), document.body.textContent, chosen]).toEqual([String(stored), `From magnitudeM${stored}+234567`, []])
      expect(Number.parseFloat(document.querySelector<HTMLElement>('i[class*=rounded-full]')!.style.left)).toBeCloseTo(left)
      app.unmount()
      document.body.replaceChildren()
    }
    await slider(3.3)
    expect(Number.isInteger(await press('ArrowRight') * 2)).toBe(true)
  })
})

it('a minimum with a half is written and compared as it is', () => {
  expect([3.5, 4, 3.3].map(fromMag)).toEqual(['M3.5+', 'M4+', 'M3.3+'])
  const alert = { area: { kind: 'near', lat: -8, lon: 120 } as const, minMag: 3.5 }
  const told = (mag: number | null) => matches(alert, { mag, lat: -8, lon: 120 } as Quake)
  expect([3.4, 3.5, 3.6, null].map(told)).toEqual([false, true, true, false])
})
