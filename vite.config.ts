import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
// @ts-ignore plain JS so the config needs no Node type definitions
import { serveModels } from './vite-models.mjs'

export default defineConfig(({ mode }) => ({
  cacheDir: mode === 'desktop' ? 'node_modules/.vite-desktop' : undefined,
  plugins: [svelte(), serveModels()],
  server: {
    watch: { ignored: ['**/src-tauri/**'] },
  },
}))
