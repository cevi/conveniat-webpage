'use server';

import {
  createUserBlock,
  deleteUserBlock,
  findUserBlock,
} from '@/features/next-auth/user-blocks/user-blocks';
import { isFullAdmin } from '@/features/payload-cms/payload-cms/access-rules/roles';
import {
  auditActorOf,
  withAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import { toDisplayName } from '@/features/payload-cms/payload-cms/utils/user-display-name';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { headers } from 'next/headers';
import type { PayloadRequest } from 'payload';
import { createLocalReq, getPayload } from 'payload';
import { z } from 'zod';

/*
 * Server actions of the admin panel that block a person from the app and unblock them. Payload
 * admin components cannot reach tRPC, which is why they exist; the app never calls them.
 */

const logger = createLogger('user-blocks');

const blockSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().trim().min(1).max(500),
});
const unblockSchema = z.number().int();

/** What the admin panel shows of a block. */
export interface ShownUserBlock {
  ceviDbUuid: number;
  reason: string;
  createdAt: Date;
  blockedByName: string;
}

/**
 * The request of a full admin, or nothing. A server action is a public endpoint, so it resolves
 * the admin from the request cookies itself; without admin mode nobody counts as one.
 */
const requestOfFullAdmin = async (): Promise<PayloadRequest | undefined> => {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: await headers() });
  if (!user) return undefined;
  const request = await createLocalReq({ user }, payload);
  return isFullAdmin({ req: request }) ? request : undefined;
};

/** Blocks a person from everything that needs a login, until somebody unblocks them. */
export const blockUserAction = async (
  input: z.input<typeof blockSchema>,
): Promise<ShownUserBlock | undefined> => {
  const request = await requestOfFullAdmin();
  const parsed = blockSchema.safeParse(input);
  if (request === undefined || !parsed.success) return undefined;
  const { userId, reason } = parsed.data;
  if (userId === String(request.user?.id)) return undefined;

  try {
    const person = await request.payload.findByID({ collection: 'users', id: userId, depth: 0 });
    const ceviDatabaseId = person.cevi_db_uuid;
    if (typeof ceviDatabaseId !== 'number') return undefined;

    const actor = auditActorOf(request);
    const block = await withAuditEvent(
      {
        ...actor,
        area: 'access',
        action: 'user-blocked',
        entity: 'collections/users',
        targetId: userId,
      },
      () =>
        createUserBlock({
          ceviDbUuid: ceviDatabaseId,
          userName: toDisplayName(person),
          reason,
          blockedByName: actor.actorName,
        }),
    );
    logger.info('Blocked a person', { 'user.id': userId, 'auth.user_uuid': actor.actorId });
    return {
      ceviDbUuid: block.ceviDbUuid,
      reason: block.reason,
      createdAt: block.createdAt,
      blockedByName: block.blockedByName,
    };
  } catch (error: unknown) {
    logger.error('Could not block a person', { error, 'user.id': userId });
    return undefined;
  }
};

/**
 * Lets a blocked person log in again. By the Cevi.DB id, because the user may have been merged
 * into another one since.
 *
 * @returns whether they are unblocked now
 */
export const unblockUserAction = async (ceviDatabaseId: number): Promise<boolean> => {
  const request = await requestOfFullAdmin();
  const parsed = unblockSchema.safeParse(ceviDatabaseId);
  if (request === undefined || !parsed.success) return false;

  try {
    // somebody else may have been quicker, and nothing happened then that an entry could be about
    if ((await findUserBlock(parsed.data)) === null) return true;
    const { docs } = await request.payload.find({
      collection: 'users',
      where: { cevi_db_uuid: { equals: parsed.data } },
      limit: 1,
      depth: 0,
      select: {},
    });
    const userId = docs[0]?.id;
    const actor = auditActorOf(request);
    await withAuditEvent(
      {
        ...actor,
        area: 'access',
        action: 'user-unblocked',
        entity: 'collections/users',
        ...(userId === undefined ? {} : { targetId: userId }),
      },
      () => deleteUserBlock(parsed.data),
    );
    logger.info('Unblocked a person', { 'user.id': userId, 'auth.user_uuid': actor.actorId });
    return true;
  } catch (error: unknown) {
    logger.error('Could not unblock a person', { error, 'hitobito.person_id': parsed.data });
    return false;
  }
};
