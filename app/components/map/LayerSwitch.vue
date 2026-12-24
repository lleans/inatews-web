<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from 'reka-ui'

const on = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-sm font-medium">
    <slot />
    <SwitchRoot v-model="on" class="flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-muted-foreground px-0.5 transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary">
      <SwitchThumb class="size-4 rounded-full bg-muted-foreground transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-primary-foreground" />
    </SwitchRoot>
  </label>
</template>
