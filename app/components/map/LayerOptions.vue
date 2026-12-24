<script setup lang="ts">
/* What the map can show, as switches. */
import LayerSwitch from './LayerSwitch.vue'
import { useFaults } from '~/composables/useFaults'
import { useFollow } from '~/composables/useFollow'
import { useMapOverlay } from '~/composables/useMapOverlay'

const { on: faults, failed } = useFaults()
const { on: follow } = useFollow()
const { page } = useMapOverlay()
</script>

<template>
  <div>
    <component :is="page.options" v-if="page" />
    <LayerSwitch v-else v-model="follow">Follow new quakes</LayerSwitch>
    <LayerSwitch v-model="faults">Fault lines</LayerSwitch>
    <p v-if="failed" role="alert" class="pb-1.5 text-xs text-hot">Could not load the fault lines.</p>
  </div>
</template>
