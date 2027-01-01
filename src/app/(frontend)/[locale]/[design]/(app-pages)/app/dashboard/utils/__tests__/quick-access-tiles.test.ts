import type { QuickAccessFlags } from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/dashboard/utils/quick-access-tiles';
import {
  isTileAvailable,
  QUICK_ACCESS_TILES,
  tileOf,
} from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/dashboard/utils/quick-access-tiles';
import { QUICK_ACCESS_TILE_IDS } from '@/features/settings/quick-access';

const allOn: QuickAccessFlags = {
  imageUploadEnabled: true,
  materialEnabled: true,
  helperShiftsEnabled: true,
  photoContestEnabled: true,
  wristbandsEnabled: true,
  storyEnabled: true,
};

describe('QUICK_ACCESS_TILES', () => {
  it('has one tile for every id the server stores', () => {
    expect(QUICK_ACCESS_TILES.map((tile) => tile.id)).toEqual([...QUICK_ACCESS_TILE_IDS]);
  });
});

describe('isTileAvailable', () => {
  it('hides tiles that need an account from a guest', () => {
    expect(isTileAvailable(tileOf('qr'), { signedIn: false, flags: allOn })).toBe(false);
    expect(isTileAvailable(tileOf('map'), { signedIn: false, flags: allOn })).toBe(true);
  });

  it('hides a tile whose feature is off', () => {
    const flags = { ...allOn, photoContestEnabled: false };
    expect(isTileAvailable(tileOf('photoContest'), { signedIn: true, flags })).toBe(false);
  });
});
