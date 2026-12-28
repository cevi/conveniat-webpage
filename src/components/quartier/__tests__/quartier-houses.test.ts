import { QUARTIER_HOUSES } from '@/components/quartier/quartier-houses';

describe('QUARTIER_HOUSES', () => {
  it.each(Object.values(QUARTIER_HOUSES).map((house) => [house.rufname, house] as const))(
    '%s has the same colour on the map as on its dot',
    (_rufname, house) => {
      expect(house.dotClassName).toBe(`bg-[${house.color}]`);
    },
  );
});
