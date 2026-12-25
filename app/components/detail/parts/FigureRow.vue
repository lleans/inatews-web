<script setup lang="ts">
/* Up to three large figures that open a tab. Where they do not fit beside each other, the names among them give way: they
   get smaller, only as much as it takes, and may break once they are as small as the words under them. */
import { useMutationObserver, useResizeObserver } from '@vueuse/core'
import { onMounted, useTemplateRef } from 'vue'

const row = useTemplateRef('row')

function fit() {
  const el = row.value!
  const fits = () => !el.lastElementChild || el.lastElementChild.getBoundingClientRect().right <= el.getBoundingClientRect().right + 0.5
  el.style.removeProperty('--name-size')
  el.style.removeProperty('--name-wrap')
  if (fits()) return
  for (const size of [0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6]) {
    el.style.setProperty('--name-size', `${size}em`)
    if (fits()) return
  }
  el.style.setProperty('--name-wrap', 'anywhere')
}
onMounted(fit)
useResizeObserver(row, fit)
useMutationObserver(row, fit, { childList: true, characterData: true, subtree: true })
</script>

<template>
  <dl ref="row" class="flex justify-between gap-4 lg:justify-start lg:gap-12"><slot /></dl>
</template>
