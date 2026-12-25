<script setup lang="ts">
/* One row of a list. It owns its padding and the room between its parts, a list only fills them:
   #lead          first: a figure or a mark, in a width that is the same in every row
   #title         what the row is about
   #description   a quiet line under it
   #middle        such as a bar. The words before it then have one width in every row, so that the bars begin together
   #end           last: a value or a chevron
   #footer        under all of these: what can be pressed by itself, such as a link
   All of the row is one button, or what `as` says, but for its footer. That button gets the row's listeners and labels.
   Its background reaches a little beyond the list, so that its words line up with the page's. */
import type { Component } from 'vue'

defineOptions({ inheritAttrs: false })
const { as = 'button', chosen = undefined } = defineProps<{
  as?: string | Component
  /** Only in a list where one is always on show. */
  chosen?: boolean
  /** Here, or on the map or chart beside the list. */
  pointed?: boolean
  /** More air, where the lead has two lines. */
  roomy?: boolean
}>()
</script>

<template>
  <div
    class="group relative isolate -mx-3 flex min-h-14 flex-col rounded-xl px-3 outline-offset-2 outline-ring transition-colors has-[>:focus-visible]:outline-2"
    :class="[roomy ? 'py-3' : 'py-2', chosen ? 'bg-foreground/12' : pointed ? 'bg-foreground/5' : 'hover:bg-foreground/5']"
  >
    <!-- it lies under the whole row, padding and all -->
    <component
      :is="as" :type="as === 'button' ? 'button' : undefined" :aria-pressed="chosen" v-bind="$attrs"
      class="flex flex-1 items-center text-left outline-none before:absolute before:inset-0 before:-z-1" :class="roomy ? 'gap-4' : 'gap-3'"
    >
      <span v-if="$slots.lead" class="shrink-0"><slot name="lead" /></span>
      <span class="min-w-0" :class="$slots.middle ? 'w-36 shrink-0 lg:w-48' : 'flex-1'">
        <span class="t-body block" :class="chosen && 'font-semibold'"><slot name="title" /></span>
        <span v-if="$slots.description" class="t-caption block"><slot name="description" /></span>
      </span>
      <span v-if="$slots.middle" class="min-w-0 flex-1"><slot name="middle" /></span>
      <span v-if="$slots.end" class="t-body shrink-0 text-right font-semibold tabular-nums"><slot name="end" /></span>
    </component>
    <div v-if="$slots.footer" class="mt-1 w-fit"><slot name="footer" /></div>
  </div>
</template>
