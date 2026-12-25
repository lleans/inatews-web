// @vitest-environment happy-dom
import { TooltipProvider } from 'reka-ui'
import { afterEach, expect, it } from 'vitest'
import { createApp, h, ref, type App } from 'vue'
import WarningSteps from '~/components/tsunami/WarningSteps.vue'
import { stepsOf } from '~/lib/tsunami/events'
import type { TsunamiEvent } from '~/types/api'
import fixture from '../fixtures/tsunamis.json'

const { events } = fixture as { events: TsunamiEvent[] }
let app: App
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
})

it('moves the focus with the arrow keys to the message they choose', async () => {
  const steps = stepsOf(events.find(e => e.messages.length > 3)!)
  const current = ref(1)
  app = createApp(() => h(TooltipProvider, () => h(WarningSteps, { steps, 'modelValue': current.value, 'onUpdate:modelValue': (to: number) => { current.value = to } })))
  app.mount(document.body.appendChild(document.createElement('div')))
  const buttons = [...document.querySelectorAll<HTMLElement>('ol button')]
  const at = async (key: string) => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    await Promise.resolve()
    return [current.value, buttons.indexOf(document.activeElement as HTMLElement)]
  }
  buttons[1]!.focus()
  expect(await at('ArrowRight')).toEqual([2, 2])
  expect(await at('ArrowLeft')).toEqual([1, 1])
  expect(await at('ArrowLeft')).toEqual([0, 0])
  expect(await at('ArrowLeft')).toEqual([0, 0]) // the first stays the first
})
