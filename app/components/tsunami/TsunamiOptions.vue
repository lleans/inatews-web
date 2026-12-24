<script setup lang="ts">
/* The Tsunami pages' part of the map options. */
import LayerSwitch from '~/components/map/LayerSwitch.vue'
import { useLayerSwitches } from './useEventMap'

const { on, state } = useLayerSwitches()
</script>

<template>
  <div>
    <LayerSwitch v-model="on.height">Sea height</LayerSwitch>
    <LayerSwitch v-if="state.lines !== 'none'" v-model="on.lines"><span>Arrival times <span class="font-light"><span aria-hidden="true">≈</span><span class="sr-only">, our estimate</span></span></span></LayerSwitch>
    <LayerSwitch v-model="on.coast">Warned coasts</LayerSwitch>
  </div>
</template>
