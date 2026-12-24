<script setup lang="ts">
import { LocateFixed, ScanLine, SquareDashedMousePointer, X } from '@lucide/vue'
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import Tip from '~/components/Tip.vue'
import { Button } from '~/components/ui/button'
import { allowNotifications, useAreaAlert } from '~/composables/useAreaAlert'
import { useMapHandle } from '~/composables/useMapHandle'
import { useSound } from '~/composables/useSound'
import { onEscape } from '~/lib/escape'
import { NEAR_KM, type Area } from '~/lib/area'

const MAGNITUDES = [2, 3, 4, 5, 6]

const { alert, editing } = useAreaAlert()
const { enabled: sound } = useSound()
const map = useMapHandle()

const minMag = ref(alert.value?.minMag ?? 4)
const problem = ref('')
const locating = ref(false)
const drawing = ref<AbortController | null>(null)
const permission = ref<NotificationPermission | 'unsupported'>('Notification' in window ? Notification.permission : 'unsupported')

const card = useTemplateRef('card')
onMounted(() => card.value?.focus())
onEscape('over', () => {
  if (drawing.value) drawing.value.abort()
  else editing.value = false
  return true
})
onBeforeUnmount(() => drawing.value?.abort())

async function choose(area: Area) {
  problem.value = ''
  alert.value = { area, minMag: minMag.value }
  sound.value = true
  if (permission.value === 'default') permission.value = await allowNotifications()
}

function setMagnitude(value: number) {
  minMag.value = value
  if (alert.value) alert.value = { ...alert.value, minMag: value }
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
  drawing.value = new AbortController()
  const box = await map.value!.drawBox(drawing.value.signal, b => map.value!.setArea({ kind: 'box', ...b }))
  drawing.value = null
  if (box) choose({ kind: 'box', ...box })
  else map.value?.setArea(alert.value?.area ?? null)
}

const useView = () => choose({ kind: 'box', ...map.value!.view() })
</script>

<template>
  <div v-if="drawing" class="absolute inset-x-3 top-20 z-30 flex justify-center side:right-[calc(min(50%,420px)+2rem)]">
    <p class="surface flex items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-sm" role="status">
      Drag a box on the map
      <Button @click="drawing.abort()">Cancel</Button>
    </p>
  </div>

  <section
    v-show="!drawing" ref="card" tabindex="-1" aria-labelledby="alert-title"
    class="surface alert-card absolute inset-x-3 bottom-3 z-30 max-h-[80%] overflow-y-auto rounded-2xl p-4 text-sm outline-none side:inset-x-auto side:bottom-auto side:left-4 side:top-19 side:max-h-[calc(100%-5.75rem)] side:w-84"
  >
    <div class="flex items-start justify-between gap-2">
      <h2 id="alert-title" class="font-semibold">Area alert</h2>
      <Tip text="Close (Esc)"><Button variant="ghost" size="icon" class="-mr-2 -mt-2" @click="editing = false"><X /></Button></Tip>
    </div>
    <p class="text-[13px] leading-snug text-muted-foreground">
      Sounds an alarm for a new earthquake in your area. Works only while this page is open, and is not an early warning: BMKG’s first figures come about 2 minutes after a quake.
    </p>

    <fieldset class="mt-4">
      <legend class="eyebrow mb-1.5">From magnitude</legend>
      <div class="flex rounded-full border border-border p-0.5">
        <button
          v-for="m in MAGNITUDES" :key="m" type="button" :aria-pressed="minMag === m"
          class="h-10 flex-1 rounded-full text-[13px] font-medium tabular-nums transition-colors lg:h-8"
          :class="minMag === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
          @click="setMagnitude(m)"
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

    <div v-if="alert" class="mt-4 rounded-xl border border-ok/50 p-3">
      <p class="font-medium" role="status">On: M{{ alert.minMag }}+ {{ alert.area.kind === 'near' ? `within ${NEAR_KM} km of you` : 'inside your box' }}</p>
      <p class="mt-1 text-[13px] leading-snug text-muted-foreground">
        <template v-if="!sound">Sound is off. </template>
        <template v-if="permission === 'granted'">Notifications are on. </template>
        <template v-else>No notifications: keep this page in view. </template>
        After a reload, tap once for sound.
      </p>
      <Button variant="outline" class="mt-3 w-full" @click="alert = null">Turn off</Button>
    </div>
    <p class="source mt-3">Your area stays in this browser.</p>
  </section>
</template>

<style scoped>
.alert-card { animation: card-in 0.3s var(--ease-entrance); }
@keyframes card-in { from { opacity: 0; transform: translateY(12px); } }
</style>
