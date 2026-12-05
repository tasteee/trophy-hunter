import type { Vector3Tuple } from 'three'
import { MathUtils } from 'three'
import { centralHousePoint as house } from './central-avenue-house'

export type MemoryShot = {
  seconds: number
  from: Vector3Tuple
  to?: Vector3Tuple
  focus: Vector3Tuple
  fov: number
  subtitle: string
  doorAngle?: (seconds: number) => number
}

export const memoryDoorHinge = house(16.14, 0.02, 9.895)
const sonicViewHeight = house(0, 1.57, 0)[1]

export const middleBedroomShots: readonly MemoryShot[] = [
  {
    seconds: 5,
    from: house(11.5, 1.65, 21.2),
    to: house(11.45, 1.65, 19.3),
    focus: house(11.25, 1.45, 15.6),
    fov: 52,
    subtitle: 'I was about ten. They took the phone away while I was talking to Mom.',
  },
  {
    seconds: 6,
    from: house(16.95, 1.59, 9.83),
    to: house(18.05, 1.48, 9.73),
    focus: house(23.3, 0.85, 10.1),
    fov: 50,
    subtitle: 'She called the police. After they left, Dad came into the middle bedroom.',
  },
  {
    seconds: 7,
    from: house(22.85, 1.05, 10.49),
    to: house(22.55, 1.05, 10.46),
    focus: house(16.1, 1.65, 10.41),
    fov: 43,
    subtitle: '“Your mom wants to lie? Well, I can tell the truth. She didn’t want your brother, and she don’t want you.”',
    doorAngle: (seconds) => 1.53 * (1 - MathUtils.smoothstep(seconds, 6.35, 6.57)),
  },
  {
    seconds: 6,
    from: house(20.37, 1.21, 10.71),
    to: house(19.8, 1.23, 10.93),
    focus: house(22.98, 0.61, 10.1),
    fov: 43,
    subtitle: 'He slammed the door. I sat there wondering what I’d done wrong, and why he’d said that to me.',
    doorAngle: () => 0,
  },
]

export const frontBedroomShots: readonly MemoryShot[] = [
  {
    seconds: 5,
    from: house(14.69, 1.64, 12.39),
    to: house(15.05, 1.48, 12.72),
    focus: house(17.9, 0.83, 13.77),
    fov: 58,
    subtitle: 'When I was grounded to my bed in the front bedroom, I watched cars come and go at Sonic.',
  },
  {
    seconds: 6,
    from: house(15.7, 1.56, 14.78),
    to: house(15.56, 1.57, 15.14),
    focus: [1377.4, sonicViewHeight, 19],
    fov: 43,
    subtitle: 'Sometimes, on Tuesdays, I listened to Rick Dees’ Top 40.',
  },
  {
    seconds: 6,
    from: house(15.2, 1.05, 13.55),
    to: house(15.8, 1.08, 13.55),
    focus: house(16.13, 1.77, 15.6),
    fov: 50,
    subtitle: 'I remember hearing “Lose Yourself,” “Die Another Day,” and “Jenny from the Block.”',
  },
  {
    seconds: 5,
    from: [1390.5, sonicViewHeight, -23.5],
    to: [1389, sonicViewHeight, -22.7],
    focus: [1377.4, sonicViewHeight, 18],
    fov: 46,
    subtitle: 'The rest of the time I had the window and whatever I could think up.',
  },
]
