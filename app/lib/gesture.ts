/* What a finger meant, once it lets go. Distances in pixels, speeds in pixels per millisecond. */

const FLICK = 0.4

/** Where something dragged along a line comes to rest: a flick takes it to the next stop that way, otherwise the nearest. */
export function settle(at: number, speed: number, stops: number[]): number {
  const sorted = [...stops].sort((a, b) => a - b)
  if (speed > FLICK) return sorted.find(s => s > at) ?? sorted.at(-1)!
  if (speed < -FLICK) return sorted.findLast(s => s < at) ?? sorted[0]!
  return sorted.reduce((best, s) => (Math.abs(s - at) < Math.abs(best - at) ? s : best))
}

/** Whether a sideways drag turns the page: 1 for the next one (to the left), -1 for the one before, 0 for neither. */
export function turn(dx: number, speed: number, width: number): -1 | 0 | 1 {
  const flick = Math.abs(speed) > FLICK && Math.abs(dx) > 24 && Math.sign(speed) === Math.sign(dx)
  if (!flick && Math.abs(dx) < width * 0.3) return 0
  return dx < 0 ? 1 : -1
}

/** A finger that has moved this far: sideways, along the page, or not clear yet. */
export function direction(dx: number, dy: number): 'side' | 'along' | null {
  if (Math.hypot(dx, dy) < 8) return null
  return Math.abs(dx) > Math.abs(dy) * 1.2 ? 'side' : 'along'
}
