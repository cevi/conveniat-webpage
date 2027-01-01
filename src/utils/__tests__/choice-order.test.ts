import { moveChoice, toggleChoice } from '@/utils/choice-order';

describe('toggleChoice', () => {
  it('adds an entry at the end and removes it again', () => {
    const added = toggleChoice(['qr', 'support'], 'map');
    expect(added).toEqual(['qr', 'support', 'map']);
    expect(toggleChoice(added, 'qr')).toEqual(['support', 'map']);
  });
});

describe('moveChoice', () => {
  const visible = new Set(['qr', 'support', 'map'] as const);

  it('swaps an entry with its neighbour', () => {
    expect(moveChoice(['qr', 'support', 'map'], 'map', -1, visible)).toEqual([
      'qr',
      'map',
      'support',
    ]);
  });

  it('steps over a hidden entry, and every other entry keeps its order', () => {
    expect(moveChoice(['qr', 'material', 'map'], 'map', -1, visible)).toEqual([
      'map',
      'qr',
      'material',
    ]);
    expect(moveChoice(['qr', 'material', 'map'], 'qr', 1, visible)).toEqual([
      'material',
      'map',
      'qr',
    ]);
  });

  it('leaves the first entry first and the last last', () => {
    expect(moveChoice(['qr', 'map'], 'qr', -1, visible)).toEqual(['qr', 'map']);
    expect(moveChoice(['qr', 'map', 'material'], 'map', 1, visible)).toEqual([
      'qr',
      'map',
      'material',
    ]);
  });
});
