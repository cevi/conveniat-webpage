import { isOutsideOfflineCampBounds } from '@/features/map/utils/offline-camp-bounds';

describe('isOutsideOfflineCampBounds', () => {
  it.each<[string, [number, number]]>([
    ['conveniat27', [8.301_211, 46.502_822]],
    ['konekta', [8.671_077, 47.597_116]],
  ])('covers the surroundings of the %s Lagerplatz and nothing beyond', (_name, camp) => {
    const [lng, lat] = camp;

    expect(isOutsideOfflineCampBounds({ lng, lat }, camp)).toBe(false);
    expect(isOutsideOfflineCampBounds({ lng: lng - 0.03, lat: lat + 0.02 }, camp)).toBe(false);
    expect(isOutsideOfflineCampBounds({ lng: lng + 0.04, lat }, camp)).toBe(true);
    expect(isOutsideOfflineCampBounds({ lng: lng - 0.04, lat }, camp)).toBe(true);
    expect(isOutsideOfflineCampBounds({ lng, lat: lat + 0.03 }, camp)).toBe(true);
    expect(isOutsideOfflineCampBounds({ lng, lat: lat - 0.03 }, camp)).toBe(true);
  });

  it('counts the other deployment as outside', () => {
    expect(
      isOutsideOfflineCampBounds({ lng: 8.671_077, lat: 47.597_116 }, [8.301_211, 46.502_822]),
    ).toBe(true);
  });
});
