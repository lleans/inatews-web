<script setup lang="ts">
/* Small notes over the map: the rings are a replay; there is a new earthquake, or one far away, to look at; the way home. */
import { ArrowRight, House } from '@lucide/vue'
import { useFollow } from '~/composables/useFollow'
import { formatMag } from '~/lib/format'
import { placeLang, placeName } from '~/lib/places'

defineEmits<{ accept: [], far: [], home: [] }>()
const { offered, replaying, farAway, away } = useFollow()
</script>

<template>
  <div class="pointer-events-none absolute inset-x-3 top-[calc(env(safe-area-inset-top)+4.25rem)] flex flex-wrap items-center gap-2 side:left-[calc(1rem+env(safe-area-inset-left))] side:right-[calc(min(50%,560px)+2rem)] side:top-19">
    <Transition name="chip">
      <p v-if="replaying" class="surface rounded-full px-3 py-1.5 text-xs" role="status">Replay, sped up</p>
    </Transition>
    <div class="contents" role="status">
      <Transition name="chip">
        <button v-if="offered" type="button" class="surface map-chip" @click="$emit('accept')">
          <span class="truncate">New: M{{ formatMag(offered.mag) }} <span :lang="placeLang(offered)">{{ placeName(offered.place) }}</span></span>
        </button>
      </Transition>
    </div>
    <Transition name="chip">
      <button v-if="farAway" type="button" class="surface map-chip" @click="$emit('far')">
        <span class="truncate">M{{ formatMag(farAway.quake.mag) }} <span :lang="placeLang(farAway.quake)">{{ placeName(farAway.quake.place) }}</span></span>
        <ArrowRight class="size-4 shrink-0" :style="{ rotate: `${farAway.direction}deg` }" aria-hidden="true" />
      </button>
    </Transition>
    <Transition name="chip">
      <button v-if="away" type="button" class="surface map-chip" @click="$emit('home')"><House class="size-4" aria-hidden="true" />Indonesia</button>
    </Transition>
  </div>
</template>

<style scoped>
@reference "~/assets/css/main.css";

.map-chip { @apply pointer-events-auto flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-colors hover:border-ring lg:min-h-9; }
.chip-enter-active, .chip-leave-active { transition: transform 0.35s var(--ease-entrance), opacity 0.2s; }
.chip-enter-from, .chip-leave-to { opacity: 0; transform: translateY(-8px); }
</style>
