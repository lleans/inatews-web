// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, provide, shallowRef, type App } from 'vue'
import { SCROLLER } from '~/components/panel'
import ShrinkHeader from '~/components/ShrinkHeader.vue'

let app: App
function mount(attrs = {}) {
  app = createApp({
    setup() {
      provide(SCROLLER, shallowRef(document.body))
      return () => h(ShrinkHeader, attrs, () => 'M 2.0')
    },
  })
  app.mount(document.body.appendChild(document.createElement('div')))
  return document.querySelector<HTMLElement>('.shrinks')!
}
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

/* Lines of text make heights like 126.625 px, and offsetHeight rounds them. */
it.each([126.625, 126.375, 108.75, 127])('ends exactly where the tabs begin when it is %d px high, so nothing shows between them', (height) => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(Math.round(height))
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 560, height))
  const { style } = mount()
  expect(parseFloat(style.top) + height).toBe(44) // where the tabs stick
  expect(parseFloat(style.getPropertyValue('--to')) - parseFloat(style.getPropertyValue('--from'))).toBe(height - 44)
})

it('takes the page’s own spacing', () => {
  expect(mount({ class: 'mb-3' }).classList.contains('mb-3')).toBe(true)
})
