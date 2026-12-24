/* The names of places in BMKG's tsunami messages, readable. */

import { capital, readableName } from '~/lib/places'

const COUNTRIES: Record<string, string> = { RUSIA: 'Russia', JEPANG: 'Japan', HAWAI: 'Hawaii', HAWAII: 'Hawaii', AS: 'US', PAPUANUGINI: 'Papua New Guinea', PHILIPPINES: 'Philippines' }
/** "MELONGUANE-KEPULUANTALAUD" is Melonguane, "OFUNATO,JEPANG" is Ofunato, Japan. */
export function gaugeName(raw: string): string {
  const [place, country] = raw.split(',') as [string, string?]
  const own = readableName(place.split('-')[0]!)
  const abroad = country && country.trim().toUpperCase() !== 'INDONESIA' ? country.trim().toUpperCase() : null
  return abroad ? `${own}, ${COUNTRIES[abroad] ?? capital(abroad)}` : own
}

/** "MANGGARAI-BARAT BAGIAN UTARA" is Manggarai Barat, bagian utara. */
export function districtName(raw: string): string {
  const [place, part] = raw.split(/\s+BAGIAN\s+/i) as [string, string?]
  const doubled = /^(KOTA-)?(\w+)-\2$/i.test(place) || /BAU-BAU/i.test(place)
  const own = doubled ? capital(place.replace(/^KOTA-/i, 'KOTA ')) : place.split(/[-\s]+/).map(readableName).join(' ')
  return part ? `${own}, bagian ${part.toLowerCase()}` : own
}
