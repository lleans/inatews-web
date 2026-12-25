<script setup lang="ts">
/* The owner's alerts, watched by the API all the time. No page links here: its address has to be typed. */
import { ChevronRight, Plus } from '@lucide/vue'
import { onMounted } from 'vue'
import BackLink from '~/components/BackLink.vue'
import SidePanel from '~/components/SidePanel.vue'
import { Button } from '~/components/ui/button'
import KeyGate from '~/components/watchdog/KeyGate.vue'
import { useWatchdog } from '~/composables/useWatchdog'
import { fromMag, NEAR_KM } from '~/lib/area'

const { overview, unlocked, problem, load, lock } = useWatchdog()
onMounted(() => { if (unlocked.value) load() })
useHead({ title: 'Watchdog', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
</script>

<template>
  <SidePanel back="/">
    <div class="px-5 pb-10 pt-3 lg:px-6">
      <header class="mb-5">
        <div class="flex items-center gap-1">
          <BackLink />
          <h1 class="text-lg font-semibold tracking-tight">Watchdog</h1>
        </div>
        <p class="t-caption mt-1">Sends a message when a quake happens in an area, also while no page is open.</p>
      </header>
      <KeyGate v-if="!unlocked" />
      <template v-else-if="overview">
        <ul v-if="overview.alerts.length" class="-mx-3 mb-4">
          <li v-for="a in overview.alerts" :key="a.id">
            <NuxtLink :to="`/watchdog/${a.id}`" class="group flex items-center gap-3 rounded-xl px-3 py-3.5 transition-colors hover:bg-foreground/5">
              <span class="size-2 shrink-0 rounded-full" :class="!a.on ? 'bg-muted-foreground/50' : a.hooks.some(h => h.last?.ok === false) ? 'bg-hot' : 'bg-ok'" aria-hidden="true" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-base font-semibold tracking-tight">{{ a.name }}</span>
                <span class="t-caption block">{{ a.on ? '' : 'Off. ' }}{{ fromMag(a.minMag) }} {{ a.area.kind === 'near' ? `within ${NEAR_KM} km` : 'in a box' }}, {{ a.hooks.length }} {{ a.hooks.length === 1 ? 'webhook' : 'webhooks' }}<span v-if="a.on && a.hooks.some(h => h.last?.ok === false)" class="text-hot">. Last message failed</span></span>
              </span>
              <ChevronRight class="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </NuxtLink>
          </li>
        </ul>
        <p v-else class="t-caption mb-4">No alerts yet.</p>
        <Button class="w-full" @click="navigateTo('/watchdog/new')"><Plus />New alert</Button>
        <Button variant="ghost" class="mt-2 w-full" @click="lock">Forget the code in this browser</Button>
      </template>
      <div v-else-if="problem" class="space-y-3">
        <p class="text-[13px] text-hot" role="alert">{{ problem }}</p>
        <Button @click="load">Try again</Button>
      </div>
      <p v-else class="t-caption" role="status">Loading…</p>
    </div>
  </SidePanel>
</template>
