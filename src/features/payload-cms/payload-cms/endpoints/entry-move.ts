import { resolveEntry } from '@/features/payload-cms/payload-cms/endpoints/course-access';
import type { EntryMove } from '@/features/schedule/api/notify-entry-change';
import { notifyEntryChange, previewEntryMove } from '@/features/schedule/api/notify-entry-change';
import type { Endpoint } from 'payload';
import { z } from 'zod';

const timeslotSchema = z.object({ date: z.string().min(1), time: z.string().min(1) });

/** `move` is missing when saving the time slot concerns nobody. */
export interface EntryMovePreview {
  move?: EntryMove;
}

export interface EntryMoveNotification {
  notified: number;
}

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
      const notified = await notifyEntryChange(entry, 'moved');
      return Response.json({ notified } satisfies EntryMoveNotification);
    },
  },
];
