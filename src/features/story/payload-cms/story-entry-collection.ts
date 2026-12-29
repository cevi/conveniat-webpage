import type { NamesToKeep } from '@/features/payload-cms/payload-cms/endpoints/auto-translate';
import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import { LastEditedByUserField } from '@/features/payload-cms/payload-cms/shared-fields/last-edited-by-user-field';
import { asLocalizedCollection } from '@/features/payload-cms/payload-cms/utils/localized-collection';
import { storyAccess } from '@/features/story/payload-cms/story-fields';
import type {
  CollectionAfterChangeHook,
  CollectionConfig,
  CollectionSlug,
  Endpoint,
} from 'payload';
import { restoreVersionOperation } from 'payload';

/**
 * Answers the restore button in place of Payload's own endpoint. An old version always comes back
 * as a draft: published, it would go live in every language at once, with its old dates, and
 * could tell the story too early. A hook cannot do this, Payload reads the flag before the first.
 */
const restoreAsDraft = (slug: CollectionSlug): Endpoint => ({
  path: '/versions/:id',
  method: 'post',
  handler: async (request): Promise<Response> => {
    // the operation itself: `payload.restoreVersion` drops the draft flag
    const restored = await restoreVersionOperation({
      collection: request.payload.collections[slug],
      id: String(request.routeParams?.['id']),
      draft: true,
      depth: 0,
      req: request,
    });
    return Response.json({ ...restored, message: request.t('version:restoredSuccessfully') });
  },
});

/**
 * An entry taken out of the trash is not published in any language. The published version it is
 * compared and merged with has to say so as well, or publishing French would bring German back.
 */
const unpublishAfterTrash: CollectionAfterChangeHook = async ({
  collection,
  doc,
  previousDoc,
  req,
}) => {
  const { id, deletedAt } = doc as { id: string; deletedAt?: string | null };
  const wasInTrash = Boolean((previousDoc as { deletedAt?: string | null }).deletedAt);
  if (!wasInTrash || Boolean(deletedAt)) return doc as unknown;

  const { db } = req.payload;
  const stored = await db.findOne<Record<string, unknown> & { id: string }>({
    collection: collection.slug,
    where: { id: { equals: id } },
    req,
  });
  if (stored === null) return doc as unknown;
  const now = new Date().toISOString();
  const entry = {
    ...stored,
    _status: 'published',
    _localized_status: Object.fromEntries(
      Object.values(LOCALE).map((locale) => [locale, { published: false }]),
    ),
    updatedAt: now,
  };
  await db.updateOne({ collection: collection.slug, id, data: entry, req });
  await db.createVersion({
    collectionSlug: collection.slug,
    parent: id,
    versionData: entry,
    autosave: false,
    createdAt: now,
    updatedAt: now,
    req,
  });
  return doc as unknown;
};

/** The figures and the houses are called the same in every language. */
const namesToKeep: NamesToKeep = async (request) => {
  const read = { depth: 0, req: request } as const;
  const [figures, quartiere] = await Promise.all([
    request.payload.find({
      collection: 'story-figures',
      draft: true,
      select: { name: true },
      pagination: false,
      ...read,
    }),
    request.payload.find({
      collection: 'quartiere',
      select: { rufname: true },
      pagination: false,
      ...read,
    }),
  ]);
  return [
    ...figures.docs.map(({ name }) => name),
    ...quartiere.docs.map(({ rufname }) => rufname),
  ].filter((name) => typeof name === 'string');
};

/**
 * What the figures, the events and the challenges have in common: drafts and versions, a
 * publishing status per language, who changed an entry last, and a trash.
 */
export const asStoryEntryCollection = (config: CollectionConfig): CollectionConfig =>
  asLocalizedCollection(
    {
      ...config,
      access: storyAccess,
      trash: true,
      custom: { namesToKeep },
      endpoints: [restoreAsDraft(config.slug as CollectionSlug)],
      hooks: {
        ...config.hooks,
        // first, so the pictures follow what the entry is after it
        afterChange: [unpublishAfterTrash, ...(config.hooks?.afterChange ?? [])],
      },
      fields: [...config.fields, LastEditedByUserField],
    },
    { marksOutdatedTranslations: true, hasPublicPage: false },
  );
