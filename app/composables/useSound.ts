/* Warning tones, made in the browser. Browsers stay silent until the reader has tapped the page,
   so a saved "on" starts working at the first tap after a reload. */

import { useLocalStorage } from '@vueuse/core'
import { watch } from 'vue'

type Tone = [frequency: number, start: number, length: number]
const TONES = {
  on: [[660, 0, 0.14]],
  quake: [[660, 0, 0.18], [880, 0.22, 0.3]],
  area: [[880, 0, 0.22], [660, 0.28, 0.22], [880, 0.56, 0.45], [880, 1.3, 0.22], [660, 1.58, 0.22], [880, 1.86, 0.45]],
  tsunami: Array.from({ length: 8 }, (_, i): Tone => [i % 2 ? 620 : 980, i * 0.4, 0.38]),
} satisfies Record<string, Tone[]>

const enabled = useLocalStorage('quakes:sound', false)
let audio: AudioContext | null = null

function unlock() {
  if (!enabled.value) return
  audio ??= new AudioContext()
  audio.resume()
}

function play(kind: keyof typeof TONES) {
  if (!enabled.value || !audio) return
  for (const [frequency, start, length] of TONES[kind]) {
    const at = audio.currentTime + start
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.type = 'triangle'
    tone.frequency.value = frequency
    volume.gain.setValueAtTime(0.0001, at)
    volume.gain.exponentialRampToValueAtTime(0.3, at + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + length)
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + length)
  }
}

/** Call once, from app.vue. */
export function startSound() {
  window.addEventListener('pointerdown', unlock, { capture: true })
  window.addEventListener('keydown', unlock, { capture: true })
  watch(enabled, (on) => {
    unlock()
    if (on) play('on')
  })
}

export const useSound = () => ({ enabled, play })
