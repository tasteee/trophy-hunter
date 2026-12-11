// GENERATED COPY of christmas-0/src/fixture-room.ts. Edit the original and run tools/sync-kit.ts.
import type { BuildingTicks } from './building-coordinates.ts';

type Turn = 0 | 1 | 2 | 3;
type BoxTicks = [number, number, number];
export type Finish = 'siding' | 'sage' | 'plaster' | 'edge' | 'boards' | 'ceiling' | 'cream'
  | 'concrete' | 'ground' | 'door' | 'frame' | 'dark-frame' | 'glass' | 'roof' | 'tread'
  | 'gray-siding' | 'metal' | 'rust' | 'fence' | 'asphalt' | 'stripe';
type Outside = 'siding' | 'sage';
type Ceiling = 'ceiling' | 'cream';

const exterior = 'wall.exterior.6in.v1';
const partition = 'wall.partition.4in.v1';
const doorKey = 'door.38x84.exterior6.v1';
const windowKey = 'window.36x48.exterior6.v1';
const alternateWindowKey = 'window.36x48.exterior6.dark.v1';
const doubleDoorKey = 'door.76x84.exterior6.v1';
const restaurantWindowKey = 'window.96x60.exterior6.v1';
const displayWindowKey = 'window.96x72.exterior6.v1';

export interface Opening {
  id: string;
  key: string;
  x: number;
  z: number;
  width: number;
  height: number;
  /** Door only, seen from outside. Omitted means the default: hinged on the right, swinging out. */
  hinge?: 'left' | 'right';
  swing?: 'in' | 'out';
}

export interface Wall {
  id: string;
  profile: typeof exterior | typeof partition;
  pivot: BuildingTicks;
  quarterTurn: Turn;
  length: number;
  height: number;
  finish: { inside: Finish; outside: Finish };
  openings: Opening[];
}

export interface OpeningProfile {
  width: number;
  height: number;
  wall: Wall['profile'];
  kind: 'door' | 'window' | 'passage' | 'slider';
  frame?: 'frame' | 'dark-frame';
  /**
   * Doors only. 2 is a double door: one fixed frame with no centre post and two glass leaves, each hinged at its
   * own outer jamb and swinging on its own. Omitted means one leaf.
   */
  leaves?: 1 | 2;
  /** Windows only. The standard sill above the finished floor, in ticks, used when the editor first places one. */
  sill?: number;
  /**
   * Windows only. The pane is fixed glass that blocks movement (storefronts) instead of an open gap. The game
   * treats it as collision only and does not draw it, so the view through the window stays clear.
   */
  solidGlass?: boolean;
}

export type OpeningProfiles = Readonly<Record<string, OpeningProfile>>;
export const fixtureProfiles: OpeningProfiles = {
  [doorKey]: { width: 152, height: 336, wall: exterior, kind: 'door' },
  [windowKey]: { width: 144, height: 192, wall: exterior, kind: 'window' },
  [alternateWindowKey]: { width: 144, height: 192, wall: exterior, kind: 'window', frame: 'dark-frame' },
  // Commercial starter openings. Every head is at 84 in above the finished floor, the same as the doors.
  [doubleDoorKey]: { width: 304, height: 336, wall: exterior, kind: 'door', leaves: 2 },
  [restaurantWindowKey]: { width: 384, height: 240, wall: exterior, kind: 'window', sill: 96, solidGlass: true },
  [displayWindowKey]: { width: 384, height: 288, wall: exterior, kind: 'window', sill: 48, solidGlass: true },
};

interface Slab {
  id: string;
  profile: 'slab.rect.12in.v1';
  pivot: BuildingTicks;
  quarterTurn: 0;
  width: number;
  depth: number;
  thickness: number;
  finish: { top: Finish; underside: Finish; edge: Finish };
}

export interface Room {
  version: 1;
  walls: Wall[];
  slabs: Slab[];
  doorOpen: boolean;
}

export interface Solid {
  id: string;
  owner: string;
  min: BoxTicks;
  max: BoxTicks;
  finishes: [Finish, Finish, Finish, Finish, Finish, Finish];
}

interface Options {
  width: 576 | 624;
  windowX: number;
  outside: Outside;
  ceiling: Ceiling;
  darkFrame: boolean;
  doorOpen: boolean;
}

export const fixtureSpawn = { x: 1.8288, y: 1.25, z: 2.55 };
export const roomSaveKey = 'comanche.fixture-a.v1';
const roomDepth = 576;
const wallHeight = 384;
const slabDepth = 48;
const exteriorThickness = 24;
export const openingMargin = 16;
const margin = openingMargin;
const landingFront = -432;
/** Double-door leaf frame bars: side stiles and top rail 4 in wide, bottom rail 10 in tall. */
const leafStile = 16;
const leafKick = 40;

