<script setup lang="ts">
/* Messages over the page: a quake in the reader's area, or a strong one while they read about another. */
import type { Quake } from '~/types/api'
import { X } from '@lucide/vue'
import { computed, ref } from 'vue'
import Magnitude from '~/components/Magnitude.vue'
import Tip from '~/components/Tip.vue'
import TsunamiLine from '~/components/TsunamiLine.vue'
import { Button } from '~/components/ui/button'
import { useAreaAlert } from '~/composables/useAreaAlert'
import { useArrivals } from '~/composables/useArrivals'
import { useNow } from '~/composables/useNow'
import { useQuakes } from '~/composables/useQuakes'
import { formatDepth, since } from '~/lib/format'
import { placeLang, placeName } from '~/lib/places'

const { hit } = useAreaAlert()
const { newcomer } = useArrivals()
const { find } = useQuakes()
const route = useRoute()
const now = useNow()

const dismissed = ref('')
/** The live page shows a new quake by itself; elsewhere only a strong one may interrupt. */
const elsewhere = computed(() => {
  const quake = newcomer.value
  return quake && (quake.mag ?? 0) >= 5 && route.path !== '/' && route.params.id !== quake.id && dismissed.value !== quake.id ? quake : null
})
const shown = computed<{ quake: Quake, area: boolean } | null>(() => {
  // it may stay for hours: as the list has the quake now, also after a lost connection. BMKG can have withdrawn it.
  const own = hit.value && find(hit.value.id)
  if (own) return { quake: own, area: true }
  return elsewhere.value && { quake: elsewhere.value, area: false }
})

function close() {
  if (hit.value) dismissed.value = hit.value.id
  else if (shown.value) dismissed.value = shown.value.quake.id
  hit.value = null
}
function view(quake: Quake) {
  close()
  navigateTo(`/quake/${quake.id}`)
}
</script>

<template>
  <Transition name="message">
    <section v-if="shown" class="surface absolute inset-x-3 top-[calc(env(safe-area-inset-top)+4.25rem)] z-40 mx-auto max-w-md rounded-2xl p-4 lg:top-4" :class="shown.area && 'ring-2 ring-hot'" role="alert">
      <div class="flex items-center gap-3">
        <Magnitude :mag="shown.quake.mag" />
        <div class="min-w-0 flex-1">
          <p class="eyebrow">{{ shown.area ? 'Earthquake in your area' : 'New strong earthquake' }}</p>
          <p class="truncate font-semibold" :lang="placeLang(shown.quake)">{{ placeName(shown.quake.place) }}</p>
          <p class="text-[13px] text-muted-foreground">{{ since(shown.quake.time, now) }} · {{ formatDepth(shown.quake.depth) }}</p>
        </div>
        <Tip text="Close this message"><Button variant="ghost" size="icon" class="-mr-2 self-start" @click="close"><X /></Button></Tip>
      </div>
      <TsunamiLine :quake="shown.quake" class="mt-2" />
      <Button class="mt-3 w-full" @click="view(shown.quake)">Show details</Button>
    </section>
  </Transition>
</template>

<style scoped>
.message-enter-active { transition: transform 0.45s var(--ease-entrance), opacity 0.25s; }
.message-leave-active { transition: transform 0.2s, opacity 0.2s; }
.message-enter-from, .message-leave-to { opacity: 0; transform: translateY(-20px); }
</style>
