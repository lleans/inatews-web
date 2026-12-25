<script setup lang="ts">
/* A link that leaves the site: a few words, or none, and a small arrow. Where it leads is said on hover, and to a screen
   reader. */
import { ArrowUpRight } from '@lucide/vue'
import Tip from './Tip.vue'

defineOptions({ inheritAttrs: false })
defineProps<{ href: string, /** Such as "Open in Google Maps". */ tip: string }>()
</script>

<template>
  <Tip :text="tip" side="bottom">
    <!-- can be pressed a little beside itself too, but words not in the line above them -->
    <a
      v-bind="$attrs" :href="href" target="_blank" rel="noopener noreferrer"
      class="t-caption relative flex w-fit items-center gap-0.5 whitespace-nowrap underline-offset-4 before:absolute hover:text-foreground hover:underline"
      :class="$slots.default ? 'before:-inset-x-2 before:-bottom-3 before:top-0' : 'before:-bottom-2 before:-left-1 before:-right-6 before:-top-5'"
    ><slot /><ArrowUpRight class="size-3.5 shrink-0" aria-hidden="true" /></a>
  </Tip>
</template>
