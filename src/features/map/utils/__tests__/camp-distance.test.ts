import { distanceKmBetween } from '@/features/map/utils/camp-distance';

const camp: [number, number] = [8.301_211, 46.502_822];

describe('distanceKmBetween', () => {
  it('is zero at the same spot and small within the camp', () => {
    expect(distanceKmBetween(camp, camp)).toBe(0);
    expect(distanceKmBetween(camp, [8.305, 46.505])).toBeLessThan(0.5);
  });

  it('measures the way from Zürich to the Lagerplatz, in both directions', () => {
    const zurich: [number, number] = [8.5417, 47.3769];

    expect(distanceKmBetween(camp, zurich)).toBeCloseTo(98.9, 0);
    expect(distanceKmBetween(zurich, camp)).toBeCloseTo(distanceKmBetween(camp, zurich), 9);
  });
});
