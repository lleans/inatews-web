/* BMKG's place names, in English and readable. It writes most quakes as a distance from a town, in
   Indonesian, sometimes in capitals without spaces and with the province after a dash. */

import type { Quake } from '~/types/api'

/** Names that stand joined in BMKG's messages, with the space they are missing. */
const JOINED: Record<string, string> = {
  LABUANBAJO: 'Labuan Bajo', TANJUNGSIDUPA: 'Tanjung Sidupa', ULUSIAU: 'Ulu Siau', SAUSAPORPAPUA: 'Sausapor', DEPAPREPAPUA: 'Depapre', SORONGPAPUA: 'Sorong',
  JAYAPURADOKII: 'Jayapura Dok II', KURILISLAND: 'Kuril Islands', KAMCHATKAPENINSULA: 'Kamchatka Peninsula', TALENGAN: 'Talengen',
  SOUTHOFAMCHITKA: 'South of Amchitka', SOUTHOFATTU: 'South of Attu', NORTHEASTTOKYO: 'Northeast of Tokyo', BIAKNUMFOR: 'Biak Numfor', RAJAAMPAT: 'Raja Ampat',
  BONEBOLANGO: 'Bone Bolango', BOLAANGMONGONDOW: 'Bolaang Mongondow',
}
const PARTS = /^(PULAU|PELABUHAN|KEPULUAN|KEPULAUAN)(?=\w{4})|(?<=\w{4})(UTARA|SELATAN|BARAT|TIMUR)$/g
export const capital = (text: string) => text.toLowerCase().replace(/(^|[\s-])\p{L}/gu, letter => letter.toUpperCase())

export function readableName(raw: string): string {
  const spaced = raw.trim().replace(/([a-z])([A-Z])/g, '$1 $2')
  const upper = spaced.toUpperCase()
  return JOINED[upper] ?? capital(upper.replace(PARTS, ' $& ').replace(/\s+/g, ' ').trim())
}

const DIRECTIONS: Record<string, string> = {
  utara: 'north', selatan: 'south', timur: 'east', barat: 'west',
  timurlaut: 'northeast', tenggara: 'southeast', baratdaya: 'southwest', baratlaut: 'northwest',
}
const GROUND: Record<string, string> = { laut: 'At sea', darat: 'On land' }
/* Bounded, and the number taken only from its first digit: BMKG's text must not be able to hang the page. */
const FROM_TOWN = /(?:\bdi (laut|darat),?\s{1,5})?(?<!\d)(\d{1,5})\s{0,5}km\s{1,5}(Timur\s{0,5}Laut|Barat\s{0,5}Daya|Barat\s{0,5}Laut|Tenggara|Utara|Selatan|Timur|Barat)\s{1,5}(.+)$/is
/** After a dash comes the district or province, unless the name itself is doubled: "Tojo Una-Una". */
const ownName = (town: string) => (/\b(\w+)-\1\b/i.test(town) ? town : town.split('-')[0]!)

export interface FromTown { ground: string | null, km: number, direction: string, town: string }

/** "di darat 42 km tenggara Palu" taken apart, or null when the text is not of that kind. */
export function fromTown(text: string): FromTown | null {
  const [, ground, km, direction, town] = FROM_TOWN.exec(text) ?? []
  if (!town) return null
  return {
    ground: ground ? GROUND[ground.toLowerCase()]! : null, km: Number(km),
    direction: DIRECTIONS[direction!.toLowerCase().replace(/\s+/g, '')]!, town: readableName(ownName(town)),
  }
}

/** "On land, 42 km southeast of Palu". Nearly every quake here is in Indonesia, so the screen leaves that out. */
export function placeName(place: string): string {
  const from = fromTown(place)
  if (!from) return place.replace(/,\s*Indonesia$/, '')
  return `${from.ground ? `${from.ground}, ` : ''}${from.km} km ${from.direction} of ${from.town}`
}

/** The language placeName's answer is in: Indonesian only for what it could not turn into English. */
export const placeLang = ({ place, placeLang: lang }: Pick<Quake, 'place' | 'placeLang'>) => (fromTown(place) ? 'en' : lang)
