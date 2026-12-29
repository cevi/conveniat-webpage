import { isDraftOnlySave } from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import type { StoryFigure } from '@/features/payload-cms/payload-types';
import { PUBLISHED } from '@/features/story/api/published-story';
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, PayloadRequest } from 'payload';

const idOf = (value: StoryFigure['photo'] | undefined): string | undefined => {
  if (typeof value === 'string') return value;
  return value?.id;
};

/**
 * Gives every picture the earliest `visibleFrom` of the published figures showing it, or none
 * when there is none. Its read access compares against this, so its file is served no earlier
 * than the first figure it belongs to.
 *
 * It looks at every picture, not only at those of the figure that was saved: when a figure is
 * published, its previous state is the last draft, and the photo it replaces is not known.
 */
const syncPictures = async (request: PayloadRequest): Promise<void> => {
  const read = { depth: 0, overrideAccess: true, req: request };
  const figures = await request.payload.find({
    collection: 'story-figures',
    where: { and: [PUBLISHED, { photo: { exists: true } }] },
    select: { photo: true, visibleFrom: true },
    // German decides whether a figure is in the app
    locale: 'de',
    pagination: false,
    ...read,
  });
  const earliest = new Map<string, string>();
  for (const { photo, visibleFrom } of figures.docs) {
    const id = idOf(photo);
    if (id === undefined || typeof visibleFrom !== 'string') continue;
    const known = earliest.get(id);
    if (known === undefined || visibleFrom < known) earliest.set(id, visibleFrom);
  }

  const pictures = await request.payload.find({
    collection: 'story-images',
    select: { visibleFrom: true },
    pagination: false,
    ...read,
  });
  for (const { id, visibleFrom } of pictures.docs) {
    const next = earliest.get(id) ?? null;
    if ((visibleFrom ?? null) === next) continue;
    // by `where`, not by id: a picture deleted meanwhile is then no error
    await request.payload.update({
      collection: 'story-images',
      where: { id: { equals: id } },
      data: { visibleFrom: next },
      overrideAccess: true,
      depth: 0,
      req: request,
    });
  }
};

/** After a figure is published, unpublished or trashed, the pictures follow. A draft moves none. */
export const syncStoryImageVisibility: CollectionAfterChangeHook<StoryFigure> = async ({
  doc,
  req: request,
}) => {
  if (!isDraftOnlySave(request)) await syncPictures(request);
  return doc;
};

/** After a figure is deleted, its photo follows the figures left showing it. */
export const syncDeletedFigureImageVisibility: CollectionAfterDeleteHook<StoryFigure> = async ({
  doc,
  req: request,
}) => {
  await syncPictures(request);
  return doc;
};
