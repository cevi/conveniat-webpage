import { getBlockedCeviDatabaseIds } from '@/features/next-auth/user-blocks/user-blocks';
import type { BasePayload } from 'payload';

/** The users a full admin blocked from the app, for what picks its recipients by user. */
export const findBlockedUserIds = async (payload: BasePayload): Promise<Set<string>> => {
  const blocked = await getBlockedCeviDatabaseIds();
  if (blocked.size === 0) return new Set();
  const { docs } = await payload.find({
    collection: 'users',
    where: { cevi_db_uuid: { in: [...blocked] } },
    pagination: false,
    depth: 0,
    select: {},
    // the devices of a user in the trash are still there
    trash: true,
  });
  return new Set(docs.map(({ id }) => id));
};
