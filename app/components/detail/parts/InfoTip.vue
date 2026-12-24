<script setup lang="ts">
/* A small button that explains the thing beside it. */
import { Info } from '@lucide/vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import Tip from '~/components/Tip.vue'

defineProps<{ label: string }>()
</script>

<template>
  <PopoverRoot>
    <Tip :text="label"><PopoverTrigger class="relative inline-grid size-5 shrink-0 place-items-center rounded-full align-[-4px] text-muted-foreground transition-colors before:absolute before:-inset-3 hover:text-foreground"><Info class="size-4" aria-hidden="true" /></PopoverTrigger></Tip>
    <PopoverPortal>
      <PopoverContent side="top" :side-offset="6" :collision-padding="16" class="surface z-50 max-w-72 rounded-xl px-4 py-3 text-[13px] leading-relaxed outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95">
        <slot />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
