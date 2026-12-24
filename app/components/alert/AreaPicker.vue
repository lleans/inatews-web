<script setup lang="ts">
/* From which magnitude, and where: around the reader, a box drawn on the map, or what the map shows.
   Whoever uses this hides itself while `drawing`, so that the map is free. */
import { LocateFixed, ScanLine, SquareDashedMousePointer } from '@lucide/vue'
import { onBeforeUnmount, ref, watch } from 'vue'
import { Button } from '~/components/ui/button'
import { useMapHandle } from '~/composables/useMapHandle'
import { NEAR_KM, type Area } from '~/lib/area'
import { onEscape } from '~/lib/escape'

const MAGNITUDES = [2, 3, 4, 5, 6]

const area = defineModel<Area | null>('area', { required: true })
const minMag = defineModel<number>('minMag', { required: true })
const drawing = defineModel<boolean>('drawing', { default: false })

const map = useMapHandle()
const problem = ref('')
const locating = ref(false)
const pencil = ref<AbortController | null>(null)
watch(pencil, (now) => { drawing.value = Boolean(now) })
onEscape('over', () => {
  pencil.value?.abort()
  return Boolean(pencil.value)
})
onBeforeUnmount(() => pencil.value?.abort())

function choose(next: Area) {
  problem.value = ''
  area.value = next
}

function nearMe() {
  locating.value = true
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    locating.value = false
    // two decimals, about 1 km, is all this needs to keep
    const place = { lat: Math.round(coords.latitude * 100) / 100, lon: Math.round(coords.longitude * 100) / 100 }
    choose({ kind: 'near', ...place })
    map.value?.moveTo(place, 5.5)
  }, () => {
    locating.value = false
    problem.value = 'No location. Allow it, or draw a box.'
  }, { timeout: 15e3, maximumAge: 600e3 })
}

async function draw() {
  pencil.value = new AbortController()
  const box = await map.value!.drawBox(pencil.value.signal, b => map.value!.setArea({ kind: 'box', ...b }))
  pencil.value = null
  if (box) choose({ kind: 'box', ...box })
  else map.value?.setArea(area.value)
}

const useView = () => choose({ kind: 'box', ...map.value!.view() })
</script>

<template>
  <div>
    <Teleport to="body">
      <div v-if="pencil" class="fixed inset-x-3 top-20 z-30 flex justify-center side:right-[calc(min(50%,420px)+2rem)]">
        <p class="surface flex items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-sm" role="status">
          Drag a box on the map
          <Button @click="pencil.abort()">Cancel</Button>
        </p>
      </div>
    </Teleport>

    <fieldset>
      <legend class="eyebrow mb-1.5">From magnitude</legend>
      <div class="flex rounded-full border border-border p-0.5">
        <button
          v-for="m in MAGNITUDES" :key="m" type="button" :aria-pressed="minMag === m"
          class="h-10 flex-1 rounded-full text-[13px] font-medium tabular-nums transition-colors lg:h-8"
          :class="minMag === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
          @click="minMag = m"
        >M{{ m }}+</button>
      </div>
    </fieldset>

    <fieldset class="mt-4 grid gap-2">
      <legend class="eyebrow mb-1.5">Where</legend>
      <Button variant="outline" :disabled="locating" @click="nearMe"><LocateFixed />{{ locating ? 'Finding you…' : `Near me, within ${NEAR_KM} km` }}</Button>
      <div class="grid grid-cols-2 gap-2">
        <Button variant="outline" :disabled="!map" @click="draw"><SquareDashedMousePointer />Draw a box</Button>
        <Button variant="outline" :disabled="!map" @click="useView"><ScanLine />Use this view</Button>
      </div>
    </fieldset>
    <p v-if="problem" class="mt-2 text-[13px] text-hot" role="alert">{{ problem }}</p>
  </div>
</template>
