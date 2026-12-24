import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { forRoute, jsonLd, PAGES, pageTags, siteTags } from '~/lib/seo'

const SITE = 'https://site.example'
const file = (name: string) => readFileSync(fileURLToPath(new URL(`../public/${name}`, import.meta.url)))

const html = `<title>${PAGES['/'].title}</title><meta name="description" content="${PAGES['/'].description}"><meta property="og:url" content="${SITE}/"><link rel="canonical" href="${SITE}/">`

describe('the words', () => {
  it.each(Object.entries(PAGES))('%s fits what Google shows, and needs no escaping', (_, { title, description }) => {
    expect(title.length).toBeLessThanOrEqual(65)
    expect(description.length).toBeLessThanOrEqual(160)
    expect(title + description).not.toMatch(/[<>&"']/)
  })
})

describe('tags', () => {
  it('leaves out what needs an address when there is none', () => {
    expect(JSON.stringify([pageTags('', '/', PAGES['/']), siteTags('')])).not.toMatch(/canonical|og:url|og:image|ld\+json/)
  })
  it('has structured data that cannot end its script', () => {
    expect(jsonLd(SITE)).not.toContain('<')
    expect(JSON.parse(jsonLd(SITE))['@graph'].map((n: Record<string, string>) => n['@type'])).toEqual(['WebSite', 'WebApplication', 'Dataset'])
  })
})

describe('built files', () => {
  it('gives the tsunami page its own words and address', () => {
    const page = forRoute(html, '/tsunami', SITE)
    expect(page).toContain(`<title>${PAGES['/tsunami'].title}</title>`)
    expect(page).toContain(`content="${PAGES['/tsunami'].description}"`)
    expect(page).toContain(`rel="canonical" href="${SITE}/tsunami"`)
    expect(page).toContain(`property="og:url" content="${SITE}/tsunami"`)
  })
  it('does not call other pages copies of the home page', () => {
    expect(forRoute(html, '/200.html', SITE)).not.toMatch(/canonical|og:url/)
    expect(forRoute(html, '/', SITE)).toBe(html)
  })
  it('names no address in the files that get it from the build', () => {
    for (const name of ['robots.txt', 'sitemap.xml', 'llms.txt']) {
      expect(file(name).toString()).toContain('{SITE_URL}/')
      expect(file(name).toString()).not.toContain('lleans.dev')
    }
  })
  it('has a preview picture of the promised size', () => {
    const png = file('og-image.png')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
  })
})
