import { readFile, rm, writeFile } from 'node:fs/promises'
import tailwindcss from '@tailwindcss/vite'
import { forRoute, pageTags, PAGES, siteTags } from './app/lib/seo'

/** Where the API is. Development does without it and uses the API on this computer. */
const API_URL = process.env.API_URL ? new URL(process.env.API_URL).origin : ''
/** Where the site itself is, for search engines and link previews. */
const SITE_URL = process.env.SITE_URL ? new URL(process.env.SITE_URL).origin : ''

const home = pageTags(SITE_URL, '/', PAGES['/'])
const everywhere = siteTags(SITE_URL)

export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxtjs/color-mode'],
  // Everything on screen is live data, so the pages render in the browser.
  // app/spa-loading-template.html is what people see until the script runs.
  ssr: false,
  components: { dirs: [] }, // components are imported by hand, so each file shows what it uses
  devtools: { enabled: false },
  app: {
    head: {
      title: home.title,
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        ...home.meta,
        ...everywhere.meta,
        { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#ffffff' },
        { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#000000' },
      ],
      link: [
        ...home.link,
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'icon', sizes: '48x48', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/manifest.webmanifest' },
      ],
      script: everywhere.script,
    },
  },
  css: ['~/assets/css/main.css'],
  colorMode: { classSuffix: '', preference: 'system', fallback: 'dark' },
  compatibilityDate: '2026-12-01',
  // Cloudflare sets CF_PAGES in its build, which would make Nitro pick another output folder.
  // /tsunami as tsunami.html: a folder would redirect to /tsunami/.
  nitro: { preset: 'static', prerender: { autoSubfolderIndex: false } },
  hooks: {
    'nitro:init': (nitro) => {
      nitro.hooks.hook('prerender:generate', (route) => {
        if (route.contents && route.fileName?.endsWith('.html')) route.contents = forRoute(route.contents, route.route, SITE_URL)
      })
    },
    // The security policy in public/_headers names the API too.
    'nitro:build:public-assets': async (nitro) => {
      if (!API_URL) throw new Error('Set API_URL to the address of the API, for example https://api.example.com')
      const dir = nitro.options.output.publicDir
      const headers = await readFile(`${dir}/_headers`, 'utf8')
      await writeFile(`${dir}/_headers`, headers.replace('{API_URL}', `${API_URL} ${API_URL.replace('http', 'ws')}`))
      if (!SITE_URL) console.warn('SITE_URL is not set: search engines and link previews get no address, sitemap or picture.')
      for (const name of ['robots.txt', 'sitemap.xml', 'llms.txt']) {
        if (!SITE_URL) await rm(`${dir}/${name}`)
        else await writeFile(`${dir}/${name}`, (await readFile(`${dir}/${name}`, 'utf8')).replaceAll('{SITE_URL}', SITE_URL))
      }
    },
  },
  vite: {
    plugins: [tailwindcss()],
    define: { 'import.meta.env.API_URL': JSON.stringify(API_URL), 'import.meta.env.SITE_URL': JSON.stringify(SITE_URL) },
    // MapLibre finds its worker next to its own file, which pre-bundling would move.
    optimizeDeps: { exclude: ['maplibre-gl'] },
    server: { fs: { allow: ['..'] } },
    // names scripts/bundle-size.mjs can recognise
    $client: { build: { rollupOptions: { output: { chunkFileNames: '_nuxt/[name].[hash].js', entryFileNames: '_nuxt/[name].[hash].js' } } } },
  },
  typescript: { strict: true },
  eslint: { config: { stylistic: false } },
})
