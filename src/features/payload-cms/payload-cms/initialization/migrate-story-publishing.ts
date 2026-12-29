import {
  fingerprintGermanText,
  hasTextIn,
  TRANSLATED_FROM,
} from '@/features/payload-cms/payload-cms/hooks/outdated-translations';
import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import { getLocalizedFieldPaths } from '@/features/payload-cms/payload-cms/services/field-introspection';
import type { BasePayload } from 'payload';

const COLLECTIONS = ['story-events', 'story-figures', 'story-challenges'] as const;

const forEveryLocale = <Value>(valueOf: (locale: string) => Value): Record<string, Value> =>
  Object.fromEntries(Object.values(LOCALE).map((locale) => [locale, valueOf(locale)]));

/**
 * Publishes the story entries that have no publishing status, so the app goes on showing what it
 * shows: German always, a translation where the entry has some text in it. The state is stored as
 * the first version too, which publishing a single language takes the other languages from.
 *
 * @returns how many entries were published
 */
export const migrateStoryPublishing = async (payload: BasePayload): Promise<number> => {
  let published = 0;
  for (const slug of COLLECTIONS) {
    const entries = payload.db.collections[slug]?.collection;
    const versions = payload.db.versions[slug]?.collection;
    const config = payload.config.collections.find((collection) => collection.slug === slug);
    if (entries === undefined || versions === undefined || config === undefined) continue;
    const references = getLocalizedFieldPaths(config.fields);

    for await (const { _id, ...entry } of entries.find(
      { _status: { $exists: false } },
      { projection: { __v: 0 } },
    )) {
      const germanText = fingerprintGermanText(references, entry);
      const state = {
        _status: 'published',
        _localized_status: forEveryLocale((locale) => ({
          published: locale === LOCALE.DE || hasTextIn(references, entry, locale),
        })),
        _locale: forEveryLocale((locale) => locale),
        _disable_unpublishing: false,
        [TRANSLATED_FROM]: { [LOCALE.FR]: germanText, [LOCALE.EN]: germanText },
      };
      // the version first: a run that stops in between finds the entry again
      if ((await versions.countDocuments({ parent: _id }, { limit: 1 })) === 0) {
        await versions.insertOne({
          parent: _id,
          version: { ...entry, ...state },
          createdAt: entry['updatedAt'] as unknown,
          updatedAt: entry['updatedAt'] as unknown,
          latest: true,
          autosave: false,
          __v: 0,
        });
      }
      await entries.updateOne({ _id }, { $set: state });
      published++;
    }
  }
  payload.logger.info({ published }, 'Published the story entries without a publishing status');
  return published;
};
