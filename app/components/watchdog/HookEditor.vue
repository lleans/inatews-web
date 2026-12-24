<script setup lang="ts">
/* One webhook: where it goes, what it says, and how that looks with a real quake. */
import type { Hook, Overview, Preview, WatchEvent } from '~/lib/watchdog/api'
import { useDebounceFn } from '@vueuse/core'
import { computed, ref, useTemplateRef, watch } from 'vue'
import CodeEditor from './CodeEditor.vue'
import SegmentedSwitch from '~/components/detail/parts/SegmentedSwitch.vue'
import { Button } from '~/components/ui/button'
import { useMinute } from '~/composables/useNow'
import { useWatchdog } from '~/composables/useWatchdog'
import { sinceShort } from '~/lib/format'
import { presetFor } from '~/lib/watchdog/api'
import { variables } from '~/lib/watchdog/highlight'

const { overview, name, stored } = defineProps<{ overview: Overview, /** The alert's. */ name: string, /** As the API has it; missing while it is new. */ stored?: Hook }>()
/** Undefined keeps the stored one. */
const address = defineModel<string | undefined>('address', { required: true })
const template = defineModel<string>('template', { required: true })
/** What the example shows; the page's test sends the same kind. */
const event = defineModel<WatchEvent>('event', { required: true })

const CONDITION = '{% if mag >= 5 %}…{% else %}…{% endif %}'
const LOOP = '{% for f in felt %}{{ f.place }}{% endfor %}'

const { preview } = useWatchdog()
const minute = useMinute()
const editor = useTemplateRef('editor')
const names = computed(() => variables(overview.sample))
const preset = computed(() => overview.presets.find(p => p.text === template.value)?.name ?? '')

// a message nobody has changed yet follows the address
watch(address, (now) => {
  const fitting = presetFor(now ?? '', overview.presets)
  if (fitting && preset.value) template.value = fitting.text
})
function pick(name: string) {
  const chosen = overview.presets.find(p => p.name === name)
  if (chosen && (preset.value || !template.value.trim() || confirm('Replace your message with this one?'))) template.value = chosen.text
}

const EVENTS: { id: WatchEvent, label: string }[] = [{ id: 'quake', label: 'Quake' }, { id: 'tsunami', label: 'Tsunami' }]
const result = ref<Preview | null>(null)
let asked = 0
async function look() {
  const mine = ++asked
  const answer = await preview(template.value, event.value, name.trim()).catch((e: Error): Preview => ({ ok: false, line: null, message: e.message }))
  if (mine === asked) result.value = answer
}
watch([template, () => name], useDebounceFn(look, 700))
watch(event, look, { immediate: true })
// sending uploads the picture, and then it has another address
watch(() => stored?.last?.at, look)
const mistake = computed(() => (result.value?.ok === false ? result.value : null))
/** The last good one stays while a mistake is being typed. */
const message = ref('')
watch(result, (now) => { if (now?.ok) message.value = now.message })
</script>

<template>
  <div class="space-y-4">
    <div>
      <label class="eyebrow mb-1.5 block" :for="stored && address === undefined ? undefined : 'hook-address'">Webhook address</label>
      <div v-if="stored && address === undefined" class="flex items-center justify-between gap-2 rounded-full border border-border py-0.5 pl-4 pr-1">
        <span class="truncate text-sm">{{ stored.address }}</span>
        <Button variant="ghost" @click="address = ''">Change</Button>
      </div>
      <!-- not a password field: browsers would offer to save it -->
      <input
        v-else id="hook-address" v-model.trim="address" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://discord.com/api/webhooks/…"
        class="h-11 w-full rounded-full border border-border bg-transparent px-4 text-base outline-none focus:border-ring lg:h-9 lg:text-sm"
      >
      <p v-if="stored?.last" class="t-caption mt-1.5" :class="!stored.last.ok && 'text-hot'">{{ stored.last.ok ? 'Delivered' : 'Failed' }} {{ sinceShort(stored.last.at, minute) }}: {{ stored.last.note }}</p>
    </div>

    <div>
      <div class="mb-1.5 flex items-center justify-between gap-2">
        <span class="eyebrow">Message (JSON)</span>
        <label class="t-caption flex items-center gap-1.5">Start from
          <select class="h-9 rounded-full border border-border bg-card px-3 text-foreground lg:h-7" :value="preset" @change="pick(($event.target as HTMLSelectElement).value); ($event.target as HTMLSelectElement).value = preset">
            <option value="" disabled>Your own</option>
            <option v-for="p in overview.presets" :key="p.name" :value="p.name">{{ p.name }}</option>
          </select>
        </label>
      </div>
      <CodeEditor ref="editor" v-model="template" label="Message" :wrong="mistake?.line ?? null" />
      <p v-if="mistake" class="mt-1.5 text-[13px] leading-snug text-hot" role="alert">{{ mistake.line ? `Line ${mistake.line}: ` : '' }}{{ mistake.message }}</p>
    </div>

    <details class="group rounded-lg border border-border">
      <summary class="flex h-11 items-center px-3 text-[13px] font-medium lg:h-9">Insert a value</summary>
      <ul class="max-h-64 overflow-y-auto border-t border-border p-1">
        <li v-for="v in names" :key="v.name">
          <button type="button" class="flex w-full items-baseline gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-foreground/5 lg:py-1" @click="editor!.insert(v.insert)">
            <code class="shrink-0 text-[13px] text-warm">{{ v.name }}</code>
            <span class="t-caption min-w-0 truncate">{{ v.now }}</span>
          </button>
        </li>
      </ul>
      <div class="t-caption space-y-1 border-t border-border p-3">
        <p>Conditions: <code class="text-foreground">{{ CONDITION }}</code></p>
        <p>Loops: <code class="text-foreground">{{ LOOP }}</code></p>
        <p>After a value: <code class="text-foreground">| upper</code>, <code class="text-foreground">| lower</code>, <code class="text-foreground">| round</code>, <code class="text-foreground">| json</code></p>
      </div>
    </details>

    <div>
      <div class="mb-1.5 flex items-center justify-between gap-2">
        <span class="eyebrow">What is sent, with a recent quake</span>
        <SegmentedSwitch v-model="event" :options="EVENTS" label="Example" />
      </div>
      <pre class="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/40 px-3 py-2 font-mono text-[12px] leading-5 [overflow-wrap:anywhere]" :class="mistake && 'opacity-50'">{{ message }}</pre>
    </div>
  </div>
</template>
