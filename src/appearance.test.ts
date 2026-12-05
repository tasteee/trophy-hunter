import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { applyAppearance, assetZones, normalizeAppearance, resetZone } from './appearance.ts'

const id = '5eadcfd6-ed77-509a-b898-fcee3c70578a'
const hex = (m: unknown) => '#' + (m as { color: Color }).color.getHexString().toUpperCase()

function car(withHood: boolean) {
  const paint = new MeshStandardMaterial({ name: 'paint', color: '#6b6e73', metalness: 0.25, roughness: 0.3 })
  const hoodMat = new MeshStandardMaterial({ name: 'paint_hood', color: '#6b6e73', metalness: 0.25, roughness: 0.3 })
  const glass = new MeshStandardMaterial({ name: 'glass', color: '#080a0c' })
  const root = new Group()
  const body = new Mesh(new BoxGeometry(), [paint, glass]); body.name = 'body'
  root.add(body)
  if (withHood) { const h = new Mesh(new BoxGeometry(), hoodMat); h.name = 'hood'; root.add(h) }
  return { root, paint, glass, body, hood: root.getObjectByName('hood') as Mesh | undefined }
}
const pink = { zones: { 'body-paint': { color: '#ff1493' }, hood: { color: '#FFFFFF' } } }

test('pink body, white hood replaces rather than multiplies; other materials and properties untouched', () => {
  const c = car(true)
  const a = normalizeAppearance(pink, assetZones[id])
  const report = applyAppearance(c.root, id, a)
  assert.deepEqual(report.skipped, [])
  const mats = c.body.material as MeshStandardMaterial[]
  assert.equal(hex(mats[0]), '#FF1493')
  assert.equal(hex((c.hood as Mesh).material), '#FFFFFF')
  assert.equal(mats[0].roughness, 0.3); assert.equal(mats[0].metalness, 0.25)
  assert.equal(mats[1], c.glass)
  assert.equal(hex(c.paint), '#6B6E73', 'cached source material is never mutated')
})

test('hood inherits body paint; reset hood goes back to pink; reset all restores factory', () => {
  const c = car(true)
  applyAppearance(c.root, id, normalizeAppearance({ zones: { 'body-paint': { color: '#FF1493' } } }))
  assert.equal(hex((c.hood as Mesh).material), '#FF1493')
  applyAppearance(c.root, id, normalizeAppearance(pink))
  applyAppearance(c.root, id, resetZone(normalizeAppearance(pink), 'hood'))
  assert.equal(hex((c.hood as Mesh).material), '#FF1493')
  applyAppearance(c.root, id, undefined)
  assert.equal((c.body.material as unknown[])[0], c.paint)
  assert.equal(hex((c.hood as Mesh).material), '#6B6E73')
})

test('two instances sharing materials do not affect each other', () => {
  const shared = car(false)
  const a = shared.root.clone(), b = shared.root.clone()
  applyAppearance(a, id, normalizeAppearance(pink))
  assert.equal(hex(((b.children[0] as Mesh).material as unknown[])[0]), '#6B6E73')
  applyAppearance(b, id, normalizeAppearance({ zones: { 'body-paint': { color: '#00ff00' } } }))
  assert.equal(hex(((a.children[0] as Mesh).material as unknown[])[0]), '#FF1493')
})

test('bad zones and colours are skipped without dropping valid ones; missing hood material only skips hood', () => {
  const a = normalizeAppearance({ zones: { 'body-paint': { color: '#ff1493' }, wing: { color: '#fff' }, hood: { color: 'pink' } } }, assetZones[id])
  assert.deepEqual(a, { zones: { 'body-paint': { color: '#FF1493' } } })
  const c = car(false)
  const report = applyAppearance(c.root, id, normalizeAppearance(pink))
  assert.equal(hex((c.body.material as unknown[])[0]), '#FF1493')
  assert.deepEqual(report.skipped.map((s) => s.zone), ['hood'])
  assert.equal(normalizeAppearance(undefined), undefined)
  assert.equal(normalizeAppearance('x'), undefined)
})

test('the shipped compact sedan GLB exposes body-paint, and shows that hood needs art', async () => {
  const buf = readFileSync(new URL('./assets/models/compact-sedan-silver.glb', import.meta.url))
  const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, '')
  const names = new Set<string>()
  gltf.scene.traverse((o) => { if (o instanceof Mesh) [o.material].flat().forEach((m) => names.add(m.name)) })
  assert.ok(names.has('paint'))
  assert.ok(!names.has('paint_hood'), 'update this test when the art gains a hood material')
  const report = applyAppearance(gltf.scene, id, normalizeAppearance(pink))
  assert.deepEqual(report.applied, ['body-paint'])
  assert.deepEqual(report.skipped.map((s) => s.zone), ['hood'])
})
