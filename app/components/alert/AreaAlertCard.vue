<script setup lang="ts">
import { X } from '@lucide/vue'
import { onMounted, ref, useTemplateRef, watch } from 'vue'
import AreaPicker from './AreaPicker.vue'
import Tip from '~/components/Tip.vue'
import { Button } from '~/components/ui/button'
import { allowNotifications, useAreaAlert } from '~/composables/useAreaAlert'
import { useSound } from '~/composables/useSound'
import { useWatchdog } from '~/composables/useWatchdog'
import { onEscape } from '~/lib/escape'
import { NEAR_KM, type Area } from '~/lib/area'

const { alert, editing } = useAreaAlert()
const { enabled: sound } = useSound()
const { unlocked } = useWatchdog()

const minMag = ref(alert.value?.minMag ?? 4)
const drawing = ref(false)
const permission = ref<NotificationPermission | 'unsupported'>('Notification' in window ? Notification.permission : 'unsupported')

const card = useTemplateRef('card')
onMounted(() => card.value?.focus())
onEscape('over', () => {
  if (drawing.value) return false // AreaPicker.vue stops the drawing first
  editing.value = false
  return true
})

async function choose(area: Area | null) {
  if (!area) return
  alert.value = { area, minMag: minMag.value }
  sound.value = true
  if (permission.value === 'default') permission.value = await allowNotifications()
}

watch(minMag, (value) => { if (alert.value) alert.value = { ...alert.value, minMag: value } })
</script>

<template>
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

    <AreaPicker v-model:min-mag="minMag" v-model:drawing="drawing" class="mt-4" :area="alert?.area ?? null" @update:area="choose" />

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
    <!-- only where the owner's code is kept -->
    <NuxtLink v-if="unlocked" to="/watchdog" class="mt-2 flex h-11 items-center justify-center rounded-full border border-border text-[13px] font-medium transition-colors hover:bg-foreground/5 lg:h-9" @click="editing = false">Watchdog</NuxtLink>
  </section>
</template>

<style scoped>
.alert-card { animation: card-in 0.3s var(--ease-entrance); }
@keyframes card-in { from { opacity: 0; transform: translateY(12px); } }
</style>
