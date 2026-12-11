// GENERATED COPY of christmas-0/src/building-authoring.ts. Edit the original and run tools/sync-kit.ts.
import { slabSolid, type BlockoutSlab, type PlanPoint } from './blockout-model.ts';
import { aceProfiles, houseProfiles } from './blockout-profiles.ts';
import { fixtureProfiles, openingMargin, validateWall, wallHalfThickness, wallPoint,
  type Finish, type Opening, type OpeningProfiles, type Solid, type Wall } from './fixture-room.ts';

export interface BuildingDraft {
  version: 1;
  walls: Wall[];
  slabs: BlockoutSlab[];
  /** Loose furniture from the model library. The editor reads and writes it (see prop-edit.ts); the kit ignores it. */
  props?: readonly unknown[];
}

export type Piece = Wall | BlockoutSlab;
export const openingProfiles: OpeningProfiles = { ...fixtureProfiles, ...houseProfiles, ...aceProfiles };
export const wallProfiles = ['wall.exterior.6in.v1', 'wall.partition.4in.v1'] as const;
export const finishColors: Partial<Record<Finish, string>> = {
  siding: '#b49373', 'gray-siding': '#8b989e', sage: '#829478', plaster: '#d7cab4',
  edge: '#756f66', boards: '#a3734b', ceiling: '#c1b8a8', cream: '#e1d5b4',
  concrete: '#a5a6a1', asphalt: '#6f7375', ground: '#787c60', metal: '#b6a58b',
  rust: '#a45f48', roof: '#665f59',
};

export function emptyBuilding(): BuildingDraft {
  return { version: 1, walls: [], slabs: [] };
}

export function isWall(piece: Piece): piece is Wall {
  return 'openings' in piece;
}

function wallVolume(wall: Wall, opening?: Opening): Solid {
  const half = wallHalfThickness(wall.profile);
  const x = opening?.x ?? 0;
  const z = opening?.z ?? 0;
  const a = wallPoint(wall, [x, -half, z]);
  const b = wallPoint(wall, [x + (opening?.width ?? wall.length), half, z + (opening?.height ?? wall.height)]);
  const outside = wall.finish.outside;
  return {
    id: wall.id, owner: wall.id,
    min: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), a[2]],
    max: [Math.max(a[0], b[0]), Math.max(a[1], b[1]), b[2]],
    finishes: [outside, outside, outside, outside, outside, outside],
  };
}

export function pieceVolume(piece: Piece): Solid {
  return isWall(piece) ? wallVolume(piece) : slabSolid(piece);
}

function sharesFace(a: Solid, b: Solid) {
  const gaps = a.min.map((min, axis) => Math.max(min, b.min[axis]) - Math.min(a.max[axis], b.max[axis]));
  return gaps.filter(gap => gap === 0).length === 1 && gaps.every(gap => gap <= 0);
}

function validateConnections(pieces: Piece[]) {
  const bounds = pieces.map(pieceVolume);
  for (const [index, a] of bounds.entries()) {
    for (let j = index + 1; j < bounds.length; j++) {
      const b = bounds[j];
      if (a.min.every((min, axis) => min < b.max[axis] && b.min[axis] < a.max[axis])) {
        throw new Error(`${a.id} and ${b.id} overlap. Snap their faces together or change the dimensions.`);
      }
      if (!sharesFace(a, b)) continue;
      const first = pieces[index];
      const second = pieces[j];
      if (isWall(first) && isWall(second)) {
        const axis = first.quarterTurn % 2;
        const endToEnd = axis === second.quarterTurn % 2 && first.pivot[1 - axis] === second.pivot[1 - axis]
          && (a.max[axis] === b.min[axis] || b.max[axis] === a.min[axis]);
        if (endToEnd && (first.profile !== second.profile || first.quarterTurn !== second.quarterTurn
            || first.height !== second.height || first.pivot[2] !== second.pivot[2])) {
          throw new Error(`${a.id} and ${b.id} need matching thickness, height, floor level and face direction at their end joint.`);
        }
      }
      for (const [piece, neighbor] of [[first, b], [second, a]] as const) {
        if (!isWall(piece)) continue;
        const blocked = piece.openings.find(opening => sharesFace(wallVolume(piece, opening), neighbor)
          // Flush ground slabs support doors at the threshold.
          && neighbor.max[2] > piece.pivot[2]);
        if (blocked) throw new Error(`${neighbor.id} meets opening ${blocked.id} in ${piece.id}. Move the piece or the opening.`);
      }
    }
  }
}

