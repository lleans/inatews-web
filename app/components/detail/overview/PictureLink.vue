<script setup lang="ts">
/* A small picture with a figure and a few words, that opens the tab it comes from. */
import { ChevronRight } from '@lucide/vue'
import { useTemplateRef, type ComponentPublicInstance } from 'vue'
import { usePlay } from '~/composables/usePlay'

defineProps<{ to: string, title: string, figure: string, caption: string }>()
const id = useRoute().params.id
const link = useTemplateRef<ComponentPublicInstance>('link')
usePlay(() => link.value?.$el as HTMLElement | undefined, 'in view')
</script>

<template>
  <NuxtLink ref="link" :to="`/quake/${id}/${to}`" replace class="group block min-w-0 rounded-xl outline-offset-8">
    <h3 class="t-body flex items-center gap-1 font-semibold">{{ title }}<ChevronRight class="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></h3>
    <div class="my-3 flex h-20 items-center"><slot /></div>
    <p class="t-body font-semibold tabular-nums">{{ figure }}</p>
    <p class="t-caption">{{ caption }}</p>
  </NuxtLink>
</template>
