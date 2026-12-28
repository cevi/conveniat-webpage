/**
 * @jest-environment node
 */

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CAMP_MAP_INITIAL_MAP_CENTER: '8.30155/46.50169',
    CAMP_MAP_INITIAL_ZOOM: '14.7',
  },
}));
const loadMapAnnotations = jest.fn();
jest.mock('@/features/map/api/load-map-annotations', () => ({
  loadMapAnnotations: (): unknown => loadMapAnnotations() as unknown,
}));

import type { CampMapPicture, CampMapPictureOptions } from '@/features/map/api/render-camp-map';
import { fitView, renderCampMap, UnknownPlaceError } from '@/features/map/api/render-camp-map';
import { annotationIconSvg } from '@/features/map/utils/annotation-icon-svg';
import type { Payload } from 'payload';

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
  renderCampMap({} as Payload, {
    locale: 'de',
    background: 'map',
    placeIds: [],
    proposed: [],
    ...options,
  });

const idsOf = ({ places }: CampMapPicture): string[] => places.map(({ id }) => id);

beforeEach(() => {
  // no network: the places are drawn on grey
  jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  loadMapAnnotations.mockResolvedValue({
    campMapAnnotationPoints: [
      marker('stage', [8.301_55, 46.501_69], { title: 'Bühne <1> & Bar' }),
      marker('hidden', [8.302, 46.502], { hiddenOnDefaultMap: true }),
      marker('far away', [7, 47]),
    ],
    campMapAnnotationPolygons: [],
  });
});

afterEach(() => jest.restoreAllMocks());

describe('a picture of the camp map', () => {
  it('opens like the app and shows the places in it, even without a background', async () => {
    const picture = await render();
    expect(idsOf(picture)).toStrictEqual(['stage']);
    expect(picture.places[0]?.at).toStrictEqual({ x: 512, y: 384 });
    expect(picture.zoom).toBe(14.7);
    expect(picture.missingTiles).toBeGreaterThan(0);
    // the first bytes of a JPEG
    expect(picture.jpeg.subarray(0, 2).toString('hex')).toBe('ffd8');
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
      picture.places.map(({ title, isArea, isProposed }) => [title, isArea, isProposed]),
    ).toEqual(
      expect.arrayContaining([
        ['Bühne <1> & Bar', false, true],
        ['Wiese', true, true],
      ]),
    );
    expect(idsOf(picture).filter((id) => id === 'stage')).toHaveLength(1);
  });

  it('refuses a place that does not exist', async () => {
    await expect(render({ placeIds: ['nope'] })).rejects.toThrow(UnknownPlaceError);
    await expect(render({ proposed: [{ id: 'nope' }] })).rejects.toThrow(UnknownPlaceError);
  });
});

it('fits a view to all positions, and comes no closer than a single place needs', () => {
  expect(fitView([])).toBeUndefined();
  expect(fitView([[8.3, 46.5]])?.zoom).toBe(17);
  const wide = fitView([
    [8.2, 46.5],
    [8.4, 46.5],
  ]);
  expect(wide?.centre[0]).toBeCloseTo(8.3);
  expect(wide?.zoom).toBeLessThan(13);
});

it.each([
  'Tent',
  'Utensils',
  'Flag',
  'HelpCircle',
  'Recycle',
  'GlassWater',
  'Toilet',
  'Stage',
  'BriefcaseMedical',
])('draws the icon %s with its own shapes', (icon) => {
  expect(annotationIconSvg(icon)).toMatch(/^<(path|circle|rect|line) \w+="/);
  if (icon !== 'Flag') expect(annotationIconSvg(icon)).not.toBe(annotationIconSvg('Flag'));
});
