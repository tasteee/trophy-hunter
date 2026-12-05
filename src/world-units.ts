// Map coordinates, collision geometry, and Three.js world dimensions are metres.
export const feetToMeters = (feet: number) => feet * 0.3048
export const inchesToMeters = (inches: number) => feetToMeters(inches / 12)
