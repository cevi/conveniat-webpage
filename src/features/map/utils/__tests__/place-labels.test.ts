import type { LabelToPlace } from '@/features/map/utils/place-labels';
import { placeLabels } from '@/features/map/utils/place-labels';

const MAP = { width: 600, height: 600 };

const label = (id: string, x: number, y: number): LabelToPlace => ({
  id,
  point: { x, y },
  width: 100,
  height: 40,
});

describe('placeLabels', () => {
  it('puts a label centred above its pin', () => {
    const offset = placeLabels([label('a', 300, 300)], MAP).get('a');

    expect(offset?.x).toBe(-50);
    expect(offset?.y).toBeLessThan(-40);
  });

  it('keeps the labels of two alerts next to each other apart', () => {
    const labels = [label('a', 300, 300), label('b', 310, 305)];
    const placed = placeLabels(labels, MAP);

    const [a, b] = labels.map(({ id, point }) => {
      const offset = placed.get(id) ?? { x: Number.NaN, y: Number.NaN };
      return { x: point.x + offset.x, y: point.y + offset.y };
    });
    const areApart =
      Math.abs((a?.x ?? 0) - (b?.x ?? 0)) >= 100 || Math.abs((a?.y ?? 0) - (b?.y ?? 0)) >= 40;
    expect(areApart).toBe(true);
  });

  it('keeps a label on the map when its pin is at the edge', () => {
    const offset = placeLabels([label('a', 5, 5)], MAP).get('a');

    expect(5 + (offset?.x ?? Number.NaN)).toBeGreaterThanOrEqual(0);
    expect(5 + (offset?.y ?? Number.NaN)).toBeGreaterThanOrEqual(0);
  });

  it('gives the place to the first label when there is not enough for all', () => {
    const crowd = Array.from({ length: 12 }, (_, index) => label(String(index), 300, 300));
    const placed = placeLabels(crowd, MAP);

    expect(placed.has('0')).toBe(true);
    expect(placed.has('11')).toBe(false);
  });

  it('leaves the buttons of the map free', () => {
    const button = { x: 240, y: 200, width: 120, height: 90 };

    expect(placeLabels([label('a', 300, 300)], MAP, [button]).get('a')?.y).toBeGreaterThan(0);
  });
});
