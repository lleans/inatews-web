<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { TabsContent, TabsIndicator, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { useScroll } from '@vueuse/core'
import { computed, defineAsyncComponent, nextTick, ref, useTemplateRef, watch, type Component } from 'vue'
import BackLink from '~/components/BackLink.vue'
import OverviewTab from '~/components/detail/OverviewTab.vue'
import QuakeHeader from '~/components/detail/QuakeHeader.vue'
import ShrinkHeader from '~/components/ShrinkHeader.vue'
import SidePanel from '~/components/SidePanel.vue'
import { Button } from '~/components/ui/button'
import { showQuake } from '~/composables/useMapOverlay'
import { useMinute } from '~/composables/useNow'
import { useSwipe } from '~/composables/useSwipe'
import { usePageHead } from '~/composables/usePageHead'
import { useQuakeDetail } from '~/composables/useQuakeDetail'
import { BMKG_TSUNAMI } from '~/lib/links'
import { quakeTitle } from '~/lib/share'
import { stationCode } from '~/lib/stationHistory'
import { warningState } from '~/lib/tsunami/state'

const StationHistory = defineAsyncComponent(() => import('~/components/detail/StationHistory.vue'))
const TABS: { id: string, label: string, view: Component }[] = [
  { id: 'overview', label: 'Overview', view: OverviewTab },
  { id: 'shaking', label: 'Shaking', view: defineAsyncComponent(() => import('~/components/detail/ShakingTab.vue')) },
  { id: 'stations', label: 'Stations', view: defineAsyncComponent(() => import('~/components/detail/StationsTab.vue')) },
  { id: 'seismograms', label: 'Seismograms', view: defineAsyncComponent(() => import('~/components/detail/SeismogramsTab.vue')) },
  { id: 'updates', label: 'Updates', view: defineAsyncComponent(() => import('~/components/detail/UpdatesTab.vue')) },
  { id: 'fault', label: 'Fault', view: defineAsyncComponent(() => import('~/components/detail/FaultTab.vue')) },
]

// one page per quake: changing the tab only changes the address
definePageMeta({ key: route => String(route.params.id) })

const route = useRoute()
const id = String(route.params.id)
const { quake, detail, failure, retry } = useQuakeDetail(id)
showQuake(quake)
const now = useMinute()

const tab = computed({
  get: () => (TABS.some(t => t.id === route.params.tab) ? String(route.params.tab) : 'overview'),
  set: next => void navigateTo(`/quake/${id}/${next}`, { replace: true }),
})

/* ----- a station's history, in place of the tab ----- */

const station = computed(() => stationCode(route.query.station))
const router = useRouter()
/** Back to the tab the reader came from; a link straight to a history has none to go back to. */
function closeStation() {
  if (window.history.state?.back === route.path) router.back()
  else navigateTo(route.path, { replace: true })
}
const panel = useTemplateRef('panel')
const header = useTemplateRef('header')
let left = 0
let opener: HTMLElement | null = null
watch(station, async (now, before) => {
  const scroller = panel.value!.scroller!
  if (now && !before) {
    left = scroller.scrollTop
    opener = document.activeElement as HTMLElement
  }
  await nextTick()
  // with the header as one line, unless the reader had not scrolled that far
  scroller.scrollTop = now ? Math.min(left, header.value!.lineAt()) : left
  if (!now) opener?.focus({ preventScroll: true })
}, { flush: 'pre' })

const bar = useTemplateRef('bar')
const { arrivedState } = useScroll(bar)
watch([tab, bar], async () => {
  await nextTick()
  bar.value?.querySelector('[data-state="active"]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
}, { immediate: true, flush: 'post' })

/* ----- swiping from tab to tab on a phone ----- */

const panes = useTemplateRef('panes')
const beside = (way: number) => TABS[TABS.findIndex(t => t.id === tab.value) + way]
/** The side the tab comes in from, when it was swiped to. */
const side = ref(0)
useSwipe(panes, way => Boolean(beside(way)), (way) => {
  side.value = way
  return navigateTo(`/quake/${id}/${beside(way)!.id}`, { replace: true })
})
// a tab starts at its top, with the header as it was
watch(tab, () => {
  const scroller = panel.value!.scroller!
  scroller.scrollTop = Math.min(scroller.scrollTop, header.value!.lineAt())
}, { flush: 'post' })

// the tabs are one page to a search engine
usePageHead(`/quake/${id}`, () => {
  const title = quake.value ? quakeTitle(quake.value) : 'Earthquake'
  return { title, description: `${title}: shaking, stations, seismograms and tsunami message, from BMKG data. Unofficial.` }
})
</script>

<template>
  <SidePanel ref="panel" wide back="/">
    <ShrinkHeader ref="header">
      <div class="flex items-center gap-1 px-4 pb-1 pt-1 lg:gap-2 lg:px-8 lg:pb-5 lg:pt-6">
        <div data-shrink="mark"><BackLink /></div>
        <QuakeHeader v-if="quake" :quake="quake" />
        <div v-else class="h-16 lg:h-17" />
      </div>
    </ShrinkHeader>

    <div v-if="failure && !detail" class="px-5 pb-8 lg:px-8" role="alert">
      <h2 class="font-semibold">{{ failure.kind === 'not-found' ? 'Earthquake not found' : 'The details did not load' }}</h2>
      <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
        <template v-if="failure.kind === 'not-found'">Withdrawn by BMKG, or a wrong link.</template>
        <template v-else>We try again when the connection is back.</template>
        For anything urgent, <a :href="BMKG_TSUNAMI" class="text-foreground underline underline-offset-4">check BMKG</a>.
      </p>
      <Button v-if="failure.kind !== 'not-found'" class="mt-3" @click="retry">Try again</Button>
    </div>

    <TabsRoot v-else v-model="tab" :unmount-on-hide="true">
      <div class="sticky top-11 z-10 bg-card">
        <div class="border-b border-border">
        <!-- faded where more tabs wait -->
        <div ref="bar" class="overflow-x-auto [scrollbar-width:none]" :class="[!arrivedState.left && 'mask-l-from-90%', !arrivedState.right && 'mask-r-from-85%']">
        <TabsList class="relative flex w-max px-2.5 lg:px-5" aria-label="About this earthquake">
          <TabsTrigger
            v-for="t in TABS" :key="t.id" :value="t.id" class="h-12 px-2.5 text-sm font-medium text-muted-foreground transition-colors -outline-offset-2 hover:text-foreground data-[state=active]:text-foreground lg:px-3" @pointerdown="side = 0"
            @keydown="side = 0"
          >{{ t.label }}</TabsTrigger>
          <TabsIndicator class="absolute bottom-0 left-0 h-0.5 w-(--reka-tabs-indicator-size) translate-x-(--reka-tabs-indicator-position) rounded-full bg-foreground transition-[transform,width] duration-300 ease-entrance" />
        </TabsList>
        </div>
        </div>
      </div>
      <NuxtLink v-if="quake && warningState(quake, now) === 'active' && tab !== 'overview'" :to="`/quake/${id}/overview`" replace class="flex min-h-14 items-center gap-3 bg-hot-solid px-5 font-semibold text-white lg:px-8">
        <TriangleAlert class="size-5" aria-hidden="true" />BMKG tsunami warning
      </NuxtLink>
      <div ref="panes" class="min-h-[calc(var(--showing,0px)-7.05rem)] touch-pan-y" :style="side ? { '--pane-x': `${side * 30}%`, '--pane-y': '0px' } : undefined">
      <TabsContent v-for="t in TABS" :key="t.id" :value="t.id" class="tab-pane px-5 pb-12 pt-6 -outline-offset-2 lg:px-8 lg:pt-8">
        <p v-if="detail?.incomplete" class="t-caption mb-6" role="status">Some files did not load. Trying again.</p>
        <StationHistory v-if="station" :key="station" :code="station" :quake-id="quake?.id ?? id" :from="t.label" class="tab-pane" @back="closeStation" />
        <!-- stays, so the map keeps its stations and the tab its place -->
        <div v-if="detail" v-show="!station"><component :is="t.view" :detail="detail" /></div>
        <p v-else class="text-sm text-muted-foreground" role="status">Loading…</p>
      </TabsContent>
      </div>
    </TabsRoot>
  </SidePanel>
</template>

<style scoped>
.tab-pane { animation: pane-in 0.32s var(--ease-entrance); }
@keyframes pane-in { from { opacity: 0; transform: translate(var(--pane-x, 0), var(--pane-y, 8px)); } }
</style>
