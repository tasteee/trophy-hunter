// GENERATED COPY of christmas-0/src/fixture-surfaces.ts. Edit the original and run tools/sync-kit.ts.
import { buildingTicksToWorldMeters } from './building-coordinates.ts';
import type { Solid } from './fixture-room.ts';
import type { StaticBox } from './physics.ts';

type Point = [number, number, number];
type Rect = [number, number, number, number];
type Axis = 0 | 1 | 2;
const axes: Axis[] = [0, 1, 2];

export function fixtureColliders(solids: Solid[], frame?: {
  position(point: Point): Point;
  yaw: number;
}): StaticBox[] {
  return solids.map(({ id, min, max }) => {
    const a = buildingTicksToWorldMeters(min);
    const b = buildingTicksToWorldMeters(max);
    const center: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    return {
      id,
      center: frame ? frame.position(center) : center,
      size: [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])],
      ...(frame && { yaw: frame.yaw }),
    };
  });
}

function subtract(rect: Rect, cover: Rect): Rect[] {
  const [x, y, r, t] = rect;
  const l = Math.max(x, cover[0]);
  const b = Math.max(y, cover[1]);
  const right = Math.min(r, cover[2]);
  const top = Math.min(t, cover[3]);
  if (l >= right || b >= top) return [rect];
  const remaining: Rect[] = [[x, y, l, t], [right, y, r, t], [l, y, right, b], [l, top, right, t]];
  return remaining.filter(([x0, y0, x1, y1]) => x1 > x0 && y1 > y0);
}

export interface Surface {
  owner: string;
  finish: Solid['finishes'][number];
  key: string;
  positions: number[];
  uvs: number[];
}

export function fixtureSurfaces(solids: Solid[], pointToWorld = buildingTicksToWorldMeters,
  renderSolids = solids): Surface[] {
  const surfaces = new Map<string, Surface>();
  for (const solid of renderSolids) {
    for (const axis of axes) {
      const u = axes[(axis + 1) % 3];
      const v = axes[(axis + 2) % 3];
      for (const positive of [false, true]) {
        const plane = positive ? solid.max[axis] : solid.min[axis];
        let visible: Rect[] = [[solid.min[u], solid.min[v], solid.max[u], solid.max[v]]];
        for (const neighbor of solids) {
          if (neighbor === solid || (positive ? neighbor.min[axis] : neighbor.max[axis]) !== plane) continue;
          const cover: Rect = [neighbor.min[u], neighbor.min[v], neighbor.max[u], neighbor.max[v]];
          visible = visible.flatMap(rect => subtract(rect, cover));
        }
        if (visible.length === 0) continue;

        const finish = solid.finishes[axis * 2 + Number(positive)];
        const id = `${solid.owner}:${finish}`;
        const surface = surfaces.get(id) ?? { owner: solid.owner, finish, key: id, positions: [], uvs: [] };
        surfaces.set(id, surface);
        for (const rect of visible) {
          const [l, b, r, t] = rect;
          const corners = [[l, b], [r, b], [r, t], [l, t]];
          surface.key += `|${axis},${positive},${plane},${rect.join(',')}`;
          for (const vertex of positive ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
            const point: Point = [0, 0, 0];
            point[axis] = plane;
            point[u] = corners[vertex][0];
            point[v] = corners[vertex][1];
            surface.positions.push(...pointToWorld(point));
            // Fixed datum and repeat size in ticks keep the finish in place during edits.
            // Vertical faces use height as V, including east/west and north/south walls.
            surface.uvs.push(axis === 1 ? point[v] / 96 : point[u] / 96,
              axis === 1 ? point[u] / 96 : point[v] / 96);
          }
        }
      }
    }
  }
  return [...surfaces.values()];
}
