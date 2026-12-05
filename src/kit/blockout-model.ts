// GENERATED COPY of christmas-0/src/blockout-model.ts. Edit the original and run tools/sync-kit.ts.
import { buildingTicksToWorldMeters, type BuildingTicks } from './building-coordinates.ts';
import { collisionMesh, plainSurface, quad, solidBox, transformTriangles,
  type CameraView, type Point, type Triangle, type WalkFixture } from './fixture-layout.ts';
import { insertSolids, wallPoint, wallSolids, type Finish, type Opening, type OpeningProfiles, type Solid, type Wall } from './fixture-room.ts';
import { fixtureColliders, fixtureSurfaces } from './fixture-surfaces.ts';

export type PlanPoint = readonly [x: number, y: number];

export interface BlockoutSlab {
  id: string;
  profile: 'slab.rect.v1';
  pivot: BuildingTicks;
  quarterTurn: Wall['quarterTurn'];
  width: number;
  depth: number;
  thickness: number;
  finish: { top: Finish; underside: Finish; edge: Finish };
}

export interface BlockoutRoof {
  id: string;
  min: PlanPoint;
  max: PlanPoint;
  eave: number;
  rise: number;
  kind: 'gable-x' | 'gable-y' | 'shed-y';
  /** Omit a shed cap buried against the wall from rendering only. */
  hideRearCap?: boolean;
}

export interface BlockoutRamp {
  id: string;
  min: PlanPoint;
  max: PlanPoint;
  entry: number;
  exit: number;
}

export interface BlockoutSign {
  id: string;
  text: string;
  pivot: BuildingTicks;
  width: number;
  height: number;
  foreground: string;
  background: string;
}

export interface Blockout {
  id: string;
  title: string;
  version: 1;
  walls: Wall[];
  openingProfiles: OpeningProfiles;
  slabs: BlockoutSlab[];
  roofs: BlockoutRoof[];
  parts: Solid[];
  ramps: BlockoutRamp[];
  signs: BlockoutSign[];
  walkStart: BuildingTicks;
  alternateStart: BuildingTicks;
  frontView: [BuildingTicks, BuildingTicks];
  planView: [BuildingTicks, BuildingTicks];
  markings: Solid[];
  stepVisuals: Solid[];
}

type NamedOpening = { id: string; key: string; at: number; sill?: number };

// Locations along an authored plan wall are absolute axis coordinates.
// Store them on the wall using the actual local +X direction.
export function planWall(id: string, from: PlanPoint, to: PlanPoint,
  options: {
    profile?: Wall['profile']; height?: number; outside?: Finish;
    profiles?: OpeningProfiles; openings?: NamedOpening[];
  } = {}): Wall {
  const [x0, y0] = from;
  const [x1, y1] = to;
  if ((x0 === x1) === (y0 === y1)) throw new Error(`Wall ${id} must be a nonempty orthogonal run.`);
  const horizontal = y0 === y1;
  const start = horizontal ? x0 : y0;
  const end = horizontal ? x1 : y1;
  const reversed = end < start;
  const quarterTurn = horizontal ? (reversed ? 2 : 0) : (reversed ? 3 : 1);
  const openings: Opening[] = (options.openings ?? []).map(({ id, key, at, sill = 0 }) => {
    const insert = options.profiles?.[key];
    if (!insert) throw new Error(`Missing opening profile ${key} for ${id}.`);
    return { id, key, x: reversed ? start - at - insert.width : at - start,
      z: sill, width: insert.width, height: insert.height };
  });
  openings.sort((a, b) => a.x - b.x);
  return {
    id, profile: options.profile ?? 'wall.exterior.6in.v1',
    pivot: [x0, y0, 0], quarterTurn, length: Math.abs(end - start),
    height: options.height ?? 384, finish: { inside: 'plaster', outside: options.outside ?? 'gray-siding' },
    openings,
  };
}

export function blockoutSlab(id: string, min: PlanPoint, max: PlanPoint, top: number, topFinish: Finish,
  underside: Finish = 'edge', thickness = 48): BlockoutSlab {
  return {
    id, profile: 'slab.rect.v1', pivot: [...min, top], quarterTurn: 0,
    width: max[0] - min[0], depth: max[1] - min[1], thickness,
    finish: { top: topFinish, underside, edge: topFinish },
  };
}

