import { resolveEntry } from '@/features/payload-cms/payload-cms/endpoints/course-access';
import type { EntryCancellation } from '@/features/schedule/api/notify-entry-change';
import {
  notifyEntryChange,
  previewEntryCancellation,
} from '@/features/schedule/api/notify-entry-change';
import { COLLECTION_OF } from '@/features/schedule/api/send-schedule-reminders';
import { isCancelled } from '@/utils/cancelled-entry';
import type { Endpoint } from 'payload';
import { z } from 'zod';

const changeSchema = z.object({ cancelled: z.boolean() });
export type EntryCancellationChange = z.infer<typeof changeSchema>;

export type EntryCancellationPreview = EntryCancellation;

export interface EntryCancellationState {
  /** ISO; `null` when the entry takes place */
  cancelledAt: string | null;
}

export interface EntryCancellationNotification {
  notified: number;
}

/**
 * "Absagen" and "Absage aufheben", for the blocks and the Schichteinsätze:
 *
 * - `GET /:id/cancellation` says what it means and how many people it concerns.
 * - `PATCH /:id/cancellation` cancels the entry or takes that back, and tells nobody.
 * - `POST /:id/cancellation` tells people what is stored by now, on its own so that a push that
 *   failed can be sent again.
 */
export const entryCancellationEndpoints: Endpoint[] = [
  {
    path: '/:id/cancellation',
    method: 'get',
    handler: async (request): Promise<Response> => {
      const entry = await resolveEntry(request);
      if (entry instanceof Response) return entry;
      const preview = await previewEntryCancellation(entry);
      if (preview === undefined) return Response.json({ error: 'Not found' }, { status: 404 });
      return Response.json(preview satisfies EntryCancellationPreview);
    },
  },
  {
    path: '/:id/cancellation',
    method: 'patch',
    handler: async (request): Promise<Response> => {
      const entry = await resolveEntry(request);
      if (entry instanceof Response) return entry;
      const change = changeSchema.safeParse(await request.json?.().catch(() => ({})));
      if (!change.success) return Response.json({ error: 'Invalid request' }, { status: 400 });

      const updated = await request.payload.update({
        collection: COLLECTION_OF[entry.type],
        id: entry.id,
        data: { cancelledAt: change.data.cancelled ? new Date().toISOString() : null },
        depth: 0,
        // the required texts are checked in the language every entry has
        locale: 'de',
        req: request,
        // `resolveEntry` has checked who asks, and the field is closed to everything but this
        overrideAccess: true,
      });
      return Response.json({
        cancelledAt: updated.cancelledAt ?? null,
      } satisfies EntryCancellationState);
    },
  },
  {
    path: '/:id/cancellation',
    method: 'post',
    handler: async (request): Promise<Response> => {
      const entry = await resolveEntry(request);
      if (entry instanceof Response) return entry;
      const stored = await request.payload.findByID({
        collection: COLLECTION_OF[entry.type],
        id: entry.id,
        depth: 0,
        select: { cancelledAt: true },
      });
      const notified = await notifyEntryChange(
        entry,
        isCancelled(stored) ? 'cancelled' : 'reinstated',
      );
      return Response.json({ notified } satisfies EntryCancellationNotification);
    },
  },
];
