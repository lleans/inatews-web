<script setup lang="ts">
import { TooltipProvider } from 'reka-ui'
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import AlertMessages from '~/components/alert/AlertMessages.vue'
import TopBar from '~/components/TopBar.vue'
import { startAreaAlert, useAreaAlert } from '~/composables/useAreaAlert'
import { startArrivals } from '~/composables/useArrivals'
import { startClock } from '~/composables/useNow'
import { startQuakes, useQuakes } from '~/composables/useQuakes'
import { startSound } from '~/composables/useSound'

const QuakeMap = defineAsyncComponent(() => import('~/components/map/QuakeMap.vue'))
const AreaAlertCard = defineAsyncComponent(() => import('~/components/alert/AreaAlertCard.vue'))

const { phase } = useQuakes()
const { editing } = useAreaAlert()
const mapWanted = ref(false)

startClock()
startArrivals()
startAreaAlert()
startSound()
onBeforeUnmount(startQuakes())

// The list comes first. The map starts loading once there is something to read, or nothing to wait for.
onMounted(() => {
  watch(phase, (now) => { if (now !== 'loading') requestAnimationFrame(() => { mapWanted.value = true }) }, { immediate: true })
})
</script>

<template>
  <TooltipProvider :delay-duration="250" disable-hoverable-content>
    <!-- clip, not hidden: nothing may scroll the page itself, not even the browser on its way to a focused element -->
    <div class="fixed inset-x-0 top-0 h-dvh overflow-clip">
      <QuakeMap v-if="mapWanted" />
      <TopBar />
      <NuxtPage />
      <AreaAlertCard v-if="editing" />
      <AlertMessages />
    </div>
  </TooltipProvider>
</template>