export function createRoom({
  width = 576, windowX = 240, outside = 'siding', ceiling = 'ceiling',
  darkFrame = false, doorOpen = true,
}: Partial<Options> = {}): Room {
  const wall = (id: string, pivot: BuildingTicks, quarterTurn: Turn, length: number): Wall => ({
    id, profile: exterior, pivot, quarterTurn, length, height: wallHeight,
    finish: { inside: 'plaster', outside: id === 'north' ? outside : 'siding' }, openings: [],
  });
  const north = wall('north', [-24, 588, 0], 0, width + 48);
  north.openings.push({ id: 'north-window', key: darkFrame ? alternateWindowKey : windowKey,
    x: windowX, z: 144, width: 144, height: 192 });
  const south = wall('south', [width + 24, -12, 0], 2, width + 48);
  south.openings.push({ id: 'south-door', key: doorKey, x: width + 24 - 288 - 76,
    z: 0, width: 152, height: 336 });
  const slab = (id: string, top: number, finish: Slab['finish'], front = -24, depth = 624): Slab => ({
    id, profile: 'slab.rect.12in.v1', pivot: [-24, front, top], quarterTurn: 0,
    width: width + 48, depth, thickness: slabDepth, finish,
  });
  const room: Room = {
    version: 1, doorOpen,
    walls: [
      north, south, wall('east', [width + 12, 576, 0], 3, roomDepth),
      wall('west', [-12, 0, 0], 1, roomDepth),
      { ...wall('partition', [width, 440, 0], 2, 160), profile: partition,
        finish: { inside: 'plaster', outside: 'plaster' } },
    ],
    slabs: [
      slab('floor', 0, { top: 'boards', underside: 'edge', edge: 'edge' }),
      slab('ceiling', 432, { top: 'concrete', underside: ceiling, edge: 'edge' }),
      slab('landing', 0, { top: 'concrete', underside: 'edge', edge: 'edge' },
        landingFront, -24 - landingFront),
    ],
  };
  room.walls.forEach(wall => validateWall(wall));
  return room;
}

function getWall(room: Room, id: string) {
  return room.walls.find(wall => wall.id === id)!;
}

function getSlab(room: Room, id: string) {
  return room.slabs.find(slab => slab.id === id)!;
}

export function roomOptions(room: Room): Options {
  const north = getWall(room, 'north');
  return {
    width: getSlab(room, 'floor').width === 624 ? 576 : 624,
    windowX: north.openings[0].x,
    outside: north.finish.outside === 'sage' ? 'sage' : 'siding',
    ceiling: getSlab(room, 'ceiling').finish.underside === 'cream' ? 'cream' : 'ceiling',
    darkFrame: north.openings[0].key === alternateWindowKey,
    doorOpen: room.doorOpen,
  };
}

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, child]) => [key, sorted(child)]));
  }
  return value;
}

// Fixture A has a fixed topology. Check saved pieces against its exact joins and profiles.
export function readRoom(json: string): Room {
  try {
    const value = JSON.parse(json) as Room;
    const expected = createRoom(roomOptions(value));
    for (const kind of ['walls', 'slabs'] as const) {
      const mismatch = expected[kind].find((piece, index) =>
        JSON.stringify(sorted(piece)) !== JSON.stringify(sorted(value[kind][index])));
      if (mismatch) {
        throw new FixtureError(`Saved ${mismatch.id} dimensions, joins or profile do not match Fixture A.`);
      }
    }
    if (JSON.stringify(sorted(value)) !== JSON.stringify(sorted(expected))) {
      throw new FixtureError('Saved version or piece list does not match Fixture A.');
    }
    return expected;
  } catch (cause) {
    const reason = cause instanceof FixtureError ? cause.message : 'Invalid Fixture A save or incompatible joins.';
    throw new Error(reason);
  }
}

class FixtureError extends Error {}

export function wallHalfThickness(profile: Wall['profile']) {
  return profile === exterior ? exteriorThickness / 2 : 8;
}

