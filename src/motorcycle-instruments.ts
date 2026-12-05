import { CanvasTexture, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SpotLight, SRGBColorSpace } from 'three'
import type { Object3D } from 'three'
import { speedometerAngle } from './motorcycle'

const headlightPower = 175

export function createMotorcycleInstruments() {
  const light = new SpotLight(0xffedba, headlightPower, 34, 0.31, 0.55, 2)
  light.position.set(0, 0, -0.12)
  light.target.position.set(0, -1.8, -14)

  // The texture's left padding leaves the gauge pin at the needle's pivot.
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 112
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.shadowColor = 'rgba(255, 42, 34, 0.7)'
    ctx.shadowBlur = 12
    ctx.fillStyle = '#ff5a4e'
    ctx.beginPath()
    ctx.moveTo(38, 51)
    ctx.lineTo(219, 52)
    ctx.lineTo(219, 43)
    ctx.lineTo(292, 56)
    ctx.lineTo(219, 69)
    ctx.lineTo(219, 60)
    ctx.lineTo(38, 61)
    ctx.closePath()
    ctx.fill()
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  const geometry = new PlaneGeometry(0.176, 0.0616)
  const material = new MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, toneMapped: false,
  })
  const arrow = new Mesh(geometry, material)
  const zeroAngle = -5 * Math.PI / 6
  const offset = (160 - 38) / 320 * 0.176
  arrow.position.set(Math.cos(zeroAngle) * offset, Math.sin(zeroAngle) * offset, 0.008)
  arrow.rotation.z = zeroAngle

  let needle: Object3D | undefined
  let lens: MeshStandardMaterial | undefined
  let lampOn = true

  function updateLamp() {
    light.intensity = lampOn ? headlightPower : 0
    if (lens) lens.emissiveIntensity = lampOn ? 3.2 : 0
  }

  return {
    attach(model: Object3D) {
      needle = model.getObjectByName('Motorcycle_SpeedoNeedle')
      const housing = model.getObjectByName('Motorcycle_Headlight')
      const oldNeedles: Mesh[] = []
      needle?.traverse((part) => {
        if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.material.name === 'M50_needle_red') {
          oldNeedles.push(part)
          part.visible = false
        }
      })
      needle?.add(arrow)
      housing?.traverse((part) => {
        if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.material.name === 'M50_lens') {
          lens = part.material
        }
      })
      const lensIntensity = lens?.emissiveIntensity
      housing?.add(light, light.target)
      updateLamp()
      return () => {
        needle?.remove(arrow)
        oldNeedles.forEach((part) => part.visible = true)
        housing?.remove(light, light.target)
        if (lens && lensIntensity !== undefined) lens.emissiveIntensity = lensIntensity
        needle = undefined
        lens = undefined
      }
    },
    setSpeed(speed: number) {
      if (needle) needle.rotation.z = speedometerAngle(speed)
    },
    toggleHeadlight() {
      lampOn = !lampOn
      updateLamp()
    },
    dispose() {
      light.dispose()
      material.dispose()
      geometry.dispose()
      texture.dispose()
    },
  }
}
