<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { buttonVariants, type ButtonVariants } from '.'
import { cn } from '~/lib/utils'

const { variant, size, class: extra } = defineProps<{ variant?: ButtonVariants['variant'], size?: ButtonVariants['size'], class?: HTMLAttributes['class'] }>()
</script>

<template>
  <button type="button" :class="cn(buttonVariants({ variant, size }), extra)">
    <slot />
  </button>
</template>
