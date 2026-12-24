/* What search engines, link previews and AI answers read. nuxt.config.ts loads this too, so it has no Nuxt or Vue. */

export const SITE_NAME = 'Indonesia Earthquakes Live'
export const OG_IMAGE_ALT = 'Dark map of Indonesia with the earthquakes of the last 24 hours as amber dots.'

export interface PageText { title: string, description: string }

/** The pages worth finding in a search. Google cuts titles at about 65 characters, descriptions at about 160. */
export const PAGES = {
  '/': {
    title: 'Live Earthquake Map of Indonesia, from BMKG Data',
    description: 'Free live map of earthquakes (gempa terkini) in Indonesia from BMKG data: magnitude, depth, shaking, seismograms and tsunami messages. Unofficial.',
  },
  '/tsunami': {
    title: 'Tsunamis in Indonesia: BMKG Messages and Sea Levels',
    description: 'BMKG’s latest tsunami message for Indonesia, and past tsunamis with measured wave heights, arrival times and sea level recordings. Unofficial.',
  },
} satisfies Record<string, PageText>

const BMKG = {
  '@type': 'GovernmentOrganization',
  '@id': 'https://www.bmkg.go.id/#organization',
  'name': 'Badan Meteorologi, Klimatologi, dan Geofisika (BMKG)',
  'alternateName': 'BMKG',
  'url': 'https://www.bmkg.go.id',
}

/** Structured data for the whole site. `<` is escaped so that nothing in it can end the script element. */
export function jsonLd(site: string): string {
  const { description } = PAGES['/']
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${site}/#website`, 'url': `${site}/`, 'name': SITE_NAME, 'alternateName': 'Peta gempa terkini Indonesia', description, 'inLanguage': 'en' },
      {
        '@type': 'WebApplication', '@id': `${site}/#app`, 'url': `${site}/`, 'name': SITE_NAME, description,
        'applicationCategory': 'UtilitiesApplication', 'applicationSubCategory': 'Earthquake map', 'operatingSystem': 'Any',
        'browserRequirements': 'Requires JavaScript', 'inLanguage': 'en', 'isAccessibleForFree': true,
        'offers': { '@type': 'Offer', 'price': '0', 'priceCurrency': 'USD' },
        'isBasedOn': { '@id': `${site}/#dataset` },
      },
      {
        '@type': 'Dataset', '@id': `${site}/#dataset`, 'name': 'BMKG earthquakes and tsunami messages for Indonesia',
        'description': 'Earthquakes and tsunami messages published by BMKG through InaTEWS, Indonesia’s tsunami early warning system. The data is BMKG’s; this site only displays it.',
        'url': 'https://inatews.bmkg.go.id', 'creator': BMKG,
        'keywords': ['earthquake', 'gempa', 'tsunami', 'Indonesia', 'BMKG', 'InaTEWS', 'seismogram', 'shaking intensity'],
        'spatialCoverage': { '@type': 'Place', 'name': 'Indonesia' }, 'isAccessibleForFree': true,
      },
    ],
  }).replace(/</g, '\\u003c')
}

/** The tags that differ from page to page. Without the site's address, those that need it are left out. */
export function pageTags(site: string, path: string, { title, description }: PageText) {
  return {
    title,
    meta: [
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
      ...(site ? [{ property: 'og:url', content: site + path }] : []),
    ],
    link: site ? [{ rel: 'canonical' as const, href: site + path }] : [],
  }
}

/** The tags that are the same everywhere. */
export function siteTags(site: string) {
  return {
    meta: [
      { name: 'robots', content: 'index, follow, max-image-preview:large, max-snippet:-1' },
      { name: 'application-name', content: SITE_NAME },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: SITE_NAME },
      { property: 'og:locale', content: 'en_US' },
      { name: 'twitter:card', content: 'summary_large_image' },
      ...(site
        ? [
            { property: 'og:image', content: `${site}/og-image.png` },
            { property: 'og:image:type', content: 'image/png' },
            { property: 'og:image:width', content: '1200' },
            { property: 'og:image:height', content: '630' },
            { property: 'og:image:alt', content: OG_IMAGE_ALT },
            { name: 'twitter:image', content: `${site}/og-image.png` },
          ]
        : []),
    ],
    script: site ? [{ type: 'application/ld+json' as const, innerHTML: jsonLd(site), tagPosition: 'head' as const }] : [],
  }
}

/** Every built file starts as the home page. This gives /tsunami its own words, and takes the home page's address
    out of the file that serves all other pages, so no search engine takes a quake for a copy of the home page. */
export function forRoute(html: string, route: string, site: string): string {
  if (route === '/') return html
  const home = PAGES['/']
  const own = route === '/tsunami' ? PAGES['/tsunami'] : null
  if (own) {
    return html.replaceAll(home.title, own.title).replaceAll(home.description, own.description)
      .replace(`rel="canonical" href="${site}/"`, `rel="canonical" href="${site}/tsunami"`)
      .replace(`property="og:url" content="${site}/"`, `property="og:url" content="${site}/tsunami"`)
  }
  return html.replace(/<link rel="canonical"[^>]*>/, '').replace(/<meta property="og:url"[^>]*>/, '')
}