export function validateWall(wall: Wall, profiles = fixtureProfiles) {
  if (!Number.isSafeInteger(wall.length) || !Number.isSafeInteger(wall.height)
      || wall.length <= 0 || wall.height <= 0) {
    throw new FixtureError(`Invalid wall dimensions for ${wall.id}.`);
  }
  for (const opening of wall.openings) {
    const profile = Object.hasOwn(profiles, opening.key) ? profiles[opening.key] : undefined;
    if (!profile || wall.profile !== profile.wall || opening.width !== profile.width || opening.height !== profile.height) {
      throw new FixtureError(`Insert ${opening.id} is incompatible with ${wall.id}.`);
    }
    if ((opening.hinge !== undefined && opening.hinge !== 'left' && opening.hinge !== 'right')
      || (opening.swing !== undefined && opening.swing !== 'in' && opening.swing !== 'out')) {
      throw new FixtureError(`Opening ${opening.id} has an unknown hinge or swing.`);
    }
    if (opening.hinge !== undefined && profile.leaves === 2) {
      throw new FixtureError(`Double door ${opening.id} hinges at both outer jambs, so it has no hinge side.`);
    }
    if (!Number.isSafeInteger(opening.x) || !Number.isSafeInteger(opening.z)) {
      throw new FixtureError(`Opening ${opening.id} must use whole ticks.`);
    }
    if (opening.x < margin || opening.x + opening.width > wall.length - margin) {
      throw new FixtureError(`Opening ${opening.id} needs a 4-inch margin at each end of ${wall.id}.`);
    }
    if (opening.z + opening.height > wall.height - margin) {
      throw new FixtureError(`Opening ${opening.id} needs a 4-inch margin above it.`);
    }
    if (profile.kind === 'window' ? opening.z < margin : opening.z !== 0) {
      throw new FixtureError(profile.kind === 'window' ? `Window ${opening.id} needs at least 4 inches below its sill.`
        : `Door or passage ${opening.id} must start at the wall base.`);
    }
  }
  for (const [index, a] of wall.openings.entries()) {
    for (const b of wall.openings.slice(index + 1)) {
      const horizontalGap = Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width);
      const verticalGap = Math.max(a.z, b.z) - Math.min(a.z + a.height, b.z + b.height);
      if (horizontalGap < margin && verticalGap < margin) {
        throw new FixtureError(`${a.id} and ${b.id} need 4 inches of solid wall between openings.`);
      }
    }
  }
}

export function wallPoint(wall: Pick<Wall, 'pivot' | 'quarterTurn'>, [x, y, z]: BuildingTicks): BoxTicks {
  const [px, py, pz] = wall.pivot;
  let rx = x;
  let ry = y;
  switch (wall.quarterTurn) {
    case 1: rx = -y; ry = x; break;
    case 2: rx = -x; ry = -y; break;
    case 3: rx = y; ry = -x; break;
  }
  return [px + rx, py + ry, pz + z];
}

const uniform = (finish: Finish): Solid['finishes'] => [finish, finish, finish, finish, finish, finish];

function localBox(wall: Wall, id: string, a: BoxTicks, b: BoxTicks, finishes: Solid['finishes']): Solid {
  const p = wallPoint(wall, a);
  const q = wallPoint(wall, b);
  return {
    id, owner: wall.id,
    min: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.min(p[2], q[2])],
    max: [Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.max(p[2], q[2])],
    finishes,
  };
}

export function wallSolids(wall: Wall, profiles = fixtureProfiles): Solid[] {
  validateWall(wall, profiles);
  const half = wallHalfThickness(wall.profile);
  const xs = [...new Set([0, wall.length, ...wall.openings.flatMap(o => [o.x, o.x + o.width])])]
    .sort((a, b) => a - b);
  const zs = [...new Set([0, wall.height, ...wall.openings.flatMap(o => [o.z, o.z + o.height])])]
    .sort((a, b) => a - b);
  const finishes = uniform('edge');
  const outsideFace = [3, 0, 2, 1][wall.quarterTurn];
  finishes[outsideFace] = wall.finish.outside;
  finishes[outsideFace ^ 1] = wall.finish.inside;
  const solids: Solid[] = [];
  for (const [i, left] of xs.slice(0, -1).entries()) {
    for (const [j, bottom] of zs.slice(0, -1).entries()) {
      if (wall.openings.some(o => left >= o.x && xs[i + 1] <= o.x + o.width
        && bottom >= o.z && zs[j + 1] <= o.z + o.height)) continue;
      solids.push(localBox(wall, `${wall.id}:${i}:${j}`,
        [left, -half, bottom], [xs[i + 1], half, zs[j + 1]], finishes));
    }
  }
  return solids;
}

