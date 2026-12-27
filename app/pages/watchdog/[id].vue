<script setup lang="ts">
/* One alert: its area, and up to three webhooks. Nothing is stored before Save. */
import { Check, Plus, Trash2 } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import AreaPicker from '~/components/alert/AreaPicker.vue'
import DepthSlider from '~/components/alert/DepthSlider.vue'
import BackLink from '~/components/BackLink.vue'
import SidePanel from '~/components/SidePanel.vue'
import Tip from '~/components/Tip.vue'
import { Button } from '~/components/ui/button'
import HookEditor from '~/components/watchdog/HookEditor.vue'
import KeyGate from '~/components/watchdog/KeyGate.vue'
import { showArea } from '~/composables/useMapOverlay'
import { useWatchdog } from '~/composables/useWatchdog'
import { fromMag, NEAR_KM, type Area } from '~/lib/area'
import { round1 } from '~/lib/format'
import { newId, type WantedHook, type WatchEvent } from '~/lib/watchdog/api'

const MAX_HOOKS = 3

const { overview, unlocked, problem, busy, load, save, remove, test } = useWatchdog()
const route = useRoute()
const fresh = route.params.id === 'new'
const id = fresh ? newId() : String(route.params.id)
const stored = computed(() => overview.value?.alerts.find(a => a.id === id))

interface Draft { name: string, area: Area | null, minMag: number, maxDepth?: number, on: boolean, hooks: WantedHook[] }
const draft = ref<Draft | null>(null)
const clean = ref('')
const open = ref(0)
/** The sheet of a phone gets out of the way then: the map is under it. */
const drawing = ref(false)
/** Which kind of message is looked at and tested. */
const event = ref<WatchEvent>('quake')
/** What the last press came to. It is said on that button, so that nothing moves. */
const done = ref<{ on: 'save' | 'test', text: string, failed?: boolean } | null>(null)
const doing = ref<'save' | 'test' | null>(null)
// a new alert gets its own address when it is stored, which opens this page again
const justSaved = useState('watchdog-just-saved', () => '')
if (justSaved.value === id) done.value = { on: 'save', text: 'Saved' }
justSaved.value = ''

/** BMKG's first value of a quake counts from a little below the chosen minimum. */
const early = computed(() => (draft.value && overview.value?.early ? `Preliminary values: ${fromMag(round1(draft.value.minMag - overview.value.early))}` : ''))

const newHook = (): WantedHook => ({ id: newId(), address: '', template: overview.value!.presets[0]!.text })
function begin() {
  const s = stored.value
  if (!overview.value || (!s && !fresh)) return
  draft.value = s
    ? { name: s.name, area: s.area, minMag: s.minMag, maxDepth: s.maxDepth ?? undefined, on: s.on, hooks: s.hooks.map(h => ({ id: h.id, template: h.template })) }
    : { name: '', area: null, minMag: 4, maxDepth: undefined, on: true, hooks: [newHook()] }
  clean.value = JSON.stringify(draft.value)
}
onMounted(() => { if (unlocked.value && !overview.value) load() })
watch(overview, () => { if (!draft.value) begin() }, { immediate: true })
showArea(() => draft.value?.area ?? null)

const dirty = computed(() => draft.value !== null && JSON.stringify(draft.value) !== clean.value)
watch(dirty, (now) => { if (now) done.value = null })
watch(event, () => { if (done.value?.on === 'test') done.value = null })
onBeforeRouteLeave(() => !dirty.value || !unlocked.value || confirm('Discard changes?'))

