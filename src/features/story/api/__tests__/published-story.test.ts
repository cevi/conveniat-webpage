import { loadPublishedStory } from '@/features/story/api/published-story';
import { visibleStoryAt } from '@/features/story/api/story-visibility';
import type { Locale } from '@/types/types';
import type { Payload } from 'payload';

const NOW = new Date('2027-07-26T12:00:00.000Z');
const APPEARED = '2027-07-25T12:00:00.000Z';
const FUTURE = '2027-07-28T12:00:00.000Z';

interface StoredFigure {
  id: string;
  _status: 'draft' | 'published';
  /** the languages that are published */
  published: Locale[];
  name: Partial<Record<Locale, string>>;
  visibleFrom: string;
}

const figure = (figure_: Partial<StoredFigure>): StoredFigure => ({
  id: 'f1',
  _status: 'published',
  published: ['de'],
  name: { de: 'Müllerin' },
  visibleFrom: APPEARED,
  ...figure_,
});

interface Condition {
  and?: Condition[];
  _status?: { equals: string };
  '_localized_status.published'?: { equals: boolean };
}

/** Whether the database returns a figure for a query in one language. */
const matches = (stored: StoredFigure, locale: Locale, where: Condition): boolean =>
  (where.and ?? []).every((condition) => matches(stored, locale, condition)) &&
  (where._status === undefined || where._status.equals === stored._status) &&
  (where['_localized_status.published'] === undefined ||
    where['_localized_status.published'].equals === stored.published.includes(locale));

/** The names of the figures a Leitende/r sees in the app. */
const namesInApp = async (stored: StoredFigure[], locale: Locale): Promise<unknown[]> => {
  const payload = {
    find: (query: { collection: string; locale: Locale; where: Condition; draft?: boolean }) =>
      Promise.resolve({
        docs:
          query.collection === 'story-figures' && query.draft !== true
            ? stored
                .filter((entry) => matches(entry, query.locale, query.where))
                .map((entry) => ({
                  id: entry.id,
                  name: entry.name[query.locale] ?? entry.name.de,
                  visibleFrom: entry.visibleFrom,
                }))
            : [],
      }),
  } as unknown as Payload;
  const story = visibleStoryAt(await loadPublishedStory(payload, locale), NOW);
  return story.figures.map(({ name }) => name);
};

describe('what the app shows of the story', () => {
  it('shows a published figure from its time on', async () => {
    await expect(namesInApp([figure({})], 'de')).resolves.toEqual(['Müllerin']);
    await expect(namesInApp([figure({ visibleFrom: FUTURE })], 'de')).resolves.toEqual([]);
  });

  it.each(['de', 'fr', 'en'] as const)('never shows a draft in %s', async (locale) => {
    const draft = figure({ _status: 'draft', published: [] });
    await expect(namesInApp([draft], locale)).resolves.toEqual([]);
  });

  it.each(['de', 'fr', 'en'] as const)(
    'shows nothing in %s of a figure only published in French',
    async (locale) => {
      const entry = figure({ published: ['fr'], name: { de: 'Müllerin', fr: 'Meunière' } });
      await expect(namesInApp([entry], locale)).resolves.toEqual([]);
    },
  );

  it('shows the German text until the French one is published', async () => {
    const name = { de: 'Müllerin', fr: 'Meunière' };
    await expect(namesInApp([figure({ name })], 'fr')).resolves.toEqual(['Müllerin']);
    await expect(namesInApp([figure({ name, published: ['de', 'fr'] })], 'fr')).resolves.toEqual([
      'Meunière',
    ]);
  });
});
