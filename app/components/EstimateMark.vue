<script setup lang="ts">
/* ≈, before every value that is our own calculation and not BMKG's. On hover, tap or focus it says what kind of value it is. */
import Tip from './Tip.vue'

const { why = 'Estimated' } = defineProps<{
  why?: string
  /** In a long list: not a stop for the Tab key, the key above the list is one. */
  repeated?: boolean
}>()
</script>

<template>
  <span class="font-light"><Tip sign :text="why" :skip="repeated"><span aria-hidden="true">≈</span></Tip></span>
</template>
