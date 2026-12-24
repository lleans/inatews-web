<script setup lang="ts">
/* The way back from a page, as its panel knows it. Escape goes there too. */
import { ArrowLeft } from '@lucide/vue'
import { inject } from 'vue'
import { NuxtLink } from '#components'
import { BACK } from './panel'
import Tip from './Tip.vue'

const back = inject(BACK)!
</script>

<template>
  <Tip v-if="back" text="Back (Esc)">
    <NuxtLink :to="back" class="-ml-3 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground">
      <ArrowLeft class="size-5" aria-hidden="true" />
    </NuxtLink>
  </Tip>
</template>
