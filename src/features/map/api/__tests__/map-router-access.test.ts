import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';
import { getPayload } from 'payload';

jest.mock('@payload-config', () => ({}), { virtual: true });

jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/features/payload-cms/payload-cms/utils/resolve-rich-text-links', () => ({
  resolveLinksInArray: jest.fn(),
}));

// `superjson` ships untranspiled ESM and is only the wire transformer; a direct caller never
// serializes anything, so a stub keeps this suite out of the ESM transform allowlist.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { mapRouter } from '@/features/map/api/map-router';

const kiosk = {
  id: 'kiosk',
  title: 'Kiosk',
  annotationType: 'marker',
  geometry: [8.301, 46.502],
};

const quartier = {
  id: 'quartier-1',
  title: 'Quartier 1',
  annotationType: 'polygon',
  polygonCoordinates: [{ longitude: 8.3, latitude: 46.5 }],
};

interface PlaceQuery {
  collection: string;
  where?: { annotationType?: { equals: string }; hiddenOnDefaultMap?: { not_equals: boolean } };
  limit?: number;
}

/** Answers with the places the query asks for, as the database does. */
const answerWith =
  (
    places: { title?: string | undefined; annotationType: string; hiddenOnDefaultMap?: boolean }[],
  ) =>
  ({ collection, where, limit }: PlaceQuery): Promise<{ docs: unknown[] }> => {
    if (collection !== 'camp-map-annotations') return Promise.resolve({ docs: [] });
    const type = where?.annotationType?.equals;
    const hidden = where?.hiddenOnDefaultMap?.not_equals;
    const matching = places.filter(
      (place) =>
        (type === undefined || place.annotationType === type) &&
        (hidden === undefined || (place.hiddenOnDefaultMap ?? false) !== hidden),
    );
    return Promise.resolve({ docs: matching.slice(0, limit) });
  };

const guest = createCallerFactory(mapRouter)({
  user: undefined,
  prisma: {},
  locale: 'de',
} as unknown as Context);

describe('the camp map for a guest who skipped the login', () => {
  beforeEach(() => {
    const find = jest.fn(answerWith([kiosk, quartier]));
    jest
      .mocked(getPayload)
      .mockResolvedValue({ find } as unknown as Awaited<ReturnType<typeof getPayload>>);
  });

  it('gets the markers and areas of the map', async () => {
    const map = await guest.getMapAnnotations({ locale: 'de' });

    expect(map.campMapAnnotationPoints.map((point) => point.title)).toEqual(['Kiosk']);
    expect(map.campMapAnnotationPolygons.map((polygon) => polygon.title)).toEqual(['Quartier 1']);
  });

  it("gets the areas for a schedule entry's mini map", async () => {
    const { polygons } = await guest.getAnnotations({ locale: 'de' });

    expect(polygons.map((polygon) => polygon.title)).toEqual(['Quartier 1']);
  });
});

describe("the areas around a schedule entry's place", () => {
  it('holds every visible area, however many markers and hidden areas the camp has', async () => {
    const markers = Array.from({ length: 150 }, (_, index) => ({
      ...kiosk,
      id: `marker-${index}`,
    }));
    const hidden = { ...quartier, id: 'hidden', title: 'Versteckt', hiddenOnDefaultMap: true };
    const find = jest.fn(answerWith([...markers, hidden, quartier]));
    jest
      .mocked(getPayload)
      .mockResolvedValue({ find } as unknown as Awaited<ReturnType<typeof getPayload>>);

    const { polygons } = await guest.getAnnotations({ locale: 'de' });

    expect(polygons.map((polygon) => polygon.title)).toEqual(['Quartier 1']);
  });
});

describe('the camp map in French', () => {
  beforeEach(() => {
    // Payload answers in German unless it is asked for another locale
    const find = jest.fn((query: PlaceQuery & { locale?: string }) => {
      const french = query.locale === 'fr';
      return answerWith([
        { ...kiosk, title: french ? 'Kiosque' : 'Kiosk' },
        { ...quartier, title: french ? 'Quartier des tentes' : 'Zeltquartier' },
      ])(query);
    });
    jest
      .mocked(getPayload)
      .mockResolvedValue({ find } as unknown as Awaited<ReturnType<typeof getPayload>>);
  });

  it('names the places of the map in French', async () => {
    const map = await guest.getMapAnnotations({ locale: 'fr' });

    expect(map.campMapAnnotationPoints.map((point) => point.title)).toEqual(['Kiosque']);
    expect(map.campMapAnnotationPolygons.map((polygon) => polygon.title)).toEqual([
      'Quartier des tentes',
    ]);
  });

  it("names the areas of a schedule entry's mini map in French", async () => {
    const { polygons } = await guest.getAnnotations({ locale: 'fr' });

    expect(polygons.map((polygon) => polygon.title)).toEqual(['Quartier des tentes']);
  });
});

describe('the camp map in French, where nobody has translated a place yet', () => {
  beforeEach(() => {
    // what Payload does with `localization.fallback` off: a missing translation stays empty
    // unless the call names a fallback locale
    const find = jest.fn((query: PlaceQuery & { locale?: string; fallbackLocale?: string }) => {
      const untranslated = query.locale === 'fr' && query.fallbackLocale !== 'de';
      return answerWith([
        { ...kiosk, title: untranslated ? undefined : 'Kiosk' },
        { ...quartier, title: untranslated ? undefined : 'Zeltquartier' },
      ])(query);
    });
    jest
      .mocked(getPayload)
      .mockResolvedValue({ find } as unknown as Awaited<ReturnType<typeof getPayload>>);
  });

  it('keeps the German names on the map', async () => {
    const map = await guest.getMapAnnotations({ locale: 'fr' });

    expect(map.campMapAnnotationPoints.map((point) => point.title)).toEqual(['Kiosk']);
    expect(map.campMapAnnotationPolygons.map((polygon) => polygon.title)).toEqual(['Zeltquartier']);
  });

  it("keeps the German names on a schedule entry's mini map", async () => {
    const { polygons } = await guest.getAnnotations({ locale: 'fr' });

    expect(polygons.map((polygon) => polygon.title)).toEqual(['Zeltquartier']);
  });
});
