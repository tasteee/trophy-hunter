// GENERATED COPY of christmas-0/src/blockout-profiles.ts. Edit the original and run tools/sync-kit.ts.
import type { OpeningProfile, OpeningProfiles } from './fixture-room.ts';

const exterior = 'wall.exterior.6in.v1';
const partition = 'wall.partition.4in.v1';
const glazed = (width: number, height = 192): OpeningProfile => ({ width, height, wall: exterior, kind: 'window' });

export const houseProfiles: OpeningProfiles = {
  'house-entry.v1': { width: 144, height: 336, wall: exterior, kind: 'door' },
  'house-garage.v1': { width: 418, height: 336, wall: exterior, kind: 'passage' },
  'house-rear-slider.v1': { width: 384, height: 320, wall: exterior, kind: 'slider' },
  'house-interior-door.v1': { width: 144, height: 336, wall: partition, kind: 'passage' },
  'house-dining-passage.v1': { width: 240, height: 336, wall: partition, kind: 'passage' },
  'house-living-window.v1': glazed(173),
  'house-bed3-window.v1': glazed(254),
  'house-bath-window.v1': glazed(89, 96),
  'house-bed1-window.v1': glazed(245),
  'house-kitchen-window.v1': glazed(176),
};

export const aceProfiles: OpeningProfiles = {
  'ace-entry.v1': { width: 384, height: 384, wall: exterior, kind: 'slider', frame: 'dark-frame' },
  'ace-display.v1': { width: 360, height: 288, wall: exterior, kind: 'window', frame: 'dark-frame' },
};