function record(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected a building data object.');
  return data as Record<string, unknown>;
}

function tick(value: unknown, label: string, minimum = -Infinity): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum) {
    throw new Error(`${label} must be ${minimum === 1 ? 'a positive number of' : 'a whole number of'} ticks.`);
  }
}

export function validateBuilding(data: unknown): BuildingDraft {
  const document = record(data);
  if (document.version !== 1 || !Array.isArray(document.walls) || !Array.isArray(document.slabs)) {
    throw new Error('Expected version 1 building data with walls and slabs.');
  }
  if (Object.keys(document).some(key => !['version', 'walls', 'slabs', 'props'].includes(key))) {
    throw new Error('Building files hold walls, slabs and props only. Other decorations belong in the house bundle.');
  }
  const ids = new Set();
  function claimId(value: unknown) {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(value) || ids.has(value)) {
      throw new Error(`Use a unique ID with letters, numbers, hyphens or underscores (${String(value)}).`);
    }
    ids.add(value);
  }
  for (const [collection, wall] of [[document.walls, true], [document.slabs, false]] as const) {
    for (const entry of collection) {
      const piece = record(entry);
      claimId(piece.id);
      if (!Array.isArray(piece.pivot) || piece.pivot.length !== 3
        || ![0, 1, 2, 3].includes(piece.quarterTurn as number)) {
        throw new Error(`${piece.id} needs a three-axis pivot and a quarter turn from 0 to 3.`);
      }
      piece.pivot.forEach((value, axis) => tick(value, `Pivot ${'XYZ'[axis]} of ${piece.id}`));
      const finishes = record(piece.finish);
      for (const slot of wall ? ['inside', 'outside'] : ['top', 'underside', 'edge']) {
        if (typeof finishes[slot] !== 'string' || !Object.hasOwn(finishColors, finishes[slot])) {
          throw new Error(`Unknown ${slot} finish on ${piece.id}.`);
        }
      }
      if (wall) {
        if (!wallProfiles.includes(piece.profile as Wall['profile']) || !Array.isArray(piece.openings)) {
          throw new Error(`Unknown wall profile or missing opening list on ${piece.id}.`);
        }
        for (const aperture of piece.openings) claimId(record(aperture).id);
        validateWall(entry as Wall, openingProfiles);
      } else {
        if (piece.profile !== 'slab.rect.v1') throw new Error(`Unknown slab profile on ${piece.id}.`);
        for (const dimension of ['width', 'depth', 'thickness']) tick(piece[dimension], `${dimension} of ${piece.id}`, 1);
      }
    }
  }
  const draft = data as BuildingDraft;
  const pieces = [...draft.walls, ...draft.slabs];
  for (const piece of pieces) {
    const { min, max } = pieceVolume(piece);
    [...min, ...max].forEach(value => tick(value, `Extent of ${piece.id}`));
  }
  validateConnections(pieces);
  return draft;
}

export function readBuilding(json: string) {
  return validateBuilding(JSON.parse(json));
}

export function applyPiece(document: BuildingDraft, piece: Piece, replacing?: string): BuildingDraft {
  const collection = isWall(piece) ? document.walls : document.slabs;
  const next = replacing
    ? collection.map(current => current.id === replacing ? piece : current)
    : [...collection, piece];
  return validateBuilding({ ...document, [isWall(piece) ? 'walls' : 'slabs']: next });
}

export type OpeningStyle = Pick<Opening, 'hinge' | 'swing'>;

