<script setup lang="ts">
/* One drawing of the movement. A tap plays it again too. */
import { useId, useTemplateRef } from 'vue'
import { usePlay } from '~/composables/usePlay'

defineProps<{ caption: string }>()
const play = usePlay(useTemplateRef('drawing'), 'at once')
const about = useId()
</script>

<template>
  <figure class="max-w-full">
    <button ref="drawing" type="button" class="block max-w-full rounded-xl outline-offset-4" :aria-label="`Play: ${caption.toLowerCase()}`" :aria-describedby="about" @click="play">
      <span :id="about"><slot /></span>
    </button>
    <figcaption class="t-caption mt-2 text-center">{{ caption }}</figcaption>
  </figure>
</template>
