<script setup lang="ts">
/* BMKG's own words and files: every message, the written report, and the files. */
import type { DetailImage, QuakeDetail } from '~/types/api'
import FoldOut from '~/components/detail/parts/FoldOut.vue'
import SourceList from '~/components/detail/parts/SourceList.vue'
import { wibShort } from '~/lib/format'

const { detail } = defineProps<{ detail: QuakeDetail }>()

const NAMES: Record<DetailImage['kind'], string> = {
  'shakemap': 'Shaking map', 'shakemap-print': 'Shaking map, reviewed', 'impact': 'Impact list', 'station-map': 'Station map',
  'station-list': 'Station list', 'report': 'Report page', 'focal': 'Fault diagram', 'tensor': 'Moment tensor',
  'tsunami-warning': 'Tsunami warning levels', 'tsunami-arrival': 'Tsunami arrival times', 'tsunami-height': 'Tsunami wave heights',
}
const SOURCES = [
  { what: 'Earthquake, alerts and files', from: 'BMKG' }, { what: 'Arrival times', from: 'GFZ GEOFON' },
  { what: 'Recording', from: 'EarthScope' }, { what: 'English translations', from: 'unofficial' },
]
</script>

<template>
  <div>
    <!-- eslint-disable vue/no-v-html -- our API reduces BMKG's HTML to a short list of plain tags -->
    <FoldOut v-if="detail.narrativeHtml" title="BMKG’s report, in Indonesian">
      <div class="report text-foreground" lang="id" v-html="detail.narrativeHtml" />
      <p>Original figures, not updated</p>
    </FoldOut>
    <!-- eslint-enable vue/no-v-html -->
    <FoldOut v-if="detail.alerts.length" :title="detail.alerts.length === 1 ? 'BMKG’s alert' : `BMKG’s ${detail.alerts.length} alerts`">
      <ol class="space-y-6">
        <li v-for="alert in detail.alerts" :key="alert.wibId">
          <p>{{ alert.sentAt ? `Sent ${wibShort(alert.sentAt)}` : 'Time not given' }} · <span lang="id">{{ alert.subject }}</span></p>
          <p class="mt-1 break-words text-foreground" lang="id">{{ alert.description || alert.headline }}</p>
        </li>
      </ol>
    </FoldOut>
    <FoldOut v-if="detail.images.length" title="BMKG’s files">
      <ul>
        <li v-for="image in detail.images" :key="image.url">
          <a :href="image.url" target="_blank" rel="noreferrer" class="inline-flex min-h-9 items-center text-foreground underline underline-offset-4">{{ NAMES[image.kind] }}</a>
        </li>
      </ul>
    </FoldOut>
    <SourceList :sources="SOURCES" />
  </div>
</template>

<style scoped>
.report :deep(p + p) { margin-top: 0.75em; }
.report :deep(p > br:first-child), .report :deep(p > br:first-child + br) { display: none; }
.report :deep(a) { text-decoration: underline; }
</style>
