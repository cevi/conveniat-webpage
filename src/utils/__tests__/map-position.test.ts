import { mapPositionHref, parseMapPosition } from '@/utils/map-position';

describe('a position in the address of the Karte', () => {
  it.each([
    [46.502_822, 8.301_211],
    [-33.9, -151.2],
    // a phone can report a value that prints as 1e-7
    [0.000_000_1, 0],
  ])('survives the way through a link: %s, %s', (latitude, longitude) => {
    const url = new URL(mapPositionHref(latitude, longitude), 'https://conveniat27.ch');
    expect(url.pathname).toBe('/app/map');
    const [parsedLongitude, parsedLatitude] =
      parseMapPosition(url.searchParams.get('position')) ?? [];
    expect(parsedLatitude).toBeCloseTo(latitude, 5);
    expect(parsedLongitude).toBeCloseTo(longitude, 5);
  });

  it.each([null, '', '46.5', '46.5,', 'a,b', '91,8', '46.5,181', '46.5,8.3,1', 'NaN,NaN'])(
    'ignores %s',
    (value) => {
      expect(parseMapPosition(value)).toBeUndefined();
    },
  );
});
