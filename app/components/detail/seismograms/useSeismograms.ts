/* The recorder kept in step with the page, and each shown station as the reader sees it. */

import type { Quake } from '~/types/api'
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
  const base = { code: station.code, place: station.place, net: station.net, lat: station.lat, lon: station.lon, km, travel, band }
  const marks: Mark[] = view.rolling
    ? []
    : [{ t: view.origin, label: '', dash: [1, 3] }, { t: p, label: 'P', dash: [3, 3] }, { t: s, label: 'S', dash: [7, 3] }]
  if (!recording?.records.length) {
    const failed = recording?.status === 'error'
    return {
      ...base, marks, trace: null, end: 0, note: '', source: '',
      words: failed ? 'Could not be loaded' : 'Still loading',
      state: (failed ? 'error' : 'loading') as State,
      waiting: failed ? 'Did not load.' : recording?.status === 'loading' ? 'Loading…' : 'Waiting its turn…',
      label: `${station.place}: no recording yet.`,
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
    !view.live && !recording.busy && covered < 0.9 * wanted ? 'part is missing' : '',
    recording.error ? 'the latest part did not load' : '',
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
    label: `${station.place}, ${distance(km)} away. ${view.rolling ? 'Live recording of the last 10 minutes.' : `P expected ${span(travel.p)} and S ${span(travel.s)} after the origin time, our estimate. ${words}.`}`,
  }
}

/** `count` stations at first. `paused` also stops the live requests, as a hidden page does. */
export function useSeismograms(quake: () => Quake, count = 4, paused = () => false) {
  const changes = shallowRef(0)
  const raw = ref(false)
  const recorder = createRecorder(quake(), () => { changes.value += 1 }, count)
  const view = computed(() => {
    void changes.value // the recorder is plain objects; this is what says they moved on
    return recorder.snapshot()
  })
  const rows = computed(() => view.value.shown.map(s => describe(s, view.value, raw.value)))
  const loaded = computed(() => view.value.shown.filter(s => s.recording && !s.recording.busy && s.recording.status !== 'idle').length)

  nameSources(() => (rows.value.some(r => r.trace) ? [EARTHSCOPE] : []))

  // the age of the newest data moves on by itself while live
  const clock = useNow({ interval: 1000 })
  const age = (end: number) => `Newest data is ${span(Math.max(0, (clock.value.getTime() - end) / 1000))} old`

  const visibility = useDocumentVisibility()
  watch(() => visibility.value === 'hidden' || paused(), recorder.setHidden, { immediate: true })
  watch(() => [quake().time, quake().lat, quake().lon, quake().depth, quake().mag].join(), () => recorder.update(quake()))
  recorder.start()
  onScopeDispose(recorder.dispose)

  return { view, rows, loaded, raw, age, follow: recorder.follow, showMore: recorder.showMore, retry: recorder.retry }
}
