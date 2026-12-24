<script setup lang="ts">
import { BellRing, ChevronDown, Layers, Monitor, Moon, Sun, Volume2, VolumeX } from '@lucide/vue'
import { PopoverContent, PopoverPortal } from 'reka-ui'
import { ref } from 'vue'
import LayerOptions from './map/LayerOptions.vue'
import { useAreaAlert } from '~/composables/useAreaAlert'
import { useFollow } from '~/composables/useFollow'
import { useSound } from '~/composables/useSound'
import { useTheme } from '~/composables/useTheme'

const { menuOpen } = useFollow()
const { alert, editing } = useAreaAlert()
const { enabled: sound } = useSound()
const { theme, nextTheme, switchTheme } = useTheme()
const layers = ref(false)

function openAlert() {
  menuOpen.value = false
  editing.value = true
}
</script>

<template>
  <PopoverPortal>
    <PopoverContent side="bottom" align="end" :side-offset="8" :collision-padding="12" aria-label="Menu" class="surface z-50 w-64 rounded-xl px-2 py-2 outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95">
      <button type="button" class="entry" @click="openAlert"><BellRing />Area alert<span :class="alert && 'text-ok'">{{ alert ? 'On' : 'Off' }}</span></button>
      <button type="button" class="entry" :aria-pressed="sound" @click="sound = !sound"><Volume2 v-if="sound" /><VolumeX v-else />Sound<span>{{ sound ? 'On' : 'Off' }}</span></button>
      <button type="button" class="entry" :aria-label="`Colours: ${theme}. Switch to ${nextTheme}`" @click="switchTheme"><Monitor v-if="theme === 'system'" /><Sun v-else-if="theme === 'light'" /><Moon v-else />Colours<span class="capitalize">{{ theme }}</span></button>
      <button type="button" class="entry" :aria-expanded="layers" @click="layers = !layers"><Layers />Map layers<span><ChevronDown class="transition-transform" :class="layers && 'rotate-180'" /></span></button>
      <LayerOptions v-if="layers" class="pb-1 pl-10 pr-3" />
    </PopoverContent>
  </PopoverPortal>
</template>

<style scoped>
@reference "~/assets/css/main.css";

.entry { @apply flex h-12 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-foreground/5; }
.entry :deep(svg) { @apply size-4 shrink-0; }
.entry span { @apply ml-auto text-[13px] font-normal text-muted-foreground; }
.entry span.text-ok { @apply text-ok; }
</style>
