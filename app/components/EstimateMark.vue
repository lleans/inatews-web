<script setup lang="ts">
/* ≈, before every value that is our own calculation and not BMKG's. It says why, on hover, tap or focus. */
import Tip from './Tip.vue'

const { why = 'Our estimate. BMKG publishes no time here.' } = defineProps<{
  why?: string
  /** In a long list: not a stop for the Tab key, the key above the list is one. */
  repeated?: boolean
}>()
</script>

<template>
  <span class="font-light"><Tip sign label="our estimate" :text="why" :skip="repeated"><span aria-hidden="true">≈</span></Tip></span>
</template>
