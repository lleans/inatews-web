<script setup lang="ts">
/* The heading of a place with an instrument. It owns the room between its parts, a list or a page only fills them:
   the slot       its name
   source         where its recording is published: a small arrow after the name. While the address is still empty, only
                  the room for it, so that nothing moves when it comes
   #description   quiet lines under the name
   at             its coordinates, the last of these lines, with how high it stands where that is known
   #end           at the right: words stand on the line of the name, a button beside all the lines */
import type { Elevated } from '~/types/api'
import type { LatLon } from '~/lib/geo'
import Elevation from '~/components/Elevation.vue'
import OutLink from '~/components/OutLink.vue'
import PlaceLink from '~/components/PlaceLink.vue'

const { as = 'h2', sourceTip = '' } = defineProps<{
  as?: 'h2' | 'h3' | 'p'
  /** The title of all that is on show, not of a part of it. */
  large?: boolean
  source?: string
  sourceTip?: string
  at?: LatLon & Elevated | null
}>()
</script>

<template>
  <div class="flex items-baseline justify-between gap-4">
    <div class="min-w-0">
      <div class="flex items-center gap-0.5">
        <component :is="as" class="min-w-0 font-semibold" :class="large ? 'text-lg leading-snug tracking-tight' : 't-body'"><slot /></component>
        <span v-if="source !== undefined" class="w-3.5 shrink-0"><OutLink v-if="source" :href="source" :tip="sourceTip" /></span>
      </div>
      <div class="t-caption mt-1">
        <slot name="description" />
        <div v-if="at" class="flex flex-wrap gap-x-3"><PlaceLink :at="at" /><Elevation :at="at" /></div>
      </div>
    </div>
    <div v-if="$slots.end" class="t-caption shrink-0 has-[button]:self-center"><slot name="end" /></div>
  </div>
</template>
