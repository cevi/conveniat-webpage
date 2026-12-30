import { loadPlaceProblems } from '@/features/map/api/place-problems';
import type { Payload } from 'payload';

const find = jest.fn();
const payloadWith = (problems: unknown): Payload => {
  find.mockResolvedValue({ docs: [{ id: 'wc', problems }] });
  return { find } as unknown as Payload;
};

const load = async (problems: unknown, locale: 'de' | 'fr' = 'fr'): Promise<unknown> => {
  const lists = await loadPlaceProblems(payloadWith(problems), locale);
  return lists.get('wc');
};

describe('loadPlaceProblems', () => {
  it('names a problem in the asked language and knows its other names', async () => {
    const label = { de: 'Kein Papier', en: 'No paper', fr: 'Plus de papier' };
    await expect(load([{ id: 'paper', label, icon: 'empty' }])).resolves.toEqual([
      {
        id: 'paper',
        label: 'Plus de papier',
        icon: 'empty',
        allLabels: expect.arrayContaining(['Kein Papier', 'No paper', 'Plus de papier']) as unknown,
      },
    ]);
  });

  it('keeps the German name where a language is missing or blank', async () => {
    await expect(
      load([
        { id: 'a', label: { de: 'Verstopft' }, icon: 'flooded' },
        { id: 'b', label: { de: 'Verschmutzt', fr: ' ' }, icon: 'dirty' },
      ]),
    ).resolves.toEqual([
      expect.objectContaining({ label: 'Verstopft', allLabels: ['Verstopft'] }),
      expect.objectContaining({ label: 'Verschmutzt', allLabels: ['Verschmutzt'] }),
    ]);
  });

  it('reads every language, for guests too, who may not read the collection', async () => {
    await load([]);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ overrideAccess: true, locale: 'all' }),
    );
  });

  it('leaves out a row without a name', async () => {
    await expect(load([{ id: 'a', label: null, icon: 'dirty' }])).resolves.toEqual([]);
  });
});
