import { quartierHouseOf } from '@/components/quartier/quartier-houses';
import type { MapQuartier } from '@/features/map/types/types';
import {
  areaColorOf,
  homeAreasOf,
  houseOfQuartierplatz,
  leftEdgeOfArea,
  quartierMapLabel,
} from '@/features/map/utils/quartier-areas';

const square = (west: number, south: number): { coordinates: [number, number][] } => ({
  coordinates: [
    [west, south],
    [west + 0.01, south],
    [west + 0.01, south + 0.01],
    [west, south + 0.01],
  ],
});

const greif: MapQuartier = { name: 'Quartier 5 - Greif', number: 5, rufname: 'Greif' };
const kitsune: MapQuartier = { name: 'Quartier 4 - Kitsune', number: 4, rufname: 'Kitsune' };

describe('areaColorOf', () => {
  it('draws a Quartier in the colour of its house, not in the one of the CMS', () => {
    expect(areaColorOf({ color: '#b56aff', quartier: greif })).toBe('#d26b26');
  });

  it('keeps the colour of the CMS for every other area and for a Quartier without a house', () => {
    expect(areaColorOf({ color: 'ff8126' })).toBe('#ff8126');
    expect(areaColorOf({ color: '#b56aff', quartier: { name: 'Quartier 5' } })).toBe('#b56aff');
  });
});

describe('quartierMapLabel', () => {
  it('names a Quartier by number and Rufname, taken from its house while the CMS has none', () => {
    const house = quartierHouseOf({ number: 5 });
    if (house === undefined) throw new Error('Quartier 5 has a house');
    expect(quartierMapLabel(greif, house)).toBe('Q5 Greif');
    expect(quartierMapLabel({ name: 'Quartier 5', number: 5 }, house)).toBe('Q5 Greif');
  });
});

describe('homeAreasOf', () => {
  const areas = [
    { geometry: square(8.3, 46.5), quartier: greif },
    { geometry: square(8.31, 46.5), quartier: kitsune },
    { geometry: square(8.32, 46.5) },
  ];

  it('finds the own Quartier by its number, whatever its name is', () => {
    expect(homeAreasOf(areas, [{ name: 'Quartier 5', number: 5 }])).toEqual([areas[0]]);
  });

  it('finds a Quartier without a number by its name', () => {
    const unnumbered = [{ geometry: square(8.3, 46.5), quartier: { name: 'Quartier Nord' } }];
    expect(homeAreasOf(unnumbered, [{ name: 'Quartier Nord', number: 5 }])).toEqual(unnumbered);
  });

  it('marks every Quartier of somebody with several, and none for a guest', () => {
    expect(homeAreasOf(areas, [{ number: 4 }, { number: 5 }])).toHaveLength(2);
    expect(homeAreasOf(areas, [])).toEqual([]);
  });

  it('does not take an area without a Quartier for one without a name', () => {
    expect(homeAreasOf(areas, [{}])).toEqual([]);
  });
});

describe('houseOfQuartierplatz', () => {
  const areas = [
    { geometry: square(8.3, 46.5), quartier: greif },
    { geometry: square(8.32, 46.5) },
  ];

  it('is the house of the Quartier the flag stands in', () => {
    const flag = { icon: 'Flag', geometry: { coordinates: [8.309, 46.505] } } as const;
    expect(
      houseOfQuartierplatz({ ...flag, geometry: { coordinates: [8.309, 46.505] } }, areas),
    ).toBe(quartierHouseOf({ number: 5 }));
  });

  it('is none for another pin in a Quartier and for a flag elsewhere', () => {
    expect(
      houseOfQuartierplatz({ icon: 'Toilet', geometry: { coordinates: [8.309, 46.505] } }, areas),
    ).toBeUndefined();
    expect(
      houseOfQuartierplatz({ icon: 'Flag', geometry: { coordinates: [8.325, 46.505] } }, areas),
    ).toBeUndefined();
  });
});

describe('leftEdgeOfArea', () => {
  const { coordinates } = square(8.3, 46.5);

  it.each([
    ['north up, the western edge', 0, [8.3, 46.505]],
    ['turned to the east, the northern edge', 90, [8.305, 46.51]],
    ['turned to the south, the eastern edge', 180, [8.31, 46.505]],
    ['turned to the west, the southern edge', -90, [8.305, 46.5]],
  ])('is, %s', (_case, bearing, expected) => {
    const edge = leftEdgeOfArea(coordinates, bearing);
    expect(edge?.[0]).toBeCloseTo(expected[0] ?? 0, 6);
    expect(edge?.[1]).toBeCloseTo(expected[1] ?? 0, 6);
  });
});
