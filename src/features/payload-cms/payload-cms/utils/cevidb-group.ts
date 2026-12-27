import { Hitobito, HITOBITO_CONFIG } from '@/lib/hitobito';
import type { BasePayload } from 'payload';

/** How long the admin panel waits for Cevi.DB before it goes on without the name of a group. */
const GROUP_NAME_TIMEOUT_MS = 3000;

/**
 * Asks Cevi.DB for the name of a group. A login stores the names of the person's own groups, so
 * this is for a group nobody has logged in from yet. Undefined when there is no such group, or
 * when Cevi.DB does not answer in time.
 */
export const fetchCeviDatabaseGroupName = async (
  groupId: number,
  payload: BasePayload,
): Promise<string | undefined> => {
  try {
    // the JSON:API needs the token only, not the browser session
    const hitobito = Hitobito.create({ ...HITOBITO_CONFIG, browserCookie: '' });
    const name = await hitobito.groups.getGroupName(
      String(groupId),
      AbortSignal.timeout(GROUP_NAME_TIMEOUT_MS),
    );
    return name === '' ? undefined : name;
  } catch (error: unknown) {
    payload.logger.warn(
      { err: error, 'cevidb.group_id': groupId },
      'Could not read the name of a Cevi.DB group',
    );
    return undefined;
  }
};

/** A Cevi.DB group as an admin checks it before giving it a right. */
export interface CeviDatabaseGroupSummary {
  groupId: number;
  name: string;
  /** How many people who have logged in are in the group. */
  memberCount: number;
}

/** Looks a group up among the people who have logged in, then in Cevi.DB; undefined for neither. */
export const findCeviDatabaseGroup = async (
  groupId: number,
  payload: BasePayload,
): Promise<CeviDatabaseGroupSummary | undefined> => {
  const members = await payload.find({
    collection: 'users',
    where: { 'groups.id': { equals: groupId } },
    depth: 0,
    limit: 1,
    select: { groups: true },
  });
  const groups = (members.docs[0]?.groups ?? []) as { id: number; name?: string | null }[];
  const name =
    groups.find((group) => group.id === groupId)?.name ??
    (await fetchCeviDatabaseGroupName(groupId, payload));
  return name === undefined ? undefined : { groupId, name, memberCount: members.totalDocs };
};
