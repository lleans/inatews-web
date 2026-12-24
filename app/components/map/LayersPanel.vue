<script setup lang="ts">
import { PopoverContent, PopoverPortal } from 'reka-ui'
import LayerOptions from './LayerOptions.vue'
</script>

<template>
  <PopoverPortal>
    <PopoverContent side="bottom" align="end" :side-offset="8" :collision-padding="12" aria-label="Map layers" class="surface z-50 w-64 rounded-xl px-4 py-2 outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95">
      <LayerOptions />
    </PopoverContent>
  </PopoverPortal>
</template>