export function slabSolid(slab: BlockoutSlab): Solid {
  const { id, thickness, width, depth, finish } = slab;
  const [x, y, z] = wallPoint(slab, [0, 0, -thickness]);
  const [u, v, top] = wallPoint(slab, [width, depth, 0]);
  const box = solidBox(id, [Math.min(x, u), Math.min(y, v), z], [Math.max(x, u), Math.max(y, v), top], finish.edge);
  box.finishes[4] = finish.underside;
  box.finishes[5] = finish.top;
  return box;
}

export function blockoutSolids(source: Pick<Blockout, 'walls' | 'slabs' | 'openingProfiles'>) {
  const structure = source.walls.flatMap(wall => wallSolids(wall, source.openingProfiles));
  return {
    structure,
    inserts: source.walls.flatMap(wall => insertSolids(wall, true, source.openingProfiles)),
    slabs: source.slabs.map(slabSolid),
  };
}

function roofFaces(roof: BlockoutRoof, includeRearCap = true): Triangle[] {
  const { min: [x0, y0], max: [x1, y1], eave, rise, kind } = roof;
  if (kind === 'shed-y') {
    const a: Point = [x0, y0, eave], b: Point = [x1, y0, eave];
    const c: Point = [x1, y1, eave + rise], d: Point = [x0, y1, eave + rise];
    const lower = ([x, y, z]: Point): Point => [x, y, z - 12];
    return [...quad(a, b, c, d), ...quad(lower(d), lower(c), lower(b), lower(a)),
      ...quad(b, a, lower(a), lower(b)), ...quad(a, d, lower(d), lower(a)),
      ...(includeRearCap ? quad(d, c, lower(c), lower(d)) : []), ...quad(c, b, lower(b), lower(c))];
  }
  const a: Point = [x0, y0, eave], b: Point = [x1, y0, eave];
  const c: Point = [x1, y1, eave], d: Point = [x0, y1, eave];
  if (kind === 'gable-x') {
    const left: Point = [x0, (y0 + y1) / 2, eave + rise];
    const right: Point = [x1, (y0 + y1) / 2, eave + rise];
    return [...quad(a, b, right, left), ...quad(left, right, c, d), [d, a, left], [b, c, right]];
  }
  const south: Point = [(x0 + x1) / 2, y0, eave + rise];
  const north: Point = [(x0 + x1) / 2, y1, eave + rise];
  return [...quad(a, south, north, d), ...quad(south, b, c, north), [a, b, south], [c, d, north]];
}

function rampFaces({ min: [x0, y0], max: [x1, y1], entry, exit }: BlockoutRamp): Triangle[] {
  return quad([x0, y0, entry], [x1, y0, entry], [x1, y1, exit], [x0, y1, exit]);
}

export function blockoutFixture(source: Blockout, alternate = false, importedDoorId?: string): WalkFixture {
  const { structure, inserts, slabs } = blockoutSolids(source);
  const solids = [...structure, ...inserts, ...slabs, ...source.parts];
  const allVisualSolids = [...solids, ...source.markings, ...source.stepVisuals];
  const renderSolids = importedDoorId === undefined ? allVisualSolids
    : allVisualSolids.filter(({ id }) => !id.startsWith(`${importedDoorId}:`));
  const roofs = source.roofs.map(roof => {
    const triangles = transformTriangles(roofFaces(roof), buildingTicksToWorldMeters);
    const visible = roof.hideRearCap
      ? transformTriangles(roofFaces(roof, false), buildingTicksToWorldMeters)
      : triangles;
    return { id: `roof:${roof.id}`, triangles, visible };
  });
  const ramps = source.ramps.map(ramp => ({ id: ramp.id,
    triangles: transformTriangles(rampFaces(ramp), buildingTicksToWorldMeters) }));
  const [x, y, z] = buildingTicksToWorldMeters(alternate ? source.alternateStart : source.walkStart);
  return {
    boxes: fixtureColliders(solids),
    meshes: [...roofs, ...ramps].map(({ id, triangles }) => collisionMesh(id, triangles)),
    surfaces: [
      ...fixtureSurfaces(allVisualSolids, buildingTicksToWorldMeters, renderSolids),
      ...roofs.map(({ id, visible }) => plainSurface(id, 'roof', visible)),
      ...ramps.filter(({ id }) => id !== 'porch-stair-ramp')
        .map(({ id, triangles }) => plainSurface(id, 'concrete', triangles)),
    ],
    spawn: { x, y, z },
    yaw: 0,
  };
}

export function blockoutView(source: Blockout, mode: 'front' | 'plan'): CameraView {
  const [position, target] = mode === 'front' ? source.frontView : source.planView;
  return { position: buildingTicksToWorldMeters(position), target: buildingTicksToWorldMeters(target) };
}
