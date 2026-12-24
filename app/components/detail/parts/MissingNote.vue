<script setup lang="ts">
/* Says in one line what BMKG has not published. */
import { CircleDashed } from '@lucide/vue'
</script>

<template>
  <p class="t-caption flex items-center gap-2"><CircleDashed class="size-4 shrink-0" aria-hidden="true" /><span><slot /></span></p>
</template>
