<script setup lang="ts">
/* Asks for the owner's code once; this browser remembers it. */
import { ref } from 'vue'
import { Button } from '~/components/ui/button'
import { useWatchdog } from '~/composables/useWatchdog'

const { unlock, problem, busy } = useWatchdog()
const code = ref('')
</script>

<template>
  <form class="space-y-3" @submit.prevent="unlock(code)">
    <label class="t-body block font-semibold" for="watchdog-code">Secret code</label>
    <input
      id="watchdog-code" v-model="code" type="password" autocomplete="current-password" required
      class="h-11 w-full rounded-full border border-border bg-transparent px-4 text-base outline-none focus:border-ring"
    >
    <p v-if="problem" class="text-[13px] text-hot" role="alert">{{ problem }}</p>
    <Button type="submit" class="w-full" :disabled="busy || !code.trim()">{{ busy ? 'Opening…' : 'Open' }}</Button>
  </form>
</template>
