import {
  mayUpdateEntry,
  resolveEntry,
} from '@/features/payload-cms/payload-cms/endpoints/course-access';
import type { ConfirmedValues } from '@/features/payload-cms/payload-cms/shared-fields/entry-confirmation-fields';
import {
  changedValues,
  confirmableValuesOf,
  ENTRY_CONFIRMATION_CONTEXT,
} from '@/features/payload-cms/payload-cms/shared-fields/entry-confirmation-fields';
import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import { isCancelled } from '@/utils/cancelled-entry';
import type { Endpoint, PayloadRequest } from 'payload';
import { z } from 'zod';

const COLLECTION = 'camp-schedule-entry';

/** What the form holds and nobody has saved yet; without a body the stored block is compared. */
const formValuesSchema = z.object({
  timeslot: z.object({ date: z.string(), time: z.string() }).optional(),
  location: z.string().nullable().optional(),
  quartiere: z.array(z.string()).nullable().optional(),
});
export type EntryFormValues = z.infer<typeof formValuesSchema>;

const confirmationSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  confirmed: z.boolean(),
});
export type EntryConfirmationChange = z.infer<typeof confirmationSchema>;

/** One value that differs from the confirmed one: a day, a time, or the names of places. */
export interface EntryValueChange {
  field: keyof ConfirmedValues;
  from: string;
  to: string;
}

export interface EntryConfirmationChanges {
  changes: EntryValueChange[];
}

export interface EntryConfirmationResult {
  entries: Pick<CampScheduleEntry, 'id' | 'confirmationStatus' | 'confirmedAt' | 'confirmedBy'>[];
  /** how many blocks could not be saved, because one lacks a field that is required by now */
  failed: number;
}

export interface ConfirmationOverviewDay {
  /** `YYYY-MM-DD` */
  date: string;
  total: number;
  provisional: number;
}

export interface EntryConfirmationOverview {
  days: ConfirmationOverviewDay[];
}

/** A value as an editor reads it; empty for no place, and for the Quartiere of the whole camp. */
const readable = async (
  request: PayloadRequest,
  field: keyof ConfirmedValues,
  values: ConfirmedValues,
): Promise<string> => {
  if (field === 'date' || field === 'time') return values[field];
  const isPlace = field === 'location';
  const ids = isPlace ? [values.location].filter((id) => id !== '') : values.quartiere;
  if (ids.length === 0) return '';
  const query = { where: { id: { in: ids } }, depth: 0, req: request };
  if (isPlace) {
    const { docs } = await request.payload.find({
      collection: 'camp-map-annotations',
      pagination: false,
      ...query,
    });
    return docs.map(({ title }) => title).join(', ');
  }
  const { docs } = await request.payload.find({
    collection: 'quartiere',
    pagination: false,
    ...query,
  });
  return docs.map(({ name }) => name).join(', ');
};

/**
 * Whether the time and place of a block are fixed, "Bestätigen" and "Auf provisorisch setzen":
 *
 * - `GET /confirmation-overview` counts the provisional blocks of each day.
 * - `POST /:id/confirmation-changes` says what differs from the confirmed state of a block.
 * - `PATCH /confirmation` confirms blocks as they are stored, or takes that back.
 */
export const entryConfirmationEndpoints: Endpoint[] = [
  {
    path: '/confirmation-overview',
    method: 'get',
    handler: async (request): Promise<Response> => {
      if (!(await mayUpdateEntry(request, COLLECTION))) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
      }
      const { docs } = await request.payload.find({
        collection: COLLECTION,
        depth: 0,
        pagination: false,
        select: { timeslot: true, confirmationStatus: true, cancelledAt: true },
      });
      const days = new Map<string, ConfirmationOverviewDay>();
      for (const entry of docs) {
        if (isCancelled(entry)) continue;
        const { date } = confirmableValuesOf(entry);
        const day = days.get(date) ?? { date, total: 0, provisional: 0 };
        day.total += 1;
        if (entry.confirmationStatus !== 'confirmed') day.provisional += 1;
        days.set(date, day);
      }
      return Response.json({
        days: [...days.values()].toSorted((a, b) => a.date.localeCompare(b.date)),
      } satisfies EntryConfirmationOverview);
    },
  },
  {
    path: '/:id/confirmation-changes',
    method: 'post',
    handler: async (request): Promise<Response> => {
      const entry = await resolveEntry(request);
      if (entry instanceof Response) return entry;
      const form = formValuesSchema.safeParse(await request.json?.().catch(() => ({})));
      if (!form.success) return Response.json({ error: 'Invalid request' }, { status: 400 });

      const stored = await request.payload.findByID({
        collection: COLLECTION,
        id: entry.id,
        depth: 0,
        // the confirmed values are hidden from every other reader
        showHiddenFields: true,
      });
      const confirmed = stored.confirmedValues as ConfirmedValues | null | undefined;
      if (confirmed === null || confirmed === undefined) {
        return Response.json({ changes: [] } satisfies EntryConfirmationChanges);
      }
      const values = confirmableValuesOf({
        timeslot: form.data.timeslot ?? stored.timeslot,
        location: form.data.location === undefined ? stored.location : form.data.location,
        quartiere: form.data.quartiere === undefined ? stored.quartiere : form.data.quartiere,
      });
      const changes = await Promise.all(
        changedValues(confirmed, values).map(async (field) => ({
          field,
          from: await readable(request, field, confirmed),
          to: await readable(request, field, values),
        })),
      );
      return Response.json({ changes } satisfies EntryConfirmationChanges);
    },
  },
  {
    path: '/confirmation',
    method: 'patch',
    handler: async (request): Promise<Response> => {
      if (!(await mayUpdateEntry(request, COLLECTION))) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
      }
      const change = confirmationSchema.safeParse(await request.json?.().catch(() => ({})));
      if (!change.success) return Response.json({ error: 'Invalid request' }, { status: 400 });

      request.context[ENTRY_CONFIRMATION_CONTEXT] = change.data.confirmed;
      const { docs, errors } = await request.payload.update({
        collection: COLLECTION,
        where: { id: { in: change.data.ids } },
        data: {},
        depth: 0,
        // the required texts are checked in the language every entry has
        locale: 'de',
        req: request,
        // the rule is checked above, and the fields are closed to everything but this
        overrideAccess: true,
      });
      if (errors.length > 0) {
        request.payload.logger.warn(
          { 'camp_schedule_entry.ids': errors.map(({ id }) => id), errors },
          'Some programme blocks could not be confirmed',
        );
      }
      return Response.json({
        entries: docs.map(({ id, confirmationStatus, confirmedAt, confirmedBy }) => ({
          id,
          confirmationStatus: confirmationStatus ?? null,
          confirmedAt: confirmedAt ?? null,
          confirmedBy: confirmedBy ?? null,
        })),
        failed: errors.length,
      } satisfies EntryConfirmationResult);
    },
  },
];
