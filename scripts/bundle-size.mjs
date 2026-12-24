/* What a first visit downloads, gzipped, from the last `npm run build`. Fails above the budget. */
import { readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const BUDGET_KB = 150 // JavaScript for the live page, without the map
const folder = new URL('../.output/public/_nuxt/', import.meta.url)
const files = readdirSync(folder)
const read = file => readFileSync(new URL(file, folder))

/** The file of a chunk, such as "QuakeMap" for QuakeMap.B4IuKwGv.js. If two have that name, the larger is the page. */
function chunk(name) {
  const file = files.filter(f => f.startsWith(`${name}.`) && f.endsWith('.js')).sort((a, b) => read(b).length - read(a).length)[0]
  if (!file) throw new Error(`There is no ${name} chunk in the build`)
  return file
}
/** A chunk and everything it needs before it can run. */
function needs(file, seen = new Set()) {
  if (seen.has(file)) return seen
  seen.add(file)
  for (const [, next] of read(file).toString().matchAll(/(?:from|import)\s*["'`]\.\/([^"'`]+\.js)["'`]/g)) needs(next, seen)
  return seen
}
const only = (set, known) => new Set([...set].filter(file => !known.has(file)))
const size = set => [...set].reduce((sum, file) => sum + gzipSync(read(file), { level: 9 }).length / 1024, 0)
const show = (name, set) => console.log(`${name.padEnd(34)} ${size(set).toFixed(1).padStart(6)} KB`)

const entry = needs(chunk('entry'))
const live = new Set([...entry, ...needs(chunk('pages'))])
const quake = new Set([...entry, ...needs(chunk('_tab_'))])

console.log('JavaScript, gzipped')
show('Live page', live)
show('Quake page, opened directly', quake)
for (const tab of ['Shaking', 'Stations', 'Seismograms', 'Updates', 'Fault']) show(`  ${tab} tab, when opened`, only(needs(chunk(`${tab}Tab`)), quake))
show('Map, loaded after the list', only(needs(chunk('QuakeMap')), live))
show('Map worker', [files.find(f => f.startsWith('maplibre-gl-worker'))])
console.log('\nCSS, gzipped')
show('All pages', files.filter(f => /^(entry|pages)\..*css$/.test(f)))

if (size(live) > BUDGET_KB) {
  console.error(`The live page is over its budget of ${BUDGET_KB} KB.`)
  process.exitCode = 1
}
