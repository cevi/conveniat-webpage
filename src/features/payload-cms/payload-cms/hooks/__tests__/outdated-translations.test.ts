import {
  TRANSLATED_FROM,
  translatedFromField,
} from '@/features/payload-cms/payload-cms/hooks/outdated-translations';
import { getPublishingStatus } from '@/features/payload-cms/payload-cms/hooks/publishing-status';
import type { CollectionConfig, Field, FieldHookArgs } from 'payload';

const fields: Field[] = [{ name: 'title', type: 'text', localized: true }];

/** What is remembered when `locale` is published while the draft has this German title. */
const publish = (locale: string, germanTitle: string): unknown =>
  translatedFromField(fields).hooks?.beforeChange?.[0]?.({
    context: {},
    data: { _status: 'published', _localized_status: { published: true } },
    req: { locale },
    siblingDocWithLocales: { title: { de: germanTitle } },
    value: undefined,
  } as unknown as FieldHookArgs);

/** Whether French is marked, by the German title that is live and the one of the draft. */
const isFrenchMarked = async (
  translatedFrom: unknown,
  { live, draft }: { live: string; draft: string },
): Promise<boolean> => {
  const documentWith = (de: string): object => ({
    id: '65f0c1a2b3d4e5f6a7b8c9d0',
    title: { de, fr: 'Le puits' },
    _localized_status: { de: { published: true }, fr: { published: true } },
    [TRANSLATED_FROM]: { fr: translatedFrom },
  });
  const status = await getPublishingStatus({ slug: 'story-events' } as CollectionConfig)({
    data: { id: '65f0c1a2b3d4e5f6a7b8c9d0' },
    collection: { fields },
    req: {
      payload: {
        findByID: ({ draft: isDraft }: { draft?: boolean }) =>
          Promise.resolve(documentWith(isDraft === true ? draft : live)),
        db: { findVersions: () => Promise.resolve({ docs: [] }) },
      },
    },
  } as unknown as FieldHookArgs);
  return status['fr']?.outdated === true;
};

describe('the mark on a translation whose German text has changed', () => {
  it('appears once German is published with another text', async () => {
    const translatedFrom = publish('fr', 'Der Brunnen');
    await expect(
      isFrenchMarked(translatedFrom, { live: 'Der Brunnen', draft: 'Der Brunnen' }),
    ).resolves.toBe(false);
    await expect(
      isFrenchMarked(translatedFrom, { live: 'Der leere Brunnen', draft: 'Der leere Brunnen' }),
    ).resolves.toBe(true);
  });

  it('stays away while the new German text is only a draft', async () => {
    const translatedFrom = publish('fr', 'Der Brunnen');
    await expect(
      isFrenchMarked(translatedFrom, { live: 'Der Brunnen', draft: 'Der leere Brunnen' }),
    ).resolves.toBe(false);
  });

  it('stays away for a translation published before the German text it was made from', async () => {
    const translatedFrom = publish('fr', 'Der leere Brunnen');
    await expect(
      isFrenchMarked(translatedFrom, { live: 'Der Brunnen', draft: 'Der leere Brunnen' }),
    ).resolves.toBe(false);
  });

  it('is not remembered for German itself', () => {
    expect(publish('de', 'Der Brunnen')).toBeUndefined();
  });
});
