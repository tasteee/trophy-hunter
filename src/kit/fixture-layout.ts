// GENERATED COPY of christmas-0/src/fixture-layout.ts. Edit the original and run tools/sync-kit.ts.
import { buildingTicksToWorldMeters, type BuildingTicks } from './building-coordinates.ts';
import type { Finish, Solid } from './fixture-room.ts';
import type { Surface } from './fixture-surfaces.ts';
import type { StaticBox, StaticMesh } from './physics.ts';

export type Point = [number, number, number];
export type Triangle = [Point, Point, Point];
export type CameraView = { position: Point; target: Point };

export interface WalkFixture {
  boxes: StaticBox[];
  meshes: StaticMesh[];
  surfaces: Surface[];
  spawn: { x: number; y: number; z: number };
  yaw: number;
}

export function solidBox(id: string, min: Point, max: Point, finish: Finish): Solid {
  return { id, owner: id, min, max, finishes: [finish, finish, finish, finish, finish, finish] };
}

export function buildingFrame(anchor: BuildingTicks, yawDegrees: number) {
  const [ox, oy, oz] = buildingTicksToWorldMeters(anchor);
  const yaw = yawDegrees * Math.PI / 180;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const position = ([x, y, z]: Point): Point => [ox + x * cos + z * sin, oy + y, oz - x * sin + z * cos];
  return {
    yaw,
    position,
    point(ticks: BuildingTicks): Point {
      return position(buildingTicksToWorldMeters(ticks));
    },
  };
}

export const quad = (a: Point, b: Point, c: Point, d: Point): Triangle[] => [[a, b, c], [a, c, d]];

export function transformTriangles(triangles: Triangle[], point: (ticks: Point) => Point): Triangle[] {
  return triangles.map(([a, b, c]) => [point(a), point(b), point(c)]);
}

export function plainSurface(id: string, finish: Finish, triangles: Triangle[]): Surface {
  return {
    key: id, owner: id, finish,
    positions: triangles.flat(2),
    uvs: Array<number>(triangles.length * 6).fill(0),
  };
}

export function collisionMesh(id: string, triangles: Triangle[]): StaticMesh {
  const vertices: number[] = [];
  const seen = new Map<string, number>();
  const indices = triangles.flatMap(triangle => triangle.map(point => {
    const key = point.join(',');
    const existing = seen.get(key);
    if (existing !== undefined) return existing;
    const index = vertices.length / 3;
    seen.set(key, index);
    vertices.push(...point);
    return index;
  }));
  return { id, vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}
