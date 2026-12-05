// GENERATED: only the types the kit modules import from christmas-0/src/physics.ts.
export interface StaticBox {
  id: string;
  center: [number, number, number];
  size: [number, number, number];
  yaw?: number;
}

export interface StaticMesh {
  id: string;
  vertices: Float32Array;
  indices: Uint32Array;
}

function yawRotation(yaw = 0) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}