export function insertSolids(wall: Wall, open: boolean, profiles = fixtureProfiles): Solid[] {
  return wall.openings.flatMap(({ id, key, x, z, width, height, hinge, swing }) => {
    const profile = profiles[key];
    if (profile.kind === 'passage') return [];
    const door = profile.kind === 'door';
    const slider = profile.kind === 'slider';
    const finish = uniform(profile.frame ?? 'frame');
    const end = x + width;
    const top = z + height;
    const clearTop = top - (door ? 16 : 8);
    const left = x + 8;
    const right = end - 8;
    const innerBottom = door || slider ? z : z + 8;
    const box = (part: string, a: BoxTicks, b: BoxTicks, material = finish) =>
      localBox(wall, `${id}:${part}`, a, b, material);
    const solids = [
      box('left', [x, -8, z], [left, 8, top]),
      box('right', [right, -8, z], [end, 8, top]),
      box('head', [left, -8, clearTop], [right, 8, top]),
    ];
    if (door && profile.leaves === 2) {
      // Double door: two leaves meet at the middle of the opening and each turns about its own outer jamb. There is no
      // centre post, so with both open the whole jamb-to-jamb width is clear. Each leaf is a full-size glass envelope
      // (it carries the collision and the hinge) plus drawn frame bars. Open, only the envelopes are emitted.
      const side = swing === 'in' ? -1 : 1;
      const middle = left + Math.floor((right - left) / 2);
      const leaves = [
        { name: 'leaf-a', from: left, to: middle, hingeAt: left, hingeOutside: -4 },
        { name: 'leaf-b', from: middle, to: right, hingeAt: right, hingeOutside: 4 },
      ];
      for (const { name, from, to, hingeAt, hingeOutside } of leaves) {
        if (open) {
          solids.push(box(name, [hingeAt, side * 8, z], [hingeAt + hingeOutside, side * (8 + to - from), clearTop], uniform('glass')));
          continue;
        }
        solids.push(box(name, [from, side * 8, z], [to, side * 12, clearTop], uniform('glass')));
        const bar = (part: string, x0: number, z0: number, x1: number, z1: number) =>
          solids.push(box(`${name}.${part}`, [x0, side * 8, z0], [x1, side * 12, z1]));
        bar('stile-a', from, z, from + leafStile, clearTop);
        bar('stile-b', to - leafStile, z, to, clearTop);
        bar('rail-top', from + leafStile, clearTop - leafStile, to - leafStile, clearTop);
        bar('rail-bottom', from + leafStile, z, to - leafStile, z + leafKick);
      }
    } else if (door) {
      // The leaf rotates about its hinge jamb. Outside is +Y in wall space, so it swings
      // toward +Y by default or toward -Y when it opens inward.
      const side = swing === 'in' ? -1 : 1;
      const leaf = right - left;
      // Seen from outside, the wall's low-X jamb is on the right, so that is the default hinge.
      const hinged = hinge === 'left' ? right : left;
      const hingeOutside = hinge === 'left' ? 4 : -4;
      solids.push(open
        ? box('leaf', [hinged, side * 8, z], [hinged + hingeOutside, side * (8 + leaf), clearTop], uniform('door'))
        : box('leaf', [left, side * 8, z], [right, side * 12, clearTop], uniform('door')));
    } else if (slider) {
      const middle = Math.floor((left + right) / 2);
      solids.push(box('mullion', [middle - 4, -8, z], [middle + 4, 8, clearTop]));
      solids.push(box('glass-fixed', [middle + 4, -1, z], [right, 1, clearTop], uniform('glass')));
      if (!open) solids.push(box('glass-sliding', [left, -1, z], [middle - 4, 1, clearTop], uniform('glass')));
    } else {
      solids.push(box('sill', [left, -8, z], [right, 8, innerBottom]));
      solids.push(box('glass', [left, -1, innerBottom], [right, 1, clearTop], uniform('glass')));
    }
    return solids;
  });
}

export function roomSolids(room: Room): Solid[] {
  const right = getSlab(room, 'floor').pivot[0] + getSlab(room, 'floor').width;
  const ground = (id: string, x0: number, y0: number, x1: number, y1: number): Solid => ({
    id, owner: id, min: [x0, y0, -48], max: [x1, y1, 0], finishes: uniform('ground'),
  });
  return [
    ...room.walls.flatMap(wall => [...wallSolids(wall), ...insertSolids(wall, room.doorOpen)]),
    ...room.slabs.map(({ id, pivot: [x, y, z], width, depth, thickness, finish }): Solid => ({
      id, owner: id, min: [x, y, z - thickness], max: [x + width, y + depth, z],
      finishes: [finish.edge, finish.edge, finish.edge, finish.edge, finish.underside, finish.top],
    })),
    ground('west-ground', -1200, -1024, -24, 1440),
    ground('east-ground', right, -1024, 1440, 1440),
    ground('north-ground', -24, 600, right, 1440),
    ground('south-ground', -24, -1024, right, landingFront),
  ];
}
