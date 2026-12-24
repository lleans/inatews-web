<script setup lang="ts">
/* A text field with line numbers and colours. The coloured copy lies under the field and gives it its size, so the
   two cannot drift apart. The text is only ever shown, never run. */
import { computed, useTemplateRef } from 'vue'
import { highlight, type Kind } from '~/lib/watchdog/highlight'

const { wrong = null } = defineProps<{ label: string, /** The line with a mistake, from 1. */ wrong?: number | null }>()
const text = defineModel<string>({ required: true })
const field = useTemplateRef('field')

const COLORS: Record<Kind, string> = { text: 'text-muted-foreground', string: 'text-foreground', number: 'text-ok', word: 'text-ok', value: 'text-warm', block: 'text-first' }
const pieces = computed(() => highlight(text.value))
const lines = computed(() => text.value.split('\n').length)

/** Typed for the writer, so that undo takes it back. */
function insert(what: string) {
  const el = field.value!
  el.focus()
  if (!document.execCommand('insertText', false, what)) {
    el.setRangeText(what, el.selectionStart, el.selectionEnd, 'end')
    text.value = el.value
  }
}
defineExpose({ insert })

/** Tab writes two spaces. Escape leaves the field, and from there Tab moves on as everywhere. */
function key(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Escape') field.value!.blur()
  else if (e.key === 'Tab' && !e.shiftKey) insert('  ')
  else return
  e.preventDefault()
}
</script>

<template>
  <div class="max-h-96 overflow-auto rounded-lg border border-border bg-muted/40 font-mono text-base leading-6 focus-within:border-ring lg:text-[13px] lg:leading-5">
    <div class="flex min-w-max">
      <ol class="sticky left-0 z-10 select-none border-r border-border bg-card py-2 pl-2 pr-2 text-right text-muted-foreground" aria-hidden="true">
        <li v-for="n in lines" :key="n" :class="n === wrong && 'bg-hot-solid text-white'" class="-mx-2 px-2 tabular-nums">{{ n }}</li>
      </ol>
      <div class="relative min-w-60 flex-1">
        <pre class="min-h-32 px-3 py-2 font-[inherit]" aria-hidden="true"><span v-for="(piece, i) in pieces" :key="i" :class="COLORS[piece.kind]">{{ piece.text }}</span>{{ '\n' }}</pre>
        <textarea
          ref="field" v-model="text" :aria-label="label" :aria-invalid="wrong !== null" maxlength="8000" wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"
          class="absolute inset-0 size-full resize-none overflow-hidden whitespace-pre bg-transparent px-3 py-2 text-transparent caret-foreground outline-none selection:bg-foreground/20" @keydown="key"
        />
      </div>
    </div>
  </div>
</template>
