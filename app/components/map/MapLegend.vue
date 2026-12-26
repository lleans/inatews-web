<script setup lang="ts">
/* What the marks on the map mean, and whose map and data it is. */
import { Info, X } from '@lucide/vue'
import { useTimeoutFn } from '@vueuse/core'
import { computed, ref } from 'vue'
import { useMapOverlay } from '~/composables/useMapOverlay'
import { FAULTS, nameSources, sources } from '~/composables/useSources'
import { FAULT_HUE, FAULT_STYLES } from '~/lib/map/faults'
import FirstMark from '~/components/detail/stations/FirstMark.vue'
import AgeKey from './AgeKey.vue'
import DepthKey from './DepthKey.vue'

const { faults, waves, path } = defineProps<{
  /** The fault lines are switched on. */
  faults: boolean
  waves: boolean
  /** The map shows how a location moved. */
  path: boolean
}>()

/** In the wording their licences ask for. */
const MAPS = [
  { name: 'OpenFreeMap', url: 'https://openfreemap.org' },
  { name: '© OpenMapTiles', url: 'https://www.openmaptiles.org' },
  { name: '© OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
]
nameSources(() => (faults ? FAULTS : []))
const { page, stations } = useMapOverlay()
const first = computed(() => stations.value?.find(s => s.first)?.first)

/** On a phone the names show for a moment, then wait with the rest behind the button. */
const credits = ref(true)
const open = ref(false)
useTimeoutFn(() => { credits.value = false }, 5000)
function toggle() {
  open.value = !open.value
  credits.value = false
}
</script>

<template>
  <!-- the same order everywhere. On a phone it grows upward and the button stays in its corner -->
  <div data-map-key class="surface absolute left-3 flex w-fit min-w-65 max-w-[calc(100%-1.5rem)] flex-col rounded-xl text-[11px] leading-4 text-muted-foreground bottom-[calc(var(--low-sheet)+0.75rem)] stacked:transition-[bottom] stacked:duration-350 stacked:ease-entrance side:bottom-4 side:left-[calc(1rem+env(safe-area-inset-left))] max-lg:pr-8 lg:w-65 lg:px-2.5 lg:py-1.5">
    <div class="flex min-h-8 items-center pl-2.5 lg:min-h-6 lg:pl-0">
      <p v-if="path">Fainter: older. Filled: checked.</p>
      <component :is="page.key" v-else-if="page" />
      <DepthKey v-else />
      <button type="button" class="absolute bottom-0 right-0 z-1 grid size-8 place-items-center before:absolute before:-inset-1.5 lg:hidden" aria-label="Map key and sources" :aria-expanded="open" @click="toggle"><X v-if="open" class="size-3.5" /><Info v-else class="size-3.5" /></button>
    </div>
    <div class="flex flex-col gap-1.5 pb-2 pl-2.5 lg:p-0" :class="!open && !credits && 'max-lg:hidden'">
      <div class="contents" :class="!open && 'max-lg:hidden'">
      <AgeKey v-if="!path && !page" />
      <p v-if="first" class="flex items-center gap-1.5 text-foreground"><FirstMark :recorded="first.recorded" />first station</p>
      <p v-if="waves">Rings: the waves, ≈ our estimate</p>
      <ul v-if="faults" class="flex flex-wrap items-center gap-x-2.5 gap-y-1" aria-label="Fault lines" :style="{ '--fault-light': FAULT_HUE.light, '--fault-dark': FAULT_HUE.dark }">
        <li v-for="(style, kind) in FAULT_STYLES" :key="kind" class="flex items-center gap-1 whitespace-nowrap">
          <svg width="18" height="4" viewBox="0 0 18 4" class="text-(--fault-light) dark:text-(--fault-dark)" aria-hidden="true">
            <line x1="0" y1="2" x2="18" y2="2" stroke="currentColor" :stroke-width="style.width" :stroke-opacity="style.opacity + 0.25" :stroke-dasharray="style.dash?.map(d => d * style.width).join(' ')" />
          </svg>
          {{ style.legend }}
        </li>
      </ul>
      </div>
      <!-- a dot stands before every name; at the start of a line it falls outside and is cut off -->
      <div class="overflow-x-clip opacity-85 max-lg:text-[10px] max-lg:leading-3.5 max-lg:tracking-tight">
        <ul class="-ml-2 flex flex-wrap" aria-label="Sources">
          <li v-for="{ name, url } in [...MAPS, ...sources]" :key="name" class="relative whitespace-nowrap pl-2 before:absolute before:left-[2.5px] before:opacity-70 before:content-['·']">
            <a v-if="url" :href="url" target="_blank" rel="noreferrer" class="-mx-0.5 inline-block px-0.5 transition-colors max-lg:-my-3 max-lg:py-3 hover:text-foreground">{{ name }}</a>
            <template v-else>{{ name }}</template>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
