import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { MapFilterId } from '@/features/map/utils/map-filters';
import {
  availableFiltersOf,
  descriptionTextOf,
  matchesFilter,
  matchesSearch,
  rankPlaces,
} from '@/features/map/utils/map-filters';

type Description = CampMapAnnotationPoint['description'];

const richText = (...paragraphs: string[][]): Description =>
  ({
    root: {
      type: 'root',
      children: paragraphs.map((texts) => ({
        type: 'paragraph',
        children: texts.map((text) => ({ type: 'text', text })),
      })),
    },
  }) as unknown as Description;

const marker = (
  id: string,
  icon: string,
  extra: Partial<CampMapAnnotationPoint> = {},
): CampMapAnnotationPoint =>
  ({
    id,
    title: id,
    icon,
    geometry: { coordinates: [8.3, 46.5] },
    ...extra,
  }) as CampMapAnnotationPoint;

const area = (id: string, icon: string): CampMapAnnotationPolygon =>
  ({
    id,
    title: id,
    icon,
    isInteractive: true,
    geometry: {
      coordinates: [
        [8.3, 46.5],
        [8.31, 46.5],
        [8.31, 46.51],
      ],
    },
  }) as unknown as CampMapAnnotationPolygon;

const nothingStarred = new Set<string>();

describe('descriptionTextOf', () => {
  it('reads a word across its formatting and keeps paragraphs apart', () => {
    const text = descriptionTextOf(richText(['Trink', 'wasser'], ['Duschen']));

    expect(text).toContain('Trinkwasser');
    expect(text).not.toContain('wasserDuschen');
  });

  it.each([undefined, null, 'text', {}, { root: {} }, { root: { children: [null] } }])(
    'takes %j for no description',
    (description) => {
      expect(descriptionTextOf(description)).toBe('');
    },
  );
});

describe('matchesSearch', () => {
  const place = marker('Infopoint', 'HelpCircle', {
    description: richText(['Fundbüro und Auskunft']),
    quartier: { name: 'Quartier 5 - Greif', number: 5, rufname: 'Greif' },
  });

  it.each(['infopoint', 'fundbüro', 'quartier 5', 'GREIF', 'q5', ' Infopoint '])(
    'finds a place by "%s"',
    (term) => {
      expect(matchesSearch(place, term)).toBe(true);
    },
  );

  it('does not find a place by what it does not say', () => {
    expect(matchesSearch(place, 'Bühne')).toBe(false);
  });
});

describe('the filters', () => {
  const places = [
    marker('WC 1', 'Toilet'),
    marker('Trinkwasser 1', 'GlassWater'),
    marker('Infopoint', 'HelpCircle'),
    marker('Holzlager', 'Tent'),
  ];
  const idsOf = (starred: ReadonlySet<string>): string[] =>
    availableFiltersOf(places, starred).map(({ id }) => id);

  it('offers only what the map has', () => {
    expect(idsOf(nothingStarred)).toEqual(['wc', 'water', 'info']);
  });

  it('offers the favourites once a place is starred, not for a starred programme entry', () => {
    expect(idsOf(new Set(['a programme entry']))).not.toContain('favourites');
    expect(idsOf(new Set(['Holzlager']))).toContain('favourites');
  });

  it('finds the markers of a category', () => {
    const found = (id?: MapFilterId): string[] =>
      places.filter((place) => matchesFilter(place, id, nothingStarred)).map(({ id: x }) => x);

    expect(found('wc')).toEqual(['WC 1']);
    expect(found('water')).toEqual(['Trinkwasser 1']);
    expect(found()).toHaveLength(places.length);
  });

  it('copes with a marker nobody has placed yet', () => {
    const unplaced = { ...marker('WC 2', 'Toilet'), geometry: {} } as CampMapAnnotationPoint;

    expect(matchesFilter(unplaced, 'wc', nothingStarred)).toBe(true);
  });

  it('leaves the icon of an area out of a category, but takes an area as a favourite', () => {
    const kitchen = area('Küche', 'Utensils');

    expect(matchesFilter(kitchen, 'food', nothingStarred)).toBe(false);
    expect(matchesFilter(kitchen, 'favourites', new Set(['Küche']))).toBe(true);
  });
});

describe('rankPlaces', () => {
  it('puts names that start with the term first and what only a description mentions last', () => {
    const places = ['Kiosk', 'Altes Zelt', 'Materialzelt', 'Zelt 10', 'Zelt 2'].map((title) => ({
      title,
    }));
    expect(rankPlaces(places, ' zelt').map(({ title }) => title)).toEqual([
      'Zelt 2',
      'Zelt 10',
      'Altes Zelt',
      'Materialzelt',
      'Kiosk',
    ]);
  });

  it('goes by the full name of a Quartier', () => {
    const quartier = { name: 'Quartier 5 - Greif', number: 5, rufname: 'Greif' };
    const places = [{ title: 'Beim Greif' }, { title: 'Areal', quartier }];
    expect(rankPlaces(places, 'quartier')[0]?.title).toBe('Areal');
  });
});
