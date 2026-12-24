<script setup lang="ts">
/* How the ground moved, as one small picture. */
import type { NodalPlane } from '~/types/api'
import { computed } from 'vue'
import SideView from '~/components/detail/fault/SideView.vue'
import TopView from '~/components/detail/fault/TopView.vue'
import { movementKind } from '~/lib/fault'
import { KINDS } from '~/lib/faultText'
import PictureLink from './PictureLink.vue'

const { planes } = defineProps<{ planes: [NodalPlane, NodalPlane] }>()
const kind = computed(() => movementKind(planes))
const rake = computed(() => (planes[0].rake * Math.PI) / 180)
</script>

<template>
  <PictureLink to="fault" title="Fault" :figure="KINDS[kind].short" :caption="kind === 'thrust' || kind === 'normal' ? 'seen from the side' : 'seen from above'">
    <SideView v-if="kind === 'thrust' || kind === 'normal'" class="small" :up="Math.sin(rake) > 0" :dip="planes[0].dip" />
    <TopView v-else class="small" :strike="planes[0].strike" :left="Math.cos(rake) > 0" />
  </PictureLink>
</template>

<style scoped>
.small { height: 100%; }
.small :deep(.word) { display: none; }
</style>
