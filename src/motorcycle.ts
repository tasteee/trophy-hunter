export const metersPerSecondToMph = 2.236936
// The Boulevard M50 has a 1.655 m wheelbase. The GLB axles are 3 authored units apart.
export const motorcycleModelScale = 1.655 / 3

export const parkSpeed = 4 / metersPerSecondToMph

export function speedometerAngle(speed: number) {
  const fraction = Math.min(1, Math.abs(speed) * metersPerSecondToMph / 120)
  return -fraction * 4 * Math.PI / 3
}

const roadSpeedLimit = 100 / metersPerSecondToMph
const boostSpeedLimit = 120 / metersPerSecondToMph
const reverseSpeed = 8 / metersPerSecondToMph
const brakeDeceleration = 15
const coastDeceleration = 2.5

// Speed in mph and acceleration in m/s². The launch stays strong, then the
// curve tapers toward the measured pace of the 805 cc Boulevard M50.
const accelerationCurve = [
  { mph: 0, rate: 7.5 },
  { mph: 30, rate: 5.7 },
  { mph: 60, rate: 2.7 },
  { mph: 85, rate: 0.9 },
  { mph: 100, rate: 0.25 },
]

function roadAcceleration(speed: number) {
  const mph = speed * metersPerSecondToMph
  for (let index = 1; index < accelerationCurve.length; index++) {
    const start = accelerationCurve[index - 1]
    const end = accelerationCurve[index]
    if (mph <= end.mph) {
      const fraction = (mph - start.mph) / (end.mph - start.mph)
      return start.rate + (end.rate - start.rate) * fraction
    }
  }
  return 0
}

export function createMotorcycle(yaw: number) {
  return { speed: 0, yaw, travelYaw: yaw, lean: 0, drift: 0, wheelie: 0 }
}

export function stopMotorcycle(bike: ReturnType<typeof createMotorcycle>) {
  bike.speed = 0
  bike.travelYaw = bike.yaw
  bike.drift = 0
  bike.lean = 0
  bike.wheelie = 0
}

export function updateMotorcycle(
  bike: ReturnType<typeof createMotorcycle>,
  { throttle, steer, braking, boost }: { throttle: number; steer: number; braking: boolean; boost: boolean },
  dt: number,
) {
  const speed = Math.abs(bike.speed)
  // A steered brake application loosens the rear at speed and grip returns progressively.
  const driftTarget = braking && steer !== 0 && bike.speed > 0
    ? Math.min(1, Math.max(0, (bike.speed - 5) / 10)) : 0
  bike.drift += (driftTarget - bike.drift) * (1 - Math.exp(-7 * dt))

  const changingDirection = throttle * bike.speed < 0
  const boosting = boost && throttle > 0 && !braking && !changingDirection
  if (braking || changingDirection || throttle === 0) {
    const deceleration = brakeDeceleration - (braking ? 7 * bike.drift : 0)
    const slowingRate = braking || changingDirection ? deceleration : coastDeceleration
    const remainingSpeed = speed - slowingRate * dt
    bike.speed = remainingSpeed > 0 ? Math.sign(bike.speed) * remainingSpeed : 0
  } else if (throttle < 0) {
    bike.speed = Math.max(-reverseSpeed, bike.speed + throttle * 3.8 * dt)
  } else if (!boosting && bike.speed > roadSpeedLimit) {
    bike.speed = Math.max(roadSpeedLimit, bike.speed - coastDeceleration * dt)
  } else {
    const speedLimit = boosting ? boostSpeedLimit : roadSpeedLimit
    const boostFraction = Math.min(1, bike.speed / boostSpeedLimit)
    const extraAcceleration = boosting ? 6.5 * (1 - 0.9 * boostFraction ** 2) : 0
    bike.speed = Math.min(speedLimit, bike.speed + throttle * (roadAcceleration(bike.speed) + extraAcceleration) * dt)
  }

  // Lift most strongly off the line and settle the front as the bike reaches top speed.
  const wheelieTarget = boosting ? 0.24 * (1 - Math.min(bike.speed / boostSpeedLimit, 1)) : 0
  bike.wheelie += (wheelieTarget - bike.wheelie) * (1 - Math.exp(-9 * dt))

  const steeringSpeed = Math.abs(bike.speed)
  const steeringRate = Math.min(steeringSpeed / 2, 1) * (1.95 / (1 + steeringSpeed * 0.085) + 1.15 * bike.drift)
  const turn = -steer * Math.sign(bike.speed) * steeringRate * dt
  bike.yaw += turn
  const headingError = bike.yaw - bike.travelYaw
  const slipAngle = Math.atan2(Math.sin(headingError), Math.cos(headingError))
  const grip = 13 - 10.5 * bike.drift
  bike.travelYaw += slipAngle * (1 - Math.exp(-grip * dt))
  if (bike.speed === 0) bike.travelYaw = bike.yaw

  const movingLean = Math.min(steeringSpeed / 8, 1) * 0.35
  const slipLean = slipAngle * 0.65 * bike.drift
  const leanTarget = Math.max(-0.68, Math.min(0.68, -steer * movingLean + slipLean))
  bike.lean += (leanTarget - bike.lean) * (1 - Math.exp(-8 * dt))
  return turn
}
