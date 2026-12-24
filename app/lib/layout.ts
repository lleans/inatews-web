/* Where the panel is: beside the map, or a low sheet under it on a phone held upright.
   The same condition is the `side:` variant in main.css, the sizes are those of SidePanel.vue. */

import { ref, watch } from 'vue'

const SIDE = '(width >= 64rem), (orientation: landscape) and (height < 32rem)'
export const isSideBySide = () => matchMedia(SIDE).matches
const GAP = 16

/** The reader has pulled the phone's sheet down to its smallest. Stays so from page to page. */
export const smallest = ref(false)
watch(smallest, (on) => { if (on) document.documentElement.dataset.sheet = 'min'; else delete document.documentElement.dataset.sheet }, { flush: 'sync' })

/** How much of a phone the sheet covers until it is pulled up: 40%, and never less than the latest quake with its
    tsunami line needs; at its smallest 30%. The same as `--low-sheet` in main.css. */
export const lowSheet = (height: number, min = smallest.value) => (min ? Math.max(height * 0.3, 160) : Math.max(height * 0.4, 208))

/** The part of the map that nothing covers: not the panel, nor the controls above and the key below. */
export function mapPadding(width: number, height: number, wide: boolean) {
  if (!isSideBySide()) return { top: 64, right: 8, bottom: lowSheet(height) + 54, left: 8 }
  return { top: 72, right: Math.min(width / 2, wide ? 560 : 420) + 2 * GAP, bottom: height < 512 ? 56 : 72, left: 16 }
}
