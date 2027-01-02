import { PUBLISHED_IN_LOCALE } from '@/features/payload-cms/payload-cms/utils/published-in-locale';
import type {
  RawStoryChallenge,
  RawStoryEvent,
  RawStoryFigure,
} from '@/features/story/api/story-visibility';
import type { Locale } from '@/types/types';
import type { Payload, Where } from 'payload';

/** Published in the language of the query. Both, since a document in the making has only one. */
export const PUBLISHED: Where = {
  and: [{ _status: { equals: 'published' } }, PUBLISHED_IN_LOCALE],
};

export interface RawStory {
  events: RawStoryEvent[];
  figures: RawStoryFigure[];
  challenges: RawStoryChallenge[];
}

type StoryCollection = 'story-events' | 'story-figures' | 'story-challenges';

/**
 * The published entries of a collection. German decides whether an entry is there at all; in
 * another language it has its own text once that is published, and the German one until then.
 */
const publishedEntries = async (
  payload: Payload,
  collection: StoryCollection,
  { locale, sort, where = {} }: { locale: Locale; sort: string; where?: Where | undefined },
): Promise<{ id: string }[]> => {
  const read = async (language: Locale): Promise<{ id: string }[]> => {
    const { docs } = await payload.find({
      collection,
      where: { and: [PUBLISHED, where] },
      // comparing every entry with its draft is for the admin panel
      select: { publishingStatus: false },
      depth: 0,
      locale: language,
      fallbackLocale: 'de',
      overrideAccess: true,
      sort,
      limit: 0,
      pagination: false,
    });
    return docs;
  };
  const [german, translated] = await Promise.all([read('de'), locale === 'de' ? [] : read(locale)]);
  const translatedById = new Map(translated.map((entry) => [entry.id, entry]));
  return german.map((entry) => translatedById.get(entry.id) ?? entry);
};

/** What of the story is published, whenever it appears: `visibleStoryAt` decides about that. */
export const loadPublishedStory = async (
  payload: Payload,
  locale: Locale,
  where?: Where,
): Promise<RawStory> => {
  const [events, figures, challenges] = await Promise.all([
    publishedEntries(payload, 'story-events', { locale, sort: 'visibleFrom', where }),
    publishedEntries(payload, 'story-figures', { locale, sort: 'name', where }),
    publishedEntries(payload, 'story-challenges', { locale, sort: 'visibleFrom', where }),
  ]);
  return { events, figures, challenges };
};
