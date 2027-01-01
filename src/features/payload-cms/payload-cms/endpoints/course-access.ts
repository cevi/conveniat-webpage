import {
  canManageHelperShifts,
  hasAdminOrWebAccess,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { PayloadRequest } from 'payload';

/**
 * Whether the request may read or change the enrolments of a course of this collection: the
 * Schichteinsätze belong to whoever plans them, the Helferpool included, the Programmblöcke to
 * the admins and the web core team.
 */
export const canManageCourseEnrolments = (
  request: PayloadRequest,
  collection: 'helper-shifts' | 'camp-schedule-entry',
): boolean =>
  collection === 'helper-shifts'
    ? canManageHelperShifts({ req: request })
    : hasAdminOrWebAccess({ req: request });

/** The collection a course endpoint was called on, read off its path. */
export const courseCollectionOf = (
  url: string | undefined,
): 'helper-shifts' | 'camp-schedule-entry' =>
  typeof url === 'string' && url.includes('camp-schedule-entry')
    ? 'camp-schedule-entry'
    : 'helper-shifts';

/** Whether the request may change blocks or shifts, by the collection's own rule. */
export const mayUpdateEntry = async (
  request: PayloadRequest,
  collection: 'helper-shifts' | 'camp-schedule-entry',
): Promise<boolean> =>
  request.user !== null &&
  (await request.payload.collections[collection].config.access.update({ req: request })) === true;

/**
 * The block or shift a request is about, or the answer that refuses it, for the endpoints that
 * change an entry and tell people about it.
 */
export const resolveEntry = async (
  request: PayloadRequest,
): Promise<{ id: string; type: 'PROGRAM' | 'SHIFT' } | Response> => {
  const collection = courseCollectionOf(request.url);
  // the collection's own rule, so whoever may move an entry may also tell people about it
  if (!(await mayUpdateEntry(request, collection)))
    return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const id = (request.routeParams as { id?: string } | undefined)?.id;
  if (id === undefined || id === '') {
    return Response.json({ error: 'Missing entry id' }, { status: 400 });
  }
  return { id, type: collection === 'helper-shifts' ? 'SHIFT' : 'PROGRAM' };
};
