<script setup lang="ts">
import { BellRing, Monitor, Moon, Sun, TriangleAlert, Volume2, VolumeX } from '@lucide/vue'
import { useMediaQuery } from '@vueuse/core'
import { computed } from 'vue'
import Tip from '~/components/Tip.vue'
import LayersMenu from '~/components/map/LayersMenu.vue'
import PhoneMenu from '~/components/PhoneMenu.vue'
import { useActiveWarning } from '~/components/tsunami/useTsunamis'
import { Button } from '~/components/ui/button'
import { useAreaAlert } from '~/composables/useAreaAlert'
import { useMapOverlay } from '~/composables/useMapOverlay'
import { useQuakes, type LiveState } from '~/composables/useQuakes'
import { useSound } from '~/composables/useSound'
import { useTheme } from '~/composables/useTheme'

const STATUS: Record<LiveState, { text: string, dot: string }> = {
  connecting: { text: 'Connecting', dot: 'bg-muted-foreground' },
  live: { text: 'Live', dot: 'bg-ok' },
  late: { text: 'BMKG is slow', dot: 'bg-warm' },
  down: { text: 'BMKG not answering', dot: 'bg-hot' },
  offline: { text: 'Reconnecting', dot: 'bg-hot' },
}
const THEME_WORDS = { system: 'Light or dark: automatic', light: 'Light or dark: light', dark: 'Light or dark: dark' }

const { state } = useQuakes()
const { enabled: sound } = useSound()
const { alert, editing } = useAreaAlert()
const { theme, switchTheme } = useTheme()
const { page } = useMapOverlay()
const warned = useActiveWarning()
const route = useRoute()
const roomy = useMediaQuery('(width >= 64rem)')

const status = computed(() => STATUS[state.value])
/** "Live" beside something long over could be misread. */
const past = computed(() => (state.value === 'live' ? page.value?.past ?? null : null))
</script>

<template>
  <header class="pointer-events-none absolute inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-10 flex items-start gap-2 side:left-[calc(1rem+env(safe-area-inset-left))] side:right-[calc(min(50%,420px)+2rem)] side:top-4">
    <div class="surface pointer-events-auto flex h-11 min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full px-4 text-[13px] lg:gap-2">
      <span v-if="!past" class="relative flex size-2 shrink-0" aria-hidden="true">
        <span v-if="state === 'live'" class="absolute inset-0 animate-ping rounded-full bg-ok/60 [animation-duration:2.5s]" />
        <span class="relative size-2 rounded-full" :class="status.dot" />
      </span>
      <p class="truncate font-medium" role="status">{{ past ?? status.text }}</p>
    </div>
    <NuxtLink v-if="warned && !route.path.startsWith('/tsunami')" to="/tsunami" class="pointer-events-auto flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-hot-solid px-3.5 text-[13px] font-semibold text-white shadow-xl"><TriangleAlert class="size-4" aria-hidden="true" />Tsunami</NuxtLink>
    <PhoneMenu v-if="!roomy" />
    <div v-else class="surface pointer-events-auto flex h-11 items-center rounded-full px-1">
      <Tip :text="alert ? 'Area alert on' : 'Alert me about an area'" side="bottom">
        <Button variant="ghost" size="icon" :aria-expanded="editing" :class="alert && 'text-ok'" @click="editing = !editing">
          <span class="relative">
            <BellRing />
            <span v-if="alert" class="absolute -right-1 -top-1 size-2 rounded-full bg-ok" />
          </span>
        </Button>
      </Tip>
      <Tip :text="sound ? 'Sound on' : 'Sound off'" side="bottom">
        <Button variant="ghost" size="icon" @click="sound = !sound"><Volume2 v-if="sound" /><VolumeX v-else /></Button>
      </Tip>
      <LayersMenu />
      <Tip :text="THEME_WORDS[theme]" side="bottom">
        <Button variant="ghost" size="icon" @click="switchTheme"><Monitor v-if="theme === 'system'" /><Sun v-else-if="theme === 'light'" /><Moon v-else /></Button>
      </Tip>
    </div>
  </header>
</template>
