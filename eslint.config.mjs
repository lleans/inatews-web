// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  rules: {
    'vue/require-default-prop': 'off', // optional props are typed as optional
    'vue/multi-word-component-names': 'off',
  },
})
