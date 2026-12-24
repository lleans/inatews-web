/* The gauges on the map. Each is a chip with its height; where there is no room it waits as a dot. Pointing at one, or
   choosing it, adds a chip with its name and time. A gauge that has not measured yet is a faint dot, and one that only
   has a recording a ring: these show a name, never a height. How a chip looks is in the style sheet beside this file,
   where it goes in marks.ts. */

import { Marker, type Map } from 'maplibre-gl'
import { unwrap, type LatLon } from '~/lib/geo'
import { apart, around, arrange, dotPlace, gaugeAt, isIn, placeChip, placeName, waterIn, type Box, type Place, type Spot } from './marks'
import './gaugeMarks.css'

/** Half a dot, and the height of the map's key, beside which a dot is still in sight. */
const [DOT, KEY] = [6, 54]
/** How near a pointer must come, and a finger. */
const [NEAR, NEAR_FINGER] = [16, 22]

/** `height` in metres, or null for a gauge that only has a recording. `name`: what its second chip says. */
export interface MapGauge extends LatLon { key: string, height: number | null, name: string }
interface Mark { marker: Marker, node: HTMLElement, gauge: MapGauge, width: number, nameWidth: number }

interface GaugeView {
  gauges: MapGauge[]
  /** Those that have measured something at the moment on screen; the others wait. */
  reported: Set<string>
  chosen: string | null
  /** Pointed at, here or in the list. */
  pointed: string | null
  /** Chosen by the reader, and its name not closed since. */
  named: string | null
  quake: LatLon | null
}

let ruler: CanvasRenderingContext2D | null = null
function widthOf(text: string) {
  ruler ??= document.createElement('canvas').getContext('2d')!
  ruler.font = `650 12px ${getComputedStyle(document.body).fontFamily}`
  return Math.ceil(ruler.measureText(text).width)
}

function build({ height, name }: MapGauge): Pick<Mark, 'node' | 'width' | 'nameWidth'> {
  const node = document.createElement('div')
  node.className = 'gauge-mark'
  node.setAttribute('aria-hidden', 'true') // the list beside the map says the same
  node.innerHTML = '<div class="gauge-dot"></div><div class="gauge-tip"></div><div class="gauge-chip"><i></i><span></span></div><div class="gauge-name"></div>'
  const figure = height === null ? '' : `${height.toFixed(2)} m`
  node.querySelector('span')!.textContent = figure
  node.querySelector('.gauge-name')!.textContent = name
  node.style.setProperty('--part', '0px') // the water rises once, when the chip appears
  return { node, width: widthOf(figure) + 14, nameWidth: widthOf(name) + 18 }
}

