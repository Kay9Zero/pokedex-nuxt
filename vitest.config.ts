import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

const rootPath = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '~': rootPath,
      '~~': rootPath,
    },
  },
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text'],
      include: ['app/**/*.{ts,vue}', 'server/**/*.ts'],
      exclude: ['**/*.test.ts'],
      thresholds: {
        branches: 50,
        functions: 50,
        lines: 50,
        statements: 50,
      },
    },
  },
})
