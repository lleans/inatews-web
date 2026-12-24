import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxtjs/color-mode'],
  // Everything on screen is live data, so the pages render in the browser.
  // app/spa-loading-template.html is what people see until the script runs.
  ssr: false,
  components: { dirs: [] }, // components are imported by hand, so each file shows what it uses
  devtools: { enabled: false },
  app: {
    head: {
      title: 'Indonesia earthquakes, live',
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'description', content: 'Live earthquakes in Indonesia from BMKG data: where, how strong, and whether a tsunami message exists. Unofficial.' },
        { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#ffffff' },
        { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#000000' },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    },
  },
  css: ['~/assets/css/main.css'],
  colorMode: { classSuffix: '', preference: 'system', fallback: 'dark' },
  compatibilityDate: '2026-12-01',
  // Cloudflare sets CF_PAGES in its build, which would make Nitro pick another output folder.
  // /tsunami as tsunami.html: a folder would redirect to /tsunami/.
  nitro: { preset: 'static', prerender: { autoSubfolderIndex: false } },
  vite: {
    plugins: [tailwindcss()],
    // MapLibre finds its worker next to its own file, which pre-bundling would move.
    optimizeDeps: { exclude: ['maplibre-gl'] },
    server: { fs: { allow: ['..'] } },
    // names scripts/bundle-size.mjs can recognise
    $client: { build: { rollupOptions: { output: { chunkFileNames: '_nuxt/[name].[hash].js', entryFileNames: '_nuxt/[name].[hash].js' } } } },
  },
  typescript: { strict: true },
  eslint: { config: { stylistic: false } },
})