export function applyOpening(wall: Wall, id: string, key: string, x: number, z: number, replacing?: string,
  style?: OpeningStyle): Wall {
  const profile = Object.hasOwn(openingProfiles, key) ? openingProfiles[key] : undefined;
  if (!profile || profile.wall !== wall.profile) {
    throw new Error(`${key} requires ${profile?.wall ?? 'a known opening profile'}.`);
  }
  // A moved or resized door keeps its hinge and swing unless the caller says otherwise.
  const previous = wall.openings.find(current => current.id === replacing);
  // A double door hinges at both outer jambs, so it never carries a hinge side.
  const hinge = profile.kind === 'door' && profile.leaves !== 2 ? (style ? style.hinge : previous?.hinge) : undefined;
  const swing = profile.kind === 'door' ? (style ? style.swing : previous?.swing) : undefined;
  const opening: Opening = { id, key, x, z, width: profile.width, height: profile.height,
    ...(hinge === 'left' ? { hinge } : {}), ...(swing === 'in' ? { swing } : {}) };
  const openings = (replacing
    ? wall.openings.map(current => current.id === replacing ? opening : current)
    : [...wall.openings, opening]).sort((a, b) => a.x - b.x || a.z - b.z);
  const next = { ...wall, openings };
  validateWall(next, openingProfiles);
  return next;
}

/** First clear position for a new opening: centred if it fits, then outward in 1 in steps. */
export function findOpeningSlot(wall: Wall, key: string, id = 'new-opening') {
  const profile = openingProfiles[key];
  if (!profile || profile.wall !== wall.profile) return undefined;
  const sill = profile.sill ?? 144;
  const z = profile.kind === 'window' ? Math.max(openingMargin, Math.min(sill, wall.height - openingMargin - profile.height)) : 0;
  const middle = Math.round((wall.length - profile.width) / 2 / 4) * 4;
  for (let step = 0; step <= wall.length; step += 4) {
    for (const x of step ? [middle - step, middle + step] : [middle]) {
      try { applyOpening(wall, id, key, x, z); return { x, z }; } catch { /* occupied or out of range */ }
    }
  }
  return undefined;
}

/** Why a profile cannot go in this wall, or undefined when it fits somewhere. */
export function openingFitProblem(wall: Wall, key: string, id?: string) {
  const profile = openingProfiles[key];
  if (!profile) return 'Unknown insert.';
  if (profile.wall !== wall.profile) {
    return `Needs an ${profile.wall.includes('partition') ? 'partition (4 in)' : 'exterior (6 in)'} wall.`;
  }
  const needed = profile.width + 2 * openingMargin;
  if (needed > wall.length) return `Too wide for this wall. Needs ${needed / 4} in, wall is ${wall.length / 4} in.`;
  const tall = profile.height + openingMargin * (profile.kind === 'window' ? 2 : 1);
  if (tall > wall.height) return `Too tall for this wall. Needs ${tall / 4} in, wall is ${wall.height / 4} in.`;
  return findOpeningSlot(wall, key, id) ? undefined : 'No clear space left on this wall.';
}

export function snapPlan(point: PlanPoint, pieces: Piece[], grid: number, radius: number) {
  const [x, y] = point;
  const onGrid = (value: number) => Math.round(value / grid) * grid || 0;
  let snapped: PlanPoint = [onGrid(x), onGrid(y)];
  let distance = radius;
  let bestAnchor = false;
  let target = `Grid · ${grid / 4} in`;
  for (const piece of pieces) {
    const { min, max } = pieceVolume(piece);
    const alongX = Math.min(max[0], Math.max(min[0], onGrid(x)));
    const alongY = Math.min(max[1], Math.max(min[1], onGrid(y)));
    const anchors: PlanPoint[] = [[min[0], min[1]], [min[0], max[1]], [max[0], min[1]], [max[0], max[1]]];
    if (isWall(piece)) {
      const end = wallPoint(piece, [piece.length, 0, 0]);
      anchors.unshift([piece.pivot[0], piece.pivot[1]], [end[0], end[1]]);
    }
    const faces: PlanPoint[] = [[min[0], alongY], [max[0], alongY], [alongX, min[1]], [alongX, max[1]]];
    for (const [candidates, isAnchor] of [[anchors, true], [faces, false]] as const) {
      for (const candidate of candidates) {
        const gap = Math.hypot(candidate[0] - x, candidate[1] - y);
        const preferred = isAnchor && gap <= radius / 2;
        if (gap > radius || (bestAnchor && !preferred)
          || (preferred === bestAnchor && gap >= distance)) continue;
        snapped = candidate;
        distance = gap;
        target = piece.id;
        bestAnchor = preferred;
      }
    }
  }
  return { point: snapped, target };
}
