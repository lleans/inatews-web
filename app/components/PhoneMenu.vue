<script setup lang="ts">
/* On a phone, what the wide screen has as four buttons. What it opens is fetched at the first tap. */
import { Menu, X } from '@lucide/vue'
import { PopoverRoot, PopoverTrigger } from 'reka-ui'
import { defineAsyncComponent, ref } from 'vue'
import { useAreaAlert } from '~/composables/useAreaAlert'
import { useFollow } from '~/composables/useFollow'

const PhoneMenuPanel = defineAsyncComponent(() => import('./PhoneMenuPanel.vue'))
const { menuOpen } = useFollow()
const { alert } = useAreaAlert()
const wanted = ref(false)
</script>

<template>
  <PopoverRoot v-model:open="menuOpen" @update:open="wanted = true">
    <PopoverTrigger class="surface pointer-events-auto relative ml-auto grid size-11 shrink-0 place-items-center rounded-full" :aria-label="alert ? 'Menu. Area alert is on' : 'Menu'">
      <X v-if="menuOpen" class="size-5" /><Menu v-else class="size-5" />
      <span v-if="alert" class="absolute right-0 top-0 size-3 rounded-full border-2 border-card bg-ok" />
    </PopoverTrigger>
    <PhoneMenuPanel v-if="wanted" />
  </PopoverRoot>
</template>
