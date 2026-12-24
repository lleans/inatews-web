/* The colours the reader chose: their system's, light or dark. */

import { computed } from 'vue'

const THEMES = ['system', 'light', 'dark'] as const
type Choice = typeof THEMES[number]

export function useTheme() {
  const colorMode = useColorMode()
  const theme = computed(() => colorMode.preference as Choice)
  const nextTheme = computed(() => THEMES[(THEMES.indexOf(theme.value) + 1) % THEMES.length]!)
  return { theme, nextTheme, switchTheme: () => { colorMode.preference = nextTheme.value } }
}
