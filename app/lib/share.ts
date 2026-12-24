/* What a shared link to a quake shows. Used by functions/quake/, outside the page, so it has no Nuxt or Vue. */

import type { Quake } from '~/types/api'
import { formatDepth, formatMag, wibClock, wibDate } from './format'
import { placeName } from './places'

/** `M5.2 Banda Sea`, as the page itself is called. */
export const quakeTitle = (quake: Pick<Quake, 'mag' | 'place'>) => `M${formatMag(quake.mag)} ${placeName(quake.place)}`

/** The tags of the built page that change, by selector, and the ones it lacks. */
export function shareTags(quake: Quake, site: string, api: string) {
  const title = quakeTitle(quake)
  const warning = quake.tsunami && !quake.tsunami.ended ? 'Tsunami message from BMKG. ' : ''
  const description = `${warning}${wibDate(quake.time)}, ${wibClock(quake.time)} WIB, ${formatDepth(quake.depth)}.${quake.felt ? ` Felt: ${quake.felt}.` : ''} Unofficial, from BMKG data.`
  // a revision makes a new picture, and those who keep pictures go by the address
  const picture = `${api}/v1/quakes/${quake.id}/picture.png?v=${Date.parse(quake.updatedAt)}`
  return {
    title,
    contents: {
      'meta[name="description"]': description,
      'meta[property="og:title"]': title,
      'meta[property="og:description"]': description,
      'meta[name="twitter:title"]': title,
      'meta[name="twitter:description"]': description,
      'meta[property="og:image"]': picture,
      'meta[property="og:image:alt"]': `Map with the earthquake ${title}`,
      'meta[name="twitter:image"]': picture,
    } as Record<string, string>,
    address: `${site}/quake/${quake.id}`,
  }
}
