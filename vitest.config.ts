import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '~': path('./app'), '#components': path('./test/stubs/components.ts') } },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
})
