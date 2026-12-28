import { groupPinsAtSameSpot } from '@/features/map/utils/pins-at-same-spot';

/** a degree of latitude is about 111 km */
const pin = (
  id: string,
  metresNorth: number,
  icon = 'Toilet',
  rank = 3,
): { id: string; icon: string; rank: number; position: [number, number] } => ({
  id,
  icon,
  rank,
  position: [8.3, 46.5 + metresNorth / 111_195],
});

const idsOf = (pins: ReturnType<typeof pin>[]): string[][] =>
  groupPinsAtSameSpot(pins).map((group) => group.map(({ id }) => id));

describe('groupPinsAtSameSpot', () => {
  it('counts the WCs at one spot together, and leaves the next ones alone', () => {
    expect(idsOf([pin('a', 0), pin('b', 17), pin('c', 0), pin('d', 60)])).toEqual([
      ['a', 'b', 'c'],
      ['d'],
    ]);
  });

  it('keeps places of different kinds apart', () => {
    expect(idsOf([pin('wc', 0), pin('water', 0, 'GlassWater')])).toEqual([['wc'], ['water']]);
  });

  it('lets the most important place stand for the others', () => {
    const post = pin('post', 0, 'BriefcaseMedical', 2);
    const centre = pin('centre', 10, 'BriefcaseMedical', 0);
    expect(idsOf([post, centre])).toEqual([['centre', 'post']]);
  });

  it('does not chain a row of places into one spot', () => {
    expect(idsOf([pin('a', 0), pin('b', 15), pin('c', 30)])).toEqual([['a', 'b'], ['c']]);
  });
});