export function createGaugeMarks(map: Map, onChoose: (key: string) => void, onPoint: (key: string | null) => void, onClose: () => void) {
  const marks = new globalThis.Map<string, Mark>()
  let now: GaugeView = { gauges: [], reported: new Set(), chosen: null, pointed: null, named: null, quake: null }
  let spots: Spot[] = []
  let places: (Place | null)[] = []
  let legend: Box | null = null
  const container = map.getContainer()

  function measure() {
    const key = container.parentElement?.querySelector('[data-map-key]')?.getBoundingClientRect()
    const { left, top } = container.getBoundingClientRect()
    legend = key ? { left: key.left - left, right: key.right - left, top: key.top - top, bottom: key.bottom - top } : null
  }

  function freeView(): Box {
    const covered = map.getPadding()
    return { left: 6, top: covered.top ?? 0, right: container.clientWidth - (covered.right ?? 0), bottom: container.clientHeight - (covered.bottom ?? 0) }
  }

  function settle() {
    const view = freeView()
    const under = { x: view.right - DOT, y: view.bottom + KEY - DOT } // the panel, which lets the map shine through
    const all = [...marks.entries()]
    spots = all.map(([key, { marker, gauge, width }]) => {
      const { x, y } = map.project(marker.getLngLat())
      return { x, y, width, high: gauge.height ?? 0, chosen: key === now.chosen, reported: gauge.height !== null && now.reported.has(key) && x <= under.x && y <= under.y }
    })
    const taken = legend ? [legend] : []
    if (now.quake) taken.push(around(map.project([unwrap(now.quake.lon), now.quake.lat])))
    places = arrange(spots, { view, taken })
    // a dot that is asked about opens over the others, which stay where they are
    const names = new globalThis.Map<string, Box>()
    for (const key of [now.pointed, now.named]) {
      const i = all.findIndex(([k]) => k === key)
      const spot = spots[i]
      if (!key || !spot || names.has(key) || !isIn(spot, { ...view, right: under.x, bottom: under.y })) continue
      if (spot.reported) places[i] ??= placeChip(spot, { view, taken }) ?? placeChip(spot, { view, taken: [] })
      const box = placeName(spot, places[i] ?? dotPlace(spot), all[i]![1].nameWidth, { view, taken })
      if (box && [...names.values()].every(other => apart(box, other))) names.set(key, box)
    }
    for (const [i, [key, { node, gauge }]] of all.entries()) {
      const spot = spots[i]!
      const place = places[i]
      const name = names.get(key)
      const hidden = spot.x > under.x || spot.y > under.y
      Object.assign(node.dataset, { as: hidden ? 'hidden' : gauge.height === null ? 'recording' : !spot.reported ? 'waiting' : place ? 'chip' : 'dot', side: place?.side ?? 'above', chosen: String(spot.chosen), named: String(Boolean(name)) })
      node.style.setProperty('--shift', `${Math.round(place?.shift ?? 0)}px`)
      node.style.setProperty('--part', `${spot.reported ? waterIn(spot.high) : 0}px`)
      if (name) {
        node.style.setProperty('--name-x', `${Math.round(name.left - spot.x)}px`)
        node.style.setProperty('--name-y', `${Math.round(name.top - spot.y)}px`)
      }
      node.style.zIndex = String(name ? (key === now.pointed ? 201 : 200) : place ? 100 : 50)
    }
  }
  const start = () => { measure(); settle() }
  map.on('move', settle)
  map.on('movestart', start)
  map.on('resize', start)

  /* The marks let the pointer through; whoever is nearest is meant. So a small dot is easy to hit and no chip lies in
     the way of its neighbour. */
  function meant(e: MouseEvent): string | null {
    if (!(e.target instanceof HTMLCanvasElement)) return null
    const { left, top } = container.getBoundingClientRect()
    const finger = e instanceof PointerEvent && e.pointerType === 'touch'
    const i = gaugeAt({ x: e.clientX - left, y: e.clientY - top }, spots, places, finger ? NEAR_FINGER : NEAR)
    const [key, mark] = i === null ? [] : [...marks.entries()][i]!
    return key && mark!.node.dataset.as !== 'hidden' ? key : null
  }
  const point = (key: string | null) => {
    if (key) container.dataset.gauge = ''
    else delete container.dataset.gauge
    if (key !== now.pointed) onPoint(key)
  }
  let inside = false
  function move(e: MouseEvent) {
    if (e.buttons || (e instanceof PointerEvent && e.pointerType === 'touch')) return
    const key = meant(e)
    if (key || inside) point(key)
    inside = Boolean(key)
  }
  function click(e: MouseEvent) {
    const key = meant(e)
    if (!key) return onClose()
    e.stopPropagation() // the quake or place below is not meant
    onChoose(key)
  }
  const leave = () => { if (inside) point(null); inside = false }
  container.addEventListener('pointermove', move, true)
  container.addEventListener('click', click, true)
  container.addEventListener('pointerleave', leave)

  return {
    set(next: GaugeView) {
      now = next
      // one that BMKG has corrected is made anew
      const keep = new globalThis.Map(next.gauges.map(g => [g.key, g]))
      for (const [key, { marker, gauge }] of marks) {
        const still = keep.get(key)
        if (still && still.height === gauge.height && still.name === gauge.name && still.lat === gauge.lat && still.lon === gauge.lon) continue
        marker.remove()
        marks.delete(key)
      }
      for (const gauge of next.gauges) {
        if (marks.has(gauge.key)) continue
        const made = build(gauge)
        marks.set(gauge.key, { ...made, gauge, marker: new Marker({ element: made.node, anchor: 'center' }).setLngLat([unwrap(gauge.lon), gauge.lat]).addTo(map) })
      }
      start()
    },
    /** Whether a gauge stands in the part of the map that nothing covers. */
    sees(key: string): boolean {
      const mark = marks.get(key)
      return Boolean(mark) && isIn(map.project(mark!.marker.getLngLat()), freeView())
    },
    remove() {
      map.off('move', settle)
      map.off('movestart', start)
      map.off('resize', start)
      container.removeEventListener('pointermove', move, true)
      container.removeEventListener('click', click, true)
      container.removeEventListener('pointerleave', leave)
      delete container.dataset.gauge
      for (const { marker } of marks.values()) marker.remove()
      marks.clear()
    },
  }
}
