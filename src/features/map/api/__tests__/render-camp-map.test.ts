/**
 * @jest-environment node
 */

jest.mock('server-only', () => ({}));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CAMP_MAP_INITIAL_MAP_CENTER: '8.30155/46.50169',
    CAMP_MAP_INITIAL_ZOOM: '14.7',
    CAMP_MAP_INITIAL_BEARING: '53',
  },
}));
const loadMapAnnotations = jest.fn();
jest.mock('@/features/map/api/load-map-annotations', () => ({
  loadMapAnnotations: (): unknown => loadMapAnnotations() as unknown,
}));

import type { CampMapPicture, CampMapPictureOptions } from '@/features/map/api/render-camp-map';
import { renderCampMap, UnknownPlaceError } from '@/features/map/api/render-camp-map';
import type { Payload } from 'payload';
import sharp from 'sharp';

const CENTRE: [number, number] = [8.301_55, 46.501_69];
/** The colour of the ground in the app's style of the map. */
const GROUND = [246, 247, 242];

const marker = (id: string, coordinates: [number, number], more: object = {}): object => ({
  id,
  title: id,
  geometry: { coordinates },
  color: '#16a672',
  icon: 'Tent',
  importance: 'high',
  ...more,
});

const render = async (options: Partial<CampMapPictureOptions> = {}): Promise<CampMapPicture> =>
  renderCampMap({} as Payload, { locale: 'de', placeIds: [], proposed: [], ...options });

const idsOf = ({ places }: CampMapPicture): string[] => places.map(({ id }) => id);
const isDrawn = ({ places }: CampMapPicture, id: string): boolean | undefined =>
  places.find((place) => place.id === id)?.isDrawn;

/** The colour of a pixel, counted from where a place is. */
const colorAt = async (
  { jpeg, width, places }: CampMapPicture,
  id: string,
  [right, down]: [number, number],
): Promise<number[]> => {
  const at = places.find((place) => place.id === id)?.at ?? { x: 0, y: 0 };
  // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access -- ESLint cannot resolve sharp's types
  const pixels = (await sharp(jpeg).raw().toBuffer()) as Buffer;
  const start = ((at.y + down) * width + at.x + right) * 3;
  return [...pixels.subarray(start, start + 3)];
};

const saturationOf = (channels: number[]): number => Math.max(...channels) - Math.min(...channels);

beforeEach(() => {
  // no network: the places are drawn on the bare ground and without names
  jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  loadMapAnnotations.mockResolvedValue({
    campMapAnnotationPoints: [
      marker('stage', CENTRE, { title: 'Bühne <1> & Bar' }),
      marker('toilet', [8.3035, 46.5012], { importance: 'low', icon: 'Toilet' }),
      marker('hidden', [8.302, 46.502], { hiddenOnDefaultMap: true }),
      marker('far away', [7, 47]),
    ],
    campMapAnnotationPolygons: [],
  });
});

afterEach(() => jest.restoreAllMocks());

describe('a picture of the camp map', () => {
  it('opens like the app, on the ground of its style and even without a network', async () => {
    const picture = await render();
    expect(idsOf(picture)).toStrictEqual(['stage', 'toilet']);
    expect(picture.places[0]?.at).toStrictEqual({ x: 512, y: 384 });
    expect([picture.zoom, picture.bearing]).toStrictEqual([14.7, 53]);
    expect(picture.missingFiles).toBeGreaterThan(0);
    // the first bytes of a JPEG
    expect(picture.jpeg.subarray(0, 2).toString('hex')).toBe('ffd8');
    const ground = await colorAt(picture, 'stage', [-300, 200]);
    for (const [index, channel] of ground.entries()) {
      expect(Math.abs(channel - (GROUND[index] ?? 0))).toBeLessThan(4);
    }
  });

  it('leaves out what the app shows further in, unless the picture is about it', async () => {
    expect(isDrawn(await render(), 'toilet')).toBe(false);
    expect(isDrawn(await render({ zoom: 16 }), 'toilet')).toBe(true);
    expect(isDrawn(await render({ placeIds: ['toilet'], zoom: 14.7 }), 'toilet')).toBe(true);
  });

  it('gives the places it is about their colour and all others less of it', async () => {
    // on the colour of the pin, beside its icon
    const beside: [number, number] = [-11, 0];
    const everything = await colorAt(await render(), 'stage', beside);
    const picture = await render({
      proposed: [{ title: 'Neu', positions: [[8.303, 46.503]] }],
      zoom: 15,
    });
    expect(saturationOf(everything)).toBeGreaterThan(100);
    expect(saturationOf(await colorAt(picture, 'stage', beside))).toBeLessThan(50);
    expect(isDrawn(picture, 'new-1')).toBe(true);
  });

  it('draws a hidden place once it is asked for', async () => {
    const picture = await render({ placeIds: ['hidden'] });
    expect(idsOf(picture)).toContain('hidden');
    expect(picture.centre[0]).toBeCloseTo(8.302);
    expect(picture.centre[1]).toBeCloseTo(46.502);
  });

  it('draws a proposed change in the place of what is stored, and a new place next to it', async () => {
    const picture = await render({
      proposed: [
        { id: 'stage', positions: [[8.303, 46.503]] },
        {
          title: 'Wiese',
          annotationType: 'polygon',
          positions: [
            [8.3, 46.5],
            [8.301, 46.5],
            [8.301, 46.501],
          ],
        },
      ],
    });
    expect(
      picture.places.map(({ title, isArea, isProposed, isDrawn: drawn }) => [
        title,
        isArea,
        isProposed,
        drawn,
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['Bühne <1> & Bar', false, true, true],
        ['Wiese', true, true, true],
      ]),
    );
    expect(idsOf(picture).filter((id) => id === 'stage')).toHaveLength(1);
  });

  it('refuses a place that does not exist', async () => {
    await expect(render({ placeIds: ['nope'] })).rejects.toThrow(UnknownPlaceError);
    await expect(render({ proposed: [{ id: 'nope' }] })).rejects.toThrow(UnknownPlaceError);
  });
});
