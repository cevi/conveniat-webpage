import { initialRegionsOf } from '@/features/payload-cms/payload-cms/utils/hof-regions';

describe('initialRegionsOf', () => {
  it.each([
    ['Region Zürich - Uster', ['region_zuerich']],
    ['Region WS - Seuzach + Wiesendangen Elsau Hegi', ['region_ws']],
    ['Union Romande - Epalinges', ['uc']],
    // as Cevi.DB has it, with a non-breaking space
    ['AGSOLUZG  - Suhr', ['ag_so_lu_zg']],
    ['AGSOLUZG/Ostschweiz  - Horw + Herisau', ['ag_so_lu_zg', 'region_ostschweiz']],
    ['Region Bern - Hilterfingen-Sigriswil + Gsteig-Wilderswil', ['region_bern']],
  ])('reads %s', (name, regions) => {
    expect(initialRegionsOf({ id: '1', name })).toEqual(regions);
  });

  it.each(['Demo Hof für Tests', 'Zürich', 'Region Zürih - Uster', 'Region Zürich/Tessin - Uster'])(
    'names no region for %s',
    (name) => {
      expect(initialRegionsOf({ id: '1', name })).toEqual([]);
    },
  );
});
