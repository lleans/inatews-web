// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, ref, type App } from 'vue'
import DepthSlider from '~/components/alert/DepthSlider.vue'

let app: App
const depth = ref<number>()
async function mount(start?: number) {
  depth.value = start
  app = createApp(() => h(DepthSlider, { 'modelValue': depth.value, 'onUpdate:modelValue': (v?: number) => { depth.value = v } }))
  app.mount(document.body.appendChild(document.createElement('div')))
  await nextTick() // only then does the thumb know its place
}
const thumb = () => document.querySelector('[role=slider]')!
async function press(key: string) {
  thumb().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  await nextTick()
  return depth.value
}
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
})

describe('the depth slider', () => {
  it('stands at its end without a limit, and says so', async () => {
    await mount()
    expect([thumb().getAttribute('aria-valuetext'), thumb().getAttribute('aria-describedby')]).toEqual(['Any', null])
    expect(document.body.textContent).toBe('Maximum depthAny60120180240Any')
  })

  it('goes from no limit to 300 km and back, in steps of 15', async () => {
    await mount()
    expect([await press('ArrowLeft'), await press('ArrowLeft'), await press('ArrowRight'), await press('ArrowRight')]).toEqual([300, 285, 300, undefined])
    expect([await press('Home'), await press('ArrowLeft'), await press('End')]).toEqual([15, 15, undefined])
  })

  it('shows a stored value that is no step as it is, and goes on from there in steps', async () => {
    await mount(100)
    expect([thumb().getAttribute('aria-valuetext'), depth.value]).toEqual(['100 km', 100])
    expect((await press('ArrowRight'))! % 15).toBe(0)
  })

  it('says with a limit that tsunami warnings come all the same', async () => {
    await mount(100)
    expect(thumb().getAttribute('aria-valuetext')).toBe('100 km')
    expect(document.getElementById(thumb().getAttribute('aria-describedby')!)!.textContent).toBe('Tsunami warnings at any depth')
  })
})
