// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, type App } from 'vue'
import FigureRow from '~/components/detail/parts/FigureRow.vue'
import KeyFigure from '~/components/detail/parts/KeyFigure.vue'

let app: App
const place = ref('')
/** What the names of a row 320 px wide give way to. At full size they need `names` px, everything else 180, and broken ones 20. */
function row(names: () => number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const { style } = document.querySelector('dl')!
    const size = parseFloat(style.getPropertyValue('--name-size') || '1')
    return new DOMRect(0, 0, this.tagName === 'DL' ? 320 : 180 + (style.getPropertyValue('--name-wrap') ? 20 : names() * size), 50)
  })
  place.value = 'Genyem Jayapura'
  app = createApp(() => h(FigureRow, () => [
    h(KeyFigure, { value: 'Melonguane Talud', name: true }, () => 'first station'),
    h(KeyFigure, { value: '+8:53 min' }, () => 'after the quake'),
    h(KeyFigure, { value: place.value, name: true }, () => 'first recorded'),
  ]))
  app.mount(document.body.appendChild(document.createElement('div')))
  return () => ['--name-size', '--name-wrap'].map(name => document.querySelector('dl')!.style.getPropertyValue(name))
}
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

it('marks the language of a name where it is told, and not of the words under it', () => {
  app = createApp(() => ['id', undefined].map(lang => h(KeyFigure, { value: 'Bulukumba', name: true, lang }, () => 'first station')))
  app.mount(document.body.appendChild(document.createElement('div')))
  expect([...document.querySelectorAll('dd, dt')].map(e => e.closest('[lang]')?.textContent)).toEqual([undefined, 'Bulukumba', undefined, undefined])
})

it('leaves a row alone in which the figures fit beside each other', () => {
  expect(row(() => 140)()).toEqual(['', ''])
})

it('makes the names smaller where they do not, and only as much as it takes', () => {
  expect(row(() => 142)()).toEqual(['0.95em', ''])
  app.unmount()
  expect(row(() => 160)()).toEqual(['0.85em', ''])
  expect([...document.querySelectorAll('[class*="--name-size"]')].map(e => e.textContent)).toEqual(['Melonguane Talud', 'Genyem Jayapura'])
})

it('lets a name break only once it is as small as the words under it', () => {
  expect(row(() => 233)()).toEqual(['0.6em', ''])
  app.unmount()
  expect(row(() => 235)()).toEqual(['0.6em', 'anywhere'])
})

it('measures again when a name changes', async () => {
  const given = row(() => (place.value === 'Palu' ? 100 : 235))
  expect(given()).toEqual(['0.6em', 'anywhere'])
  await nextTick() // from here on it is watched
  place.value = 'Palu'
  await vi.waitFor(() => expect(given()).toEqual(['', '']))
})
