<script setup lang="ts">
/* The first station's mark, as on the map: filled when its time was recorded, hollow when it is our estimate. */
defineProps<{ recorded: boolean }>()
</script>

<template>
  <i class="inline-block size-2 shrink-0 rotate-45 rounded-[1px] border-[1.5px] border-first" :class="recorded && 'bg-first'" aria-hidden="true" />
</template>
