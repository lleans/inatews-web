<script setup lang="ts">
/* A few words for an icon that has none beside it, on hover and on keyboard focus; they are its accessible name too.
   Around a button or a link: <Tip text="Sound off"><Button …/></Tip>. Around a mark that only means something:
   <Tip sign text="…"><Icon /></Tip>, which also answers to a tap. */
import { TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui'
import { ref } from 'vue'
import { byTab } from '~/lib/focus'

defineProps<{ text: string, /** When the mark stands beside a word. */ label?: string, sign?: boolean, /** Not a stop for the Tab key. */ skip?: boolean, side?: 'top' | 'bottom' | 'left' | 'right' }>()
const open = ref(false)
/** Focus that came by itself is nothing to explain. */
const onFocus = (e: Event) => { if (!byTab()) e.stopImmediatePropagation() }
</script>

<template>
  <TooltipRoot v-model:open="open" :disable-closing-trigger="sign">
    <TooltipTrigger v-if="sign" :tabindex="skip ? -1 : undefined" class="relative inline-grid shrink-0 cursor-default place-items-center rounded-full before:absolute before:-inset-3" :aria-label="label ?? text" @focus.capture="onFocus" @click.stop.prevent="open = true"><slot /></TooltipTrigger>
    <TooltipTrigger v-else as-child :aria-label="text" @focus.capture="onFocus"><slot /></TooltipTrigger>
    <TooltipPortal>
      <TooltipContent :side="side" :side-offset="6" :collision-padding="8" class="pointer-events-none z-50 max-w-60 rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background animate-in fade-in duration-150">{{ text }}</TooltipContent>
    </TooltipPortal>
  </TooltipRoot>
</template>
