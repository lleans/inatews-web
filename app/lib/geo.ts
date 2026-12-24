/** Anything with a position in decimal degrees. */
export interface LatLon { lat: number, lon: number }

const RAD = Math.PI / 180

/** Great-circle distance in km. */
export function haversine(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RAD
  const dLon = (b.lon - a.lon) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** The middle of Indonesia. */
const MIDDLE = 118
/** The same longitude written so that it lies within half a turn of `around`: Tonga's -175 becomes 185, next to Fiji's 178. */
export const unwrap = (lon: number, around = MIDDLE) => lon - 360 * Math.round((lon - around) / 360)
export const unwrapped = <T extends LatLon>(place: T): T => ({ ...place, lon: unwrap(place.lon) })

/** Where a latitude lies on a Mercator map, 0 at the top and 1 at the bottom. */
export const mercatorY = (lat: number) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * RAD) / 2)) / (2 * Math.PI)

/** Everything within `km` of a place, along great circles: the outline as [lon, lat] points, and the area inside.
    A circle around a pole runs once around the map, so its area is closed along the map's edge. */
export function circle(centre: LatLon, km: number, points = 96): { outline: [number, number][], area: [number, number][] } {
  const angle = km / 6371
  const lat = centre.lat * RAD
  let before = centre.lon
  const outline = Array.from({ length: points + 1 }, (_, i): [number, number] => {
    const bearing = (i / points) * 2 * Math.PI
    const la = Math.asin(Math.sin(lat) * Math.cos(angle) + Math.cos(lat) * Math.sin(angle) * Math.cos(bearing))
    const dLon = Math.atan2(Math.sin(bearing) * Math.sin(angle) * Math.cos(lat), Math.cos(angle) - Math.sin(lat) * Math.sin(la))
    before = unwrap(centre.lon + dLon / RAD, before)
    return [before, la / RAD]
  })
  const [first, last] = [outline[0]![0], outline.at(-1)![0]]
  const pole = 90 * Math.sign(centre.lat)
  return { outline, area: Math.abs(last - first) < 180 ? outline : [...outline, [last, pole], [first, pole], outline[0]!] }
}

/** 9.47° S, 121.36° E: two decimals, about 1 km. */
export const formatPlace = (p: LatLon, digits = 2) =>
  `${Math.abs(p.lat).toFixed(digits)}° ${p.lat < 0 ? 'S' : 'N'}, ${Math.abs(p.lon).toFixed(digits)}° ${p.lon < 0 ? 'W' : 'E'}`

const decimals = (v: number) => String(v).split('.')[1]?.length ?? 0
/** How many decimals a published position came with, from 2 (about 1 km) to 4 (about 10 m). */
export const digitsOf = (p: LatLon) => Math.max(2, Math.min(4, Math.max(decimals(p.lat), decimals(p.lon))))

/** The place as a pin in Google Maps (developers.google.com/maps/documentation/urls). */
export const mapsUrl = (p: LatLon) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.lat},${p.lon}`)}`
