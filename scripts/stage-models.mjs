// Copies the GLBs and textures the web build needs from the sibling model library (../models, or MODELS_DIR)
// into ./models, so CI can build the GitHub Pages site without the library. Run after changing which models
// the game uses: `npm run models:stage`, then commit models/.
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { execSync } from 'node:child_process'

execSync('npx vite build --outDir .stage-dist', { stdio: 'inherit', env: { ...process.env, MODELS_DIR: process.env.MODELS_DIR ?? '../models' } })
for (const entry of ['models']) {
  if (!existsSync(`.stage-dist/${entry}`)) throw new Error('build produced no models')
}
mkdirSync('models', { recursive: true })
cpSync('.stage-dist/models', 'models', { recursive: true })
rmSync('.stage-dist', { recursive: true, force: true })
console.log('Staged models into ./models')