/** What still has to be filled in, said before the API has to refuse it. */
const missing = computed(() => {
  const d = draft.value
  if (!d) return ''
  if (!d.name.trim()) return 'Name required'
  if (!d.area) return 'Area required'
  const without = d.hooks.findIndex(h => h.address !== undefined && !/^https:\/\//i.test(h.address))
  return without < 0 ? '' : `Webhook ${without + 1}: https:// address required`
})

async function store() {
  const d = draft.value!
  done.value = null
  doing.value = 'save'
  const ok = await save(id, { ...d, area: d.area! })
  doing.value = null
  if (!ok) return
  begin()
  done.value = { on: 'save', text: 'Saved' }
  if (!fresh) return
  justSaved.value = id
  navigateTo(`/watchdog/${id}`, { replace: true })
}
async function tryIt() {
  done.value = null
  doing.value = 'test'
  const tried = event.value
  const ok = await test(id, tried)
  doing.value = null
  if (!ok) return
  const { length } = stored.value!.hooks
  const failed = stored.value!.hooks.filter(h => !h.last?.ok).length
  done.value = { on: 'test', text: failed ? `${failed} of ${length} failed` : `${tried === 'tsunami' ? 'Tsunami' : 'Quake'} test sent`, failed: failed > 0 }
}
async function drop() {
  if (!confirm(`Delete “${stored.value!.name}”?`) || !await remove(id)) return
  clean.value = JSON.stringify(draft.value)
  navigateTo('/watchdog')
}
function addHook() {
  draft.value!.hooks.push(newHook())
  open.value = draft.value!.hooks.length - 1
}
function dropHook() {
  draft.value!.hooks.splice(open.value, 1)
  open.value = Math.max(0, open.value - 1)
}
useHead({ title: 'Watchdog', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
</script>

<template>
  <SidePanel wide back="/watchdog" :class="drawing && 'stacked:hidden'">
    <div class="px-5 pb-6 pt-3 lg:px-6">
      <header class="mb-3 flex items-center gap-1">
        <BackLink />
        <h1 class="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight">{{ fresh ? 'New alert' : stored?.name ?? 'Alert' }}</h1>
        <label v-if="draft" class="flex h-11 items-center gap-2 text-[13px] font-medium"><input v-model="draft.on" type="checkbox" class="size-5 accent-(--ok)">On</label>
      </header>

      <KeyGate v-if="!unlocked" />
      <p v-else-if="overview && !draft" class="t-body">Alert not found</p>
      <p v-else-if="!draft" class="t-caption" role="status">{{ problem || 'Loading…' }}</p>

      <form v-else class="space-y-6" @submit.prevent="store">
        <div>
          <label class="eyebrow mb-1.5 block" for="watch-name">Name</label>
          <input id="watch-name" v-model="draft.name" maxlength="60" autocomplete="off" placeholder="Home" class="h-11 w-full rounded-full border border-border bg-transparent px-4 text-base outline-none focus:border-ring lg:h-9 lg:text-sm">
        </div>

        <div>
          <AreaPicker v-model:area="draft.area" v-model:min-mag="draft.minMag" v-model:drawing="drawing" :note="early"><DepthSlider v-model="draft.maxDepth" /></AreaPicker>
          <p class="t-caption mt-2" role="status">{{ !draft.area ? 'No area selected' : draft.area.kind === 'near' ? `Within ${NEAR_KM} km of ${draft.area.lat}, ${draft.area.lon}` : 'Inside the box on the map' }}</p>
        </div>

        <section aria-labelledby="hooks-title">
          <h2 id="hooks-title" class="mb-2 text-base font-semibold tracking-tight">Webhooks</h2>
          <div class="mb-4 flex items-center gap-1.5">
            <button
              v-for="(hook, i) in draft.hooks" :key="hook.id" type="button" :aria-pressed="open === i"
              class="h-11 rounded-full border border-border px-4 text-[13px] font-medium transition-colors aria-pressed:bg-foreground aria-pressed:text-background lg:h-9" @click="open = i"
            >{{ i + 1 }}</button>
            <Button v-if="draft.hooks.length < MAX_HOOKS" variant="outline" @click="addHook"><Plus />Add</Button>
            <Tip v-if="draft.hooks.length > 1" text="Remove webhook"><Button variant="ghost" size="icon" class="ml-auto" @click="dropHook"><Trash2 /></Button></Tip>
          </div>
          <HookEditor
            v-if="overview" :key="draft.hooks[open]!.id" v-model:address="draft.hooks[open]!.address" v-model:template="draft.hooks[open]!.template" v-model:event="event"
            :overview="overview" :name="draft.name" :stored="stored?.hooks.find(h => h.id === draft!.hooks[open]!.id)"
          />
        </section>

        <footer class="sticky bottom-0 z-20 -mx-5 space-y-2 border-t border-border bg-card px-5 py-3 lg:-mx-6 lg:px-6">
          <p v-if="problem" class="text-[13px] text-hot" role="alert">{{ problem }}</p>
          <p v-else-if="dirty && missing" class="t-caption">{{ missing }}</p>
          <div class="flex gap-2">
            <Button type="submit" class="flex-1" :disabled="busy || !dirty || Boolean(missing)"><template v-if="done?.on === 'save'"><Check />Saved</template><template v-else>{{ doing === 'save' ? 'Saving…' : 'Save' }}</template></Button>
            <template v-if="stored">
              <Button variant="outline" :disabled="busy || dirty" @click="tryIt">
                <!-- the usual words stay underneath, to hold the width -->
                <span class="grid text-center *:col-start-1 *:row-start-1">
                  <span :class="(doing === 'test' || done?.on === 'test') && 'invisible'">Send a {{ event }} test</span>
                  <span v-if="doing === 'test'">Sending…</span>
                  <span v-else-if="done?.on === 'test'" :class="done.failed && 'text-hot'">{{ done.text }}</span>
                </span>
              </Button>
              <Button variant="ghost" :disabled="busy" @click="drop">Delete</Button>
            </template>
          </div>
          <p class="sr-only" role="status">{{ done?.text }}</p>
        </footer>
      </form>
    </div>
  </SidePanel>
</template>
