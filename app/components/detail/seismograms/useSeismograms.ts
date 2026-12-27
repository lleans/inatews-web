/* The recorder kept in step with the page, and each shown station as the reader sees it. */

import type { QuakeDetail } from '~/types/api'
import { useDocumentVisibility, useNow } from '@vueuse/core'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { EARTHSCOPE, nameSources } from '~/composables/useSources'
import { bandName, judge } from '~/lib/seismo/signal'
import { pictureOf } from '~/lib/seismo/waveforms'
import type { Mark } from './draw'
import { BEFORE, createRecorder, type Shown, type Snapshot } from './recorder'
import { processTrace } from './trace'
import { distance, span, verdictWords, type State } from './words'

export type Row = ReturnType<typeof describe>

function describe(shown: Shown, view: Snapshot, raw: boolean) {
  const { station, km, p, s, travel, recording } = shown
  const band = bandName(raw ? null : shown.band)
  const base = { ...station, place: station.name, km, travel, band }
  const marks: Mark[] = view.rolling
    ? []
    : [{ t: view.origin, label: '', dash: [1, 3] }, { t: p, label: 'P', dash: [3, 3] }, { t: s, label: 'S', dash: [7, 3] }]
  if (!recording?.records.length) {
    const none = !station.publicData ? 'No public data' : recording?.status === 'nodata' ? 'No data for this time' : ''
    const failed = recording?.status === 'error'
    return {
      ...base, marks, trace: null, end: 0, note: '', source: none ? undefined : '',
      words: none || (failed ? 'Unavailable' : 'Loading'),
      state: (none ? 'none' : failed ? 'error' : 'loading') as State,
      waiting: failed ? 'Recording unavailable' : recording?.status === 'loading' ? 'Loading…' : 'Queued',
      label: `${station.name}: ${failed ? 'recording unavailable' : 'loading'}`,
    }
  }
  const trace = processTrace(recording.records, shown.band, raw)
  const verdict = view.rolling ? null : judge(trace.filtered, trace.rate, { from: view.origin - BEFORE, p, s, now: view.now })
  const words = verdict ? verdictWords(verdict) : ''
  const gaps = trace.filtered.length - 1
  const wanted = Math.min(view.to, view.now) - view.from
  const covered = trace.filtered.reduce((sum, g) => {
    const end = g.start + (g.samples.length / trace.rate) * 1000
    return sum + Math.max(0, Math.min(end, view.to) - Math.max(g.start, view.from))
  }, 0)
  const note = [
    gaps > 0 ? `${gaps} gap${gaps > 1 ? 's' : ''} in the recording` : '',
    !view.live && !recording.busy && covered < 0.9 * wanted ? 'incomplete' : '',
    recording.error ? 'latest part unavailable' : '',
  ].filter(Boolean).join(' · ')
  return {
    ...base, marks, note, words,
    trace: { segments: trace.shown, rate: trace.rate },
    end: trace.end,
    /** The same recording drawn by EarthScope: this window, as far as there is data, and this filter. It filters before it
        takes an offset off, so with a large one it would show nothing but the jump at the start: then without a filter. */
    source: trace.end > view.from ? pictureOf(station, view.from, Math.min(view.to, trace.end), raw || trace.offset ? null : shown.band) : '',
    state: (verdict?.state ?? 'unknown') as State,
    waiting: '',
    label: `${station.name}, ${distance(km)} away. ${view.rolling ? 'Live recording of the last 10 minutes.' : `P estimated at +${span(travel.p)}, S at +${span(travel.s)}. ${words}.`}`,
  }
}

/** `count` stations at first. `paused` also stops the live requests, as a hidden page does. */
export function useSeismograms(detail: () => Pick<QuakeDetail, 'quake' | 'seismographs'>, count = 4, paused = () => false) {
  const quake = () => detail().quake
  const stations = () => detail().seismographs?.stations ?? []
  const changes = shallowRef(0)
  const raw = ref(false)
  const recorder = createRecorder(quake(), stations(), () => { changes.value += 1 }, count)
  const view = computed(() => {
    void changes.value // the recorder is plain objects; this is what says they moved on
    return recorder.snapshot()
  })
  const rows = computed(() => view.value.shown.map(s => describe(s, view.value, raw.value)))
  const without = computed(() => view.value.without.map(s => describe(s, view.value, raw.value)))
  const loaded = computed(() => view.value.shown.filter(s => s.recording && !s.recording.busy && s.recording.status !== 'idle').length)

  nameSources(() => (rows.value.some(r => r.trace) ? [EARTHSCOPE] : []))

  // the age of the newest data moves on by itself while live
  const clock = useNow({ interval: 1000 })
  const age = (end: number) => `Delay ${span(Math.max(0, (clock.value.getTime() - end) / 1000))}`

  const visibility = useDocumentVisibility()
  watch(() => visibility.value === 'hidden' || paused(), recorder.setHidden, { immediate: true })
  watch(() => [quake().time, quake().lat, quake().lon, quake().depth, quake().mag, stations().map(s => s.code)].join(), () => recorder.update(quake(), stations()))
  recorder.start()
  onScopeDispose(recorder.dispose)

  return { view, rows, without, loaded, raw, age, follow: recorder.follow, showMore: recorder.showMore, retry: recorder.retry }
}
