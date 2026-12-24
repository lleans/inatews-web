<script setup lang="ts">
/* The Tsunami pages' part of the map options. */
import LayerSwitch from '~/components/map/LayerSwitch.vue'
import { useLayerSwitches } from './useEventMap'

const { on } = useLayerSwitches()
</script>

<template>
  <div>
    <LayerSwitch v-model="on.height">Sea height</LayerSwitch>
    <LayerSwitch v-model="on.coast">Warned coasts</LayerSwitch>
  </div>
</template>
