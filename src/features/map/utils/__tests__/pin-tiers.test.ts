import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { BadgeImage } from '@/features/map/utils/camp-map-images';
import { getBadgeImageId } from '@/features/map/utils/camp-map-images';
import { PIN_DIAMETER, PIN_RANK, pinOf } from '@/features/map/utils/pin-tiers';

const place = (overrides: Partial<CampMapAnnotationPoint>): CampMapAnnotationPoint =>
  ({
    icon: 'Tent',
    color: '#78909c',
    importance: 'medium',
    geometry: { coordinates: [8.305, 46.505] },
    ...overrides,
  }) as CampMapAnnotationPoint;

const quartier = {
  geometry: {
    coordinates: [
      [8.3, 46.5],
      [8.31, 46.5],
      [8.31, 46.51],
      [8.3, 46.51],
    ],
  },
  quartier: { name: 'Quartier 5 - Greif', number: 5 },
} as unknown as CampMapAnnotationPolygon;

describe('pinOf', () => {
  it('ranks and sizes the Notfall above the landmarks, the regular places and the small ones', () => {
    const tiers = [
      place({ icon: 'BriefcaseMedical', importance: 'high' }),
      place({ importance: 'high' }),
      place({ importance: 'medium' }),
      place({ icon: 'Toilet', importance: 'low' }),
    ].map((annotation) => pinOf(annotation, []).tier);

    expect(tiers.map((tier) => PIN_DIAMETER[tier])).toEqual([36, 32, 28, 21]);
    expect(tiers.map((tier) => PIN_RANK[tier])).toEqual([0, 1, 2, 3]);
  });

  it('draws the Notfall in the app’s red, and every other place in the colour of the CMS', () => {
    expect(pinOf(place({ icon: 'BriefcaseMedical', color: '#f64955' }), []).color).toBe('#C41333');
    expect(pinOf(place({ color: 'ff8126' }), []).color).toBe('#ff8126');
  });

  it('leaves the largest pin to the Notfallzentrum, so a landing pad for helicopters stays red but regular', () => {
    expect(pinOf(place({ icon: 'BriefcaseMedical', importance: 'medium' }), [])).toEqual({
      tier: 'regular',
      color: '#C41333',
    });
  });

  it('keeps a Quartierplatz small and in the colour of its house', () => {
    expect(pinOf(place({ icon: 'Flag', color: '#b56aff' }), [quartier])).toEqual({
      tier: 'minor',
      color: '#d26b26',
    });
  });
});

describe('getBadgeImageId', () => {
  it('is another image for every look of a pin', () => {
    const badge: BadgeImage = {
      icon: 'Tent',
      color: '#78909c',
      tier: 'regular',
      isStarred: false,
      isRunning: false,
    };
    const ids = [
      badge,
      { ...badge, isStarred: true },
      { ...badge, isRunning: true },
      { ...badge, isStarred: true, isRunning: true },
      { ...badge, tier: 'landmark' as const },
      { ...badge, color: '#ffffff' },
    ].map((look) => getBadgeImageId(look));

    expect(new Set(ids).size).toBe(ids.length);
  });
});
