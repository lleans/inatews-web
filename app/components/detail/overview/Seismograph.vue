<script setup lang="ts">
/* One trace: live while the quake is recent, else its recording. */
import type { QuakeDetail } from '~/types/api'
import { ChevronRight } from '@lucide/vue'
import { useNow } from '@vueuse/core'
import { computed, watch } from 'vue'
import TraceRow from '~/components/detail/seismograms/TraceRow.vue'
import { useSeismograms } from '~/components/detail/seismograms/useSeismograms'

const { detail, paused } = defineProps<{ detail: QuakeDetail, paused: boolean }>()
const emit = defineEmits<{ none: [] }>()

/** Older than this, the newest data is no longer called live. */
const FRESH = 120e3
const { view, rows } = useSeismograms(() => detail, 1, () => paused)
const row = computed(() => rows.value[0])
watch(row, now => (!now || now.state === 'error') && emit('none'), { immediate: true })
const now = useNow({ interval: 5000 })
const live = computed(() => Boolean(view.value.live && row.value?.trace && now.value.getTime() - row.value.end < FRESH))
const id = useRoute().params.id
</script>

<template>
  <div v-if="row" class="relative space-y-3">
    <!-- the way to the tab from anywhere in here, except where the trace has a link of its own -->
    <NuxtLink :to="`/quake/${id}/seismograms`" replace class="t-caption group flex w-fit items-center gap-1.5 before:absolute before:inset-0">
      <span v-if="live" class="flex items-center gap-1.5 font-medium text-foreground"><i class="size-2 animate-pulse rounded-full bg-hot" aria-hidden="true" />Live</span>
      Seismograph
      <ChevronRight class="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </NuxtLink>
    <TraceRow :row="row" :from="view.from" :to="view.to" covered />
  </div>
</template>
