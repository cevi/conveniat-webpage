import { toDisplayName } from '@/features/payload-cms/payload-cms/utils/user-display-name';
import type { BasePayload } from 'payload';

/**
 * Takes the email out of every stored `displayName`. The title of a user is stored, and everyone
 * who reads names reads and searches it, so it must not hold more than the name.
 *
 * On the raw collection, because `payload.update` would run the Postgres mirror and the other
 * hooks once per user.
 *
 * @param payload The Payload instance.
 * @returns How many users changed.
 */
export const refreshUserDisplayNames = async (payload: BasePayload): Promise<number> => {
  const users = payload.db.collections['users']?.collection;
  if (users === undefined) return 0;

  const stored = await users
    .find({ displayName: /@/ }, { projection: { fullName: 1, nickname: 1 } })
    .toArray();
  if (stored.length === 0) return 0;

  const { modifiedCount } = await users.bulkWrite(
    stored.map(({ _id, ...user }) => ({
      updateOne: { filter: { _id }, update: { $set: { displayName: toDisplayName(user) } } },
    })),
  );
  return modifiedCount;
};
