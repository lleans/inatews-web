/* How old a quake is, in four steps: the older, the fainter its dot. The colour stays the depth's. The pictures of
   the alerts use the same steps (api/src/picture.rs). */

export const AGES = [
  { name: '1 h', hours: 1, strength: 0.95 },
  { name: '24 h', hours: 24, strength: 0.65 },
  { name: '3 d', hours: 72, strength: 0.42 },
  { name: 'older', hours: Infinity, strength: 0.26 },
] as const

export const ageStep = (time: string, now: number) => AGES.findIndex(({ hours }) => now - Date.parse(time) < hours * 3600e3)
