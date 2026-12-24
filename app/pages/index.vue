<script setup lang="ts">
import { Search } from '@lucide/vue'
import { computed, ref, useTemplateRef, watch } from 'vue'
import DayActivity from '~/components/live/DayActivity.vue'
import LatestQuake from '~/components/live/LatestQuake.vue'
import LiveNotice from '~/components/live/LiveNotice.vue'
import QuakeList from '~/components/live/QuakeList.vue'
import SidePanel from '~/components/SidePanel.vue'
import SectionNav from '~/components/tsunami/SectionNav.vue'
import { Button } from '~/components/ui/button'
import { useMonth } from '~/composables/useMonth'
import { useMinute, useNow } from '~/composables/useNow'
import { FILTERS, useQuakeFilter } from '~/composables/useQuakeFilter'
import { useSwipe } from '~/composables/useSwipe'
import { usePageHead } from '~/composables/usePageHead'
import { PAGES } from '~/lib/seo'
import { useQuakes } from '~/composables/useQuakes'
import { BMKG_TSUNAMI } from '~/lib/links'
import { wibShort } from '~/lib/format'
import { headline } from '~/lib/quakeList'

const { quakes, phase } = useQuakes()
const { filter, search, shown, limit } = useQuakeFilter()
const { state: monthState, everySize, allSince, load: loadMonth } = useMonth()
const now = useNow()
const minute = useMinute()
/** Our service keeps small quakes since its first day only, so for now part of the 30 days has large ones alone. */
const partSince = computed(() => {
  const since = allSince.value ? Date.parse(allSince.value) : minute.value - 7 * 86400e3
  return since > minute.value - 29 * 86400e3 ? wibShort(since).split(',')[0] : null
})
watch([filter, minute, everySize], () => { if (filter.value === 'month') loadMonth() }, { immediate: true })
/** On a phone the search field waits behind its icon. */
const searching = ref(Boolean(search.value))
const field = useTemplateRef('field')
/** Escape clears it first, then leaves it. */
function leaveSearch(e: KeyboardEvent) {
  if (e.isComposing) return
  e.preventDefault()
  if (search.value) search.value = ''
  else field.value?.blur()
}
watch(searching, on => on && field.value?.focus(), { flush: 'post' })

/** To the other section, as its link does. */
useSwipe(useTemplateRef<HTMLElement>('body'), way => way === 1, () => navigateTo('/tsunami'))

const top = computed(() => headline(quakes.value, now.value))

usePageHead('/', PAGES['/'])
</script>

<template>
  <SidePanel>
    <h1 class="sr-only">Live earthquakes in Indonesia</h1>
    <SectionNav here="quakes" />
    <div ref="body" class="min-h-[calc(var(--showing,0px)-5rem)] touch-pan-y">
    <LiveNotice v-if="phase === 'ready'" />

    <div v-if="phase === 'loading'" class="p-6 text-sm text-muted-foreground" role="status">Loading the latest earthquakes…</div>
    <div v-else-if="phase === 'failed'" class="p-6" role="alert">
      <h2 class="font-semibold">The list did not load</h2>
      <p class="mt-1 text-sm text-muted-foreground">We keep trying.</p>
      <p class="mt-3 text-sm">If you just felt shaking, <a :href="BMKG_TSUNAMI" class="underline underline-offset-4">go to BMKG directly</a>.</p>
    </div>

    <template v-else>
      <LatestQuake v-if="top" :quake="top.quake" :notable="top.notable" />
      <DayActivity :quakes="quakes" />
      <div class="sticky top-0 z-10 stacked:top-11 flex flex-wrap items-center gap-2 bg-card px-4 py-3 lg:bg-card/90 lg:px-5 lg:backdrop-blur-xl">
        <div class="flex rounded-full border border-border p-0.5" role="group" aria-label="Which earthquakes to show">
          <button
            v-for="f in FILTERS" :key="f.id" type="button" :aria-pressed="filter === f.id" :aria-label="f.name"
            class="h-9 min-w-11 rounded-full px-2.5 text-xs font-medium transition-colors lg:h-7"
            :class="filter === f.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
            @click="filter = f.id"
          >{{ f.label }}</button>
        </div>
        <Button v-if="!searching" variant="ghost" class="-mr-1 ml-auto px-3 text-xs lg:hidden" @click="searching = true"><Search />Search</Button>
        <label class="h-11 basis-full items-center gap-2 rounded-full border border-border px-4 text-muted-foreground focus-within:border-ring lg:flex lg:h-8 lg:min-w-24 lg:flex-1 lg:basis-0 lg:px-3" :class="searching ? 'flex' : 'hidden'">
          <Search class="size-3.5 shrink-0" aria-hidden="true" />
          <input ref="field" v-model="search" type="search" placeholder="Place" aria-label="Search by place" class="w-full min-w-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground lg:text-xs" @blur="searching = Boolean(search)" @keydown.esc="leaveSearch">
        </label>
      </div>
      <div v-if="filter === 'month'" class="flex items-center gap-2 px-4 pb-2 text-xs text-muted-foreground lg:px-5" role="status">
        <template v-if="monthState === 'failed'">Older ones did not load.<Button variant="outline" @click="loadMonth">Try again</Button></template>
        <template v-else-if="monthState === 'loading'">Loading 30 days…</template>
        <template v-else>
          <span>{{ !everySize ? 'M4.5 and up' : partSince ? `All sizes since ${partSince}, M4.5 and up before` : 'All sizes' }}</span>
          <Button variant="outline" class="ml-auto h-9 px-3 text-xs lg:h-7" @click="everySize = !everySize">{{ everySize ? 'Only M4.5+' : 'Show all sizes' }}</Button>
        </template>
      </div>
      <QuakeList v-if="shown.length" v-model:limit="limit" :quakes="shown" />
      <p v-else class="px-6 py-8 text-center text-sm text-muted-foreground">
        {{ search ? 'No match for that place.' : filter === 'day' ? 'None in the last 24 hours.' : filter === 'month' ? 'None to show.' : 'None in the last 7 days.' }}
      </p>
    </template>
    </div>
  </SidePanel>
</template>
