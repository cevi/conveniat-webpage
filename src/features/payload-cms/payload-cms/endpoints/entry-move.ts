import { courseCollectionOf } from '@/features/payload-cms/payload-cms/endpoints/course-access';
import type { EntryMove } from '@/features/schedule/api/notify-moved-entry';
import { notifyMovedEntry, previewEntryMove } from '@/features/schedule/api/notify-moved-entry';
import type { Endpoint, PayloadRequest } from 'payload';
import { z } from 'zod';

const timeslotSchema = z.object({ date: z.string().min(1), time: z.string().min(1) });

/** `move` is missing when saving the time slot concerns nobody. */
export interface EntryMovePreview {
  move?: EntryMove;
}

export interface EntryMoveNotification {
  notified: number;
}

/** The entry a request is about, or the answer that refuses it. */
const resolveEntry = async (
  request: PayloadRequest,
): Promise<{ id: string; type: 'PROGRAM' | 'SHIFT' } | Response> => {
  const collection = courseCollectionOf(request.url);
  // the collection's own rule, so whoever may move an entry may also tell people about it
  const mayUpdate =
    request.user !== null &&
    (await request.payload.collections[collection].config.access.update({ req: request })) === true;
  if (!mayUpdate) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const id = (request.routeParams as { id?: string } | undefined)?.id;
  if (id === undefined || id === '') {
    return Response.json({ error: 'Missing entry id' }, { status: 400 });
  }
  return { id, type: collection === 'helper-shifts' ? 'SHIFT' : 'PROGRAM' };
};

/**
 * The question while saving a block or a shift with another start, for the collections of both:
 *
 * - `GET /:id/move?date=…&time=…` says how many people the new time slot concerns.
 * - `POST /:id/move` tells them about the start that is stored by now.
 */
export const entryMoveEndpoints: Endpoint[] = [
  {
    path: '/:id/move',
    method: 'get',
    handler: async (request): Promise<Response> => {
      const entry = await resolveEntry(request);
      if (entry instanceof Response) return entry;
      const timeslot = timeslotSchema.safeParse(Object.fromEntries(request.searchParams));
      if (!timeslot.success) return Response.json({ error: 'Invalid time slot' }, { status: 400 });

      const move = await previewEntryMove(entry, timeslot.data);
      return Response.json({ ...(move !== undefined && { move }) } satisfies EntryMovePreview);
    },
  },
  {
    path: '/:id/move',
    method: 'post',
    handler: async (request): Promise<Response> => {
      const entry = await resolveEntry(request);
      if (entry instanceof Response) return entry;
      const notified = await notifyMovedEntry(entry);
      return Response.json({ notified } satisfies EntryMoveNotification);
    },
  },
];
