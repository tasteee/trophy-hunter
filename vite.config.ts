import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
// @ts-ignore plain JS so the config needs no Node type definitions
import { serveModels } from './vite-models.mjs'

export default defineConfig(({ mode }) => ({
  // GitHub Pages serves the game from /<repo>/; the Pages workflow sets VITE_BASE. Dev and Tauri keep '/'.
  base: process.env.VITE_BASE || '/',
  cacheDir: mode === 'desktop' ? 'node_modules/.vite-desktop' : undefined,
  plugins: [svelte(), serveModels()],
  server: {
    watch: { ignored: ['**/src-tauri/**'] },
  },
}))
