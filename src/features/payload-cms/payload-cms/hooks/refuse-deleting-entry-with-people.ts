import { getValidationMessage } from '@/features/payload-cms/payload-cms/utils/validation-messages';
import type { CampScheduleEntry, HelperShift } from '@/features/payload-cms/payload-types';
import { findAffectedUserIds } from '@/features/schedule/api/notify-entry-change';
import { isShiftOver } from '@/features/schedule/utils/unenrollment-deadline';
import { isCancelled } from '@/utils/cancelled-entry';
import type {
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  PayloadRequest,
} from 'payload';
import { APIError } from 'payload';

type Entry = Pick<CampScheduleEntry | HelperShift, 'id' | 'timeslot' | 'cancelledAt'>;

/**
 * Deleting is for what was entered by mistake: it takes an entry out of the app without a word.
 * One that somebody counts on is cancelled first, which leaves it in the programme and asks
 * whether to tell them.
 */
const refuseWithPeople = async (
  entry: Entry,
  collection: string,
  request: PayloadRequest,
): Promise<void> => {
  if (isCancelled(entry) || isShiftOver(entry.timeslot)) return;
  const isShift = collection === 'helper-shifts';
  const people = await findAffectedUserIds({ id: entry.id, type: isShift ? 'SHIFT' : 'PROGRAM' });
  const count = people.length;
  if (count === 0) return;

  const isOne = count === 1;
  throw new APIError(
    getValidationMessage(request.i18n.language, {
      de: `${String(count)} ${isOne ? 'Person ist' : 'Personen sind'} eingeschrieben oder ${isOne ? 'hat' : 'haben'} eine Erinnerung. Sage den ${isShift ? 'Schichteinsatz' : 'Block'} zuerst ab.`,
      en: `${String(count)} ${isOne ? 'person is' : 'people are'} enrolled or ${isOne ? 'has' : 'have'} a reminder. Cancel the ${isShift ? 'shift' : 'block'} first.`,
      fr: `${String(count)} ${isOne ? 'personne est inscrite ou a' : 'personnes sont inscrites ou ont'} un rappel. Annule d'abord le ${isShift ? 'service' : 'bloc'}.`,
    }),
    409,
    undefined,
    true,
  );
};

/** For "Löschen" in the admin panel, which moves an entry to the trash. */
export const refuseTrashingEntryWithPeople: CollectionBeforeChangeHook<Entry> = async ({
  data,
  originalDoc,
  collection,
  req,
}) => {
  const { deletedAt } = data as { deletedAt?: string | null };
  const wasDeletedAt = (originalDoc as { deletedAt?: string | null } | undefined)?.deletedAt;
  const isTrashed = typeof deletedAt === 'string' && typeof wasDeletedAt !== 'string';
  // scripts and the seed run without a user
  if (isTrashed && originalDoc !== undefined && req.user !== null) {
    await refuseWithPeople(originalDoc, collection.slug, req);
  }
  return data;
};

/** For deleting an entry for good without the trash, which the dialog offers as well. */
export const refuseDeletingEntryWithPeople: CollectionBeforeDeleteHook = async ({
  id,
  collection,
  req,
}) => {
  if (req.user === null) return;
  const entry = await req.payload.findByID({
    collection: collection.slug as 'camp-schedule-entry' | 'helper-shifts',
    id,
    depth: 0,
    disableErrors: true,
    req,
  });
  // one in the trash is not found here: it has passed this question already
  if (entry !== null) await refuseWithPeople(entry, collection.slug, req);
};
