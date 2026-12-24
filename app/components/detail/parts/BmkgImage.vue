<script setup lang="ts">
/* One of BMKG's own pictures, straight from its server. The frame is reserved before it loads. */
import { ref } from 'vue'

const { ratio = '4 / 3' } = defineProps<{ src: string, alt: string, caption: string, ratio?: string }>()
const state = ref<'loading' | 'ready' | 'failed'>('loading')
</script>

<template>
  <figure>
    <a :href="src" target="_blank" rel="noreferrer" class="block overflow-hidden rounded-xl bg-white" :aria-label="`${alt}. Open full size`">
      <img
        v-if="state !== 'failed'" :src="src" :alt="alt" loading="lazy" decoding="async"
        class="w-full object-contain transition-opacity duration-300" :class="state === 'loading' && 'opacity-0'"
        :style="{ aspectRatio: ratio }" @load="state = 'ready'" @error="state = 'failed'"
      >
      <span v-else class="grid place-items-center p-6 text-center text-[13px] text-zinc-600" :style="{ aspectRatio: ratio }">BMKG’s picture did not load. Open it here.</span>
    </a>
    <figcaption class="t-caption mt-2">{{ caption }}</figcaption>
  </figure>
</template>
