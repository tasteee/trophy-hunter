import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { characterJoint, createCharacterLoader } from './character-models'

const santaForms = ['santa-rigged', 'santa-stage1', 'santa-stage2', 'santa-mega']
export const reindeerCount = 9
export const rudolphIndex = reindeerCount - 1

export function createSantaModels() {
  const loader = createCharacterLoader()
  const root = new Group()
  root.name = 'Santa and his reindeer'
  const team = new Group()
  root.add(team)
  const box = new BoxGeometry()
  const red = new MeshStandardMaterial({ color: '#a92226' })
  const gold = new MeshStandardMaterial({ color: '#d7a64e', metalness: 0.35 })
  const hide = new MeshStandardMaterial({ color: '#805036' })
  const dark = new MeshStandardMaterial({ color: '#362625' })
  const fur = new MeshStandardMaterial({ color: '#eee5d6' })
  const skin = new MeshStandardMaterial({ color: '#e0a081' })
  const lantern = new MeshBasicMaterial({ color: '#ffe398', fog: false })
  const nose = new MeshBasicMaterial({ color: '#ff4339', fog: false })

  function part(parent: Group, material: MeshStandardMaterial | MeshBasicMaterial,
    x: number, y: number, z: number, width: number, height: number, length: number) {
    const mesh = new Mesh(box, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(width, height, length)
    parent.add(mesh)
    return mesh
  }

  const sleigh = new Group()
  sleigh.position.z = -3.6
  team.add(sleigh)
  part(sleigh, red, 0, 0.47, 0, 1.48, 0.34, 2.45)
  part(sleigh, red, 0, 0.9, -1.06, 1.48, 0.84, 0.24)
  part(sleigh, dark, 0, 0.68, 0.12, 1.25, 0.2, 0.53)
  part(sleigh, hide, 0, 0.86, -0.63, 0.88, 0.78, 0.7)
  const reins: Mesh[] = []
  for (const side of [-1, 1]) {
    part(sleigh, red, side * 0.7, 0.74, 0, 0.13, 0.54, 2.4)
    part(sleigh, gold, side * 0.71, 1.02, 0, 0.1, 0.07, 2.45)
    part(sleigh, gold, side * 0.63, 0.065, -0.03, 0.1, 0.13, 2.74)
    part(sleigh, gold, side * 0.63, 0.2, 1.36, 0.1, 0.12, 0.43).rotation.x = -0.58
    part(sleigh, lantern, side * 0.78, 0.86, 1.06, 0.16, 0.23, 0.16)
    reins.push(part(team, gold, side * 0.5, 0.69, 0.57, 0.035, 0.035, 6.24))
  }

  const reindeer = Array.from({ length: reindeerCount }, (_, index) => {
    const animal = new Group()
    const fallback = new Group()
    animal.add(fallback)
    const row = Math.floor(index / 2)
    const rudolph = index === rudolphIndex
    // Models fly along +Z. From behind the team, -X is the right-hand side.
    animal.position.set(index % 2 === 0 ? -0.53 : 0.53, 0, -1.82 + row * 1.42)
    animal.name = rudolph ? 'Rudolph' : `Reindeer ${index + 1}`
    team.add(animal)
    part(fallback, hide, 0, 0.68, 0, 0.42, 0.46, 0.77)
    part(fallback, fur, 0, 0.73, -0.39, 0.19, 0.15, 0.18).rotation.x = -0.5
    part(fallback, hide, 0, 0.88, 0.28, 0.26, 0.55, 0.3).rotation.x = 0.37
    part(fallback, hide, 0, 1.15, 0.42, 0.3, 0.27, 0.4)
    part(fallback, rudolph ? nose : dark, 0, 1.12, 0.63, 0.15, 0.14, 0.12)
    part(fallback, red, 0, 0.9, 0.29, 0.29, 0.11, 0.32)
    for (const side of [-1, 1]) {
      part(fallback, dark, side * 0.16, 1.44, 0.33, 0.055, 0.42, 0.065).rotation.z = -side * 0.28
      part(fallback, dark, side * 0.23, 1.49, 0.31, 0.19, 0.055, 0.06).rotation.z = side * 0.48
    }
    const legs = [-0.26, 0.26].flatMap((z) => [-0.15, 0.15].map((x) => {
      const leg = new Group()
      leg.position.set(x, 0.56, z)
      fallback.add(leg)
      part(leg, hide, 0, -0.23, 0, 0.105, 0.47, 0.1)
      part(leg, dark, 0, -0.5, 0.015, 0.13, 0.12, 0.16)
      return leg
    }))
    return { animal, fallback, legs, rigLegs: [] as ReturnType<typeof characterJoint>[] }
  })

  function fitReindeer(source: Group, index: number) {
    const actor = reindeer[index]
    const model = source.clone(true)
    model.scale.setScalar(index === rudolphIndex ? 0.60 : 0.49)
    model.rotation.y = Math.PI
    actor.rigLegs = ['LegFL', 'LegFR', 'LegBL', 'LegBR'].map((name) => characterJoint(model, name))
    actor.animal.add(model)
    actor.fallback.visible = false
  }
  loader.load('reindeer-hd3-rigged', (scene) => {
    for (let index = 0; index < rudolphIndex; index++) fitReindeer(scene, index)
  })
  loader.load('reindeer-boss-rigged', (scene) => fitReindeer(scene, rudolphIndex))

  const santa = new Group()
  team.add(santa)
  part(santa, red, 0, 1.04, 0, 0.64, 0.72, 0.48)
  part(santa, fur, 0, 0.73, 0, 0.66, 0.12, 0.51)
  part(santa, dark, 0, 0.98, 0, 0.66, 0.13, 0.51)
  part(santa, gold, 0, 0.98, 0.26, 0.22, 0.14, 0.045)
  part(santa, skin, 0, 1.55, 0.03, 0.42, 0.39, 0.4)
  part(santa, fur, 0, 1.42, 0.22, 0.41, 0.28, 0.15)
  part(santa, fur, 0, 1.74, 0.03, 0.48, 0.115, 0.45)
  part(santa, red, 0, 1.9, 0.01, 0.34, 0.27, 0.34).rotation.z = 0.22
  part(santa, fur, -0.11, 2.045, 0.01, 0.15, 0.15, 0.15)
  const sack = part(santa, hide, 0, 1.13, -0.34, 0.5, 0.65, 0.35)
  const boots = [-1, 1].map((side) => {
    part(santa, red, side * 0.39, 1.04, 0.02, 0.19, 0.5, 0.23).rotation.z = side * 0.17
    const leg = new Group()
    leg.position.set(side * 0.18, 0.68, 0)
    santa.add(leg)
    part(leg, red, 0, -0.23, 0, 0.23, 0.48, 0.25)
    part(leg, dark, 0, -0.56, 0.06, 0.24, 0.24, 0.37)
    return leg
  })
  const santaFallback = new Group()
  for (const child of [...santa.children]) {
    if (child !== sack) santaFallback.add(child)
  }
  santa.add(santaFallback)
  const forms: ({ model: Group, legs: ReturnType<typeof characterJoint>[], arms: ReturnType<typeof characterJoint>[] } | undefined)[] = []
  let activeForm = 0
  santaForms.forEach((name, index) => loader.load(name, (model) => {
    model.name = name
    model.scale.setScalar(index === 3 ? 0.94 : 0.68)
    model.rotation.y = Math.PI
    forms[index] = {
      model, legs: ['LegL', 'LegR'].map((joint) => characterJoint(model, joint)),
      arms: ['ArmL', 'ArmR'].map((joint) => characterJoint(model, joint)),
    }
    model.visible = activeForm === index
    santa.add(model)
    if (model.visible) santaFallback.visible = false
  }))

  return {
    root, team, santa, sack,
    reindeer: reindeer.map(({ animal }) => animal),
    setLosses(defeated: ReadonlySet<number>) {
      activeForm = Math.min(3, Math.floor(defeated.size / 3))
      santaFallback.visible = !forms[activeForm]
      forms.forEach((form, index) => { if (form) form.model.visible = index === activeForm })
      reindeer.forEach(({ animal }, index) => { animal.visible = !defeated.has(index) })
      reins.forEach((rein) => {
        const lead = reindeer.filter(({ animal }) => animal.visible && Math.sign(animal.position.x) === Math.sign(rein.position.x)).at(-1)
        const tongue = -2.55
        rein.visible = Boolean(lead)
        if (lead) {
          const end = lead.animal.position.z
          rein.position.z = (end + tongue) / 2
          rein.scale.z = end - tongue
        }
      })
    },
    animateSanta(leftLeg: number, rightLeg: number, stride = 0) {
      boots[0].rotation.x = leftLeg
      boots[1].rotation.x = rightLeg
      const form = forms[activeForm]
      if (form?.legs[0]) form.legs[0].rotation.x = -leftLeg
      if (form?.legs[1]) form.legs[1].rotation.x = -rightLeg
      if (form?.arms[0]) form.arms[0].rotation.x = -stride * 0.6
      if (form?.arms[1]) form.arms[1].rotation.x = stride * 0.6
    },
    animateTeam(time: number, airborne: boolean) {
      reindeer.forEach(({ animal, legs, rigLegs }, index) => {
        if (!animal.visible) return
        const stride = time * 12 + index * 0.68
        animal.position.y = airborne ? 0.24 + Math.sin(stride) * 0.13 : 0
        legs.forEach((leg, legIndex) => {
          const angle = airborne ? Math.cos(stride) * (legIndex === 0 || legIndex === 3 ? 0.72 : -0.72) : 0
          leg.rotation.x = angle
          const rigLeg = rigLegs[legIndex]
          if (rigLeg) rigLeg.rotation.x = -angle
        })
      })
    },
    dispose() {
      loader.dispose()
      box.dispose()
      for (const material of [red, gold, hide, dark, fur, skin, lantern, nose]) material.dispose()
    },
  }
}
