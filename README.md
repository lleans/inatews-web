# Earthquake page

The site: a live map and list of earthquakes in Indonesia, a page for each quake, and the tsunami pages. Static files,
built with Nuxt. Most of what it shows comes from the API, whose answers are described in
[`app/types/api.ts`](app/types/api.ts). Unofficial: for warnings, go to [BMKG](https://inatews.bmkg.go.id).

## Run, test, build

Node 22 (`fnm use 22`). In development the page asks the API on `http://127.0.0.1:8787`, so start that first.

```sh
npm ci
npm run dev      # http://127.0.0.1:3000
npm run check    # types, lint, tests
npm run build    # static files in .output/public
npm run size     # gzipped size of what each page loads, after a build
```

A build needs the address of the API in the environment variable `API_URL`, for example in a file `.env` (see
`.env.example`). It goes into the pages and into the security policy in `public/_headers`. On Cloudflare Pages it is set
under Settings > Variables and Secrets; a change takes effect with the next deployment.

`SITE_URL`, set the same way, is the site's own address. Search engines and link previews need it: `app/lib/seo.ts` has
their titles and descriptions, and the build puts the address into `robots.txt`, `sitemap.xml` and `llms.txt`. Without
it the site works, but these are left out.

## Where things are

| In `app/` | |
|---|---|
| `pages/` | `/` live, `/quake/<id>/<tab>`, `/tsunami`, `/tsunami/<id>`, and `/watchdog` for the owner |
| `components/live`, `detail`, `tsunami`, `alert` | what stands in the panel; each tab of a quake is loaded when it is opened |
| `components/map`, `lib/map` | the MapLibre map: `QuakeMap.vue` decides what it shows, `quakeMap.ts` draws it |
| `components/SidePanel.vue` | the panel of every page: beside the map, or a sheet over the lower half of a phone |
| `components/Tip.vue` | the words for an icon that has none |
| `components/ListRow.vue`, `PlaceHeading.vue`, `OutLink.vue` | a list row, a heading and a link that leaves the site. They own their padding: something new goes into one of their slots |
| `composables/` | state shared between parts of the page |
| `lib/` | calculations and wording, without Vue where possible; most of `test/` is about these |

- **The map stays while pages change.** A page or tab says what it wants on the map with `composables/useMapOverlay.ts`
  and it is cleared when that page goes away.
- **Live changes** come over one WebSocket (`lib/liveConnection.ts`, `composables/useQuakes.ts`); after 30 s without
  it, a visible page loads the list once a minute. The browser never asks
  BMKG for its lists; it only loads its pictures. Recordings come from EarthScope and IOC, straight to the browser.
- **Stations and tide gauges** come from the API, which keeps their lists up to date: BMKG's stations in one answer, open
  seismographs and gauges with the quake or tsunami they are near. The code holds no list (`test/seismographs.test.ts`).
- **Estimates** (arrival times without a recording, wave rings) are marked with `≈`,
  "expected" or a hollow mark, and never shown as BMKG's.
- **The tsunami map** (`lib/tsunami/`): the colours are BMKG's model, read out of its small pictures by `picture.ts` and
  `field.ts` in a worker and drawn by `fieldLayer.ts`. The lines of the first wave and the moving front are calculated (≈,
  `travel.ts`, `frontLayer.ts`) from the depth of the sea in `public/data/sea-speed-*.webp`: NOAA's ETOPO1, a byte a
  cell, sqrt(metres) x 0.7, 0 for land. Chips are what BMKG's gauges measured.
- **Phone or wide:** use the `side:` and `stacked:` variants for where the panel is, `lg:` for sizes
  (`assets/css/main.css`, `lib/layout.ts`).
- **Watchdog** (`pages/watchdog`, `components/watchdog`, `lib/watchdog`): the owner's alerts, which the API watches and
  sends to webhooks. It opens with the API's secret code, which stays in that browser. Nothing links to it elsewhere,
  but what protects it is the code, not the address. The editor only shows the message; the API reads and checks it.
- **Shared links to a quake** (`functions/quake/`, `lib/share.ts`): Cloudflare Pages runs this for `/quake/…` and puts
  that quake's title and picture into the page for link previews. It needs `API_URL` and `SITE_URL` as above. Each load
  of such an address counts as one of the account's 100,000 free Worker requests a day; keep Settings > Runtime > "Fail
  open", so that over the limit the page still comes, without the quake's picture.
- **Escape** goes one step back, the topmost thing first (`lib/escape.ts`).
- **Colours** of depth are in `lib/depth.ts`. Red is only for danger, violet only for the first station.
- `test/golden/` holds results of the prototype's calculations, `test/fixtures/` saved answers of the API.
