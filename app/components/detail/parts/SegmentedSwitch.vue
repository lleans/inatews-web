<script setup lang="ts" generic="T extends string">
/* A few choices, one at a time. */
defineProps<{ options: { id: T, label: string }[], label: string }>()
const chosen = defineModel<T>({ required: true })
</script>

<template>
  <div class="inline-flex rounded-full bg-muted p-0.5" role="group" :aria-label="label">
    <button
      v-for="option in options" :key="option.id" type="button" :aria-pressed="chosen === option.id"
      class="t-caption h-11 rounded-full px-4 font-medium transition-colors hover:text-foreground aria-pressed:bg-foreground aria-pressed:text-background lg:h-9"
      @click="chosen = option.id"
    >{{ option.label }}</button>
  </div>
</template>
