/* Where each gauge's chip goes on the map, and which gauges wait as a dot because there is no room. */

/** Between a gauge's place and its chip, where the pointer is; and between two chips. */
const [POINTER, ROOM] = [6, 3]
const CHIP = 21
/** The least water to be seen, px. */
const LEAST = 2.5
/** How high the water stands in the chip of a gauge that measured `high` metres, in px: full at 1 m. */
export const waterIn = (high: number) => (high > 0 ? Math.max(LEAST, Math.min(1, high) * CHIP) : 0)
/** The quake's own mark, which no chip covers: half its width with the ring. */
const QUAKE = 25
/** Between a chip and the one with its name; and between the gauge's place and that one, where it lies on the other side. */
const [GAP, CLEAR] = [4, 8]
/** How near the end of a chip its pointer may come. */
const END = 11

export interface Box { left: number, right: number, top: number, bottom: number }
type Side = 'above' | 'below' | 'right' | 'left'
/** `shift`: how far the chip's middle lies beside the gauge. */
export interface Place { side: Side, shift: number, box: Box }
export interface Spot { x: number, y: number, width: number, high: number, chosen: boolean, reported: boolean }
/** `view`: the part of the map that no panel covers. `taken`: what lies on the map in it. */
export interface Room { view: Box, taken: Box[] }

export const around = ({ x, y }: { x: number, y: number }, half = QUAKE): Box => ({ left: x - half, right: x + half, top: y - half, bottom: y + half })
const within = (a: Box, view: Box) => a.left >= view.left && a.right <= view.right && a.top >= view.top && a.bottom <= view.bottom
export const apart = (a: Box, b: Box) => a.right + ROOM <= b.left || b.right + ROOM <= a.left || a.bottom + ROOM <= b.top || b.bottom + ROOM <= a.top

/** The first free place for one chip: above its gauge, then below, moved sideways where an edge or another chip asks
    for it, then beside it. */
export function placeChip({ x, y, width }: Pick<Spot, 'x' | 'y' | 'width'>, { view, taken }: Room): Place | null {
  const most = Math.max(0, width / 2 - END)
  const inward = Math.max(-most, Math.min(most, Math.max(view.left - (x - width / 2), Math.min(0, view.right - (x + width / 2)))))
  const beside = width / 2 + POINTER + 3 // a little farther clears the quake's mark, when the gauge lies on its edge
  const tries: [Side, number][] = [
    ['above', inward], ['below', inward], ['above', most], ['above', -most], ['below', most], ['below', -most], ['right', beside], ['left', -beside], ['right', beside + CLEAR], ['left', -beside - CLEAR],
  ]
  for (const [side, shift] of tries) {
    const top = side === 'above' ? y - POINTER - CHIP : side === 'below' ? y + POINTER : y - CHIP / 2
    const box = { left: x + shift - width / 2, right: x + shift + width / 2, top, bottom: top + CHIP }
    if (within(box, view) && taken.every(other => apart(box, other))) return { side, shift, box }
  }
  return null
}

/** Where the chip with the name goes: the far side of the gauge's own chip, else the other side of the gauge. */
export function placeName({ y }: Pick<Spot, 'y'>, { side, box }: Place, width: number, { view, taken }: Room): Box | null {
  const middle = (box.left + box.right) / 2
  const left = Math.max(view.left, Math.min(view.right - width, middle - width / 2))
  const [over, under] = [box.top - GAP - CHIP, box.bottom + GAP]
  const tops = side === 'below' ? [under, y - CLEAR - CHIP] : side === 'above' ? [over, y + CLEAR] : [over, under]
  const free = tops.map(top => ({ left, right: left + width, top, bottom: top + CHIP })).filter(b => within(b, view))
  return free.find(b => taken.every(other => apart(b, other))) ?? free[0] ?? null
}

/** Where a gauge without a chip stands: its dot. A name goes above it, or below. */
export const dotPlace = (spot: { x: number, y: number }): Place => ({ side: 'above', shift: 0, box: around(spot, POINTER) })

export const isIn = ({ x, y }: { x: number, y: number }, view: Box) => x >= view.left && x <= view.right && y >= view.top && y <= view.bottom

/** Null: a dot. The chosen gauge comes first, then the highest. */
export function arrange(spots: Spot[], { view, taken }: Room): (Place | null)[] {
  const places: (Place | null)[] = spots.map(() => null)
  const full = [...taken]
  const order = spots.map((_, i) => i).filter(i => spots[i]!.reported)
    .sort((a, b) => Number(spots[b]!.chosen) - Number(spots[a]!.chosen) || spots[b]!.high - spots[a]!.high)
  for (const i of order) {
    const place = places[i] = placeChip(spots[i]!, { view, taken: full })
    if (place) full.push(place.box)
  }
  return places
}

/** Which gauge a pointer at a place means: the chip under it, else the nearest gauge within `reach`. */
export function gaugeAt(at: { x: number, y: number }, spots: Spot[], places: (Place | null)[], reach: number): number | null {
  const under = places.findIndex(p => p && at.x >= p.box.left && at.x <= p.box.right && at.y >= p.box.top && at.y <= p.box.bottom)
  if (under >= 0) return under
  let best: number | null = null
  let least = reach
  for (const [i, { x, y }] of spots.entries()) {
    const away = Math.hypot(x - at.x, y - at.y)
    if (away > least) continue
    best = i
    least = away
  }
  return best
}
