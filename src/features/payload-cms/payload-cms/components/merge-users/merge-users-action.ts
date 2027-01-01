'use server';

import { createUserBlock, findUserBlock } from '@/features/next-auth/user-blocks/user-blocks';
import { isFullAdmin } from '@/features/payload-cms/payload-cms/access-rules/roles';
import {
  auditActorOf,
  withAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import { toDisplayName } from '@/features/payload-cms/payload-cms/utils/user-display-name';
import { mergeUsers } from '@/features/payload-cms/payload-cms/views/merge-users-data';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { headers } from 'next/headers';
import type { PayloadRequest } from 'payload';
import { createLocalReq, getPayload } from 'payload';
import { z } from 'zod';

/*
 * Server action of the merge page in the admin panel. Payload admin components cannot reach
 * tRPC, which is why it exists; the app never calls it.
 */

const logger = createLogger('merge-users');

// MongoDB finds a user by an id in capitals too, and the checks below compare ids as text
const userIdSchema = z.string().min(1).toLowerCase();
const mergeSchema = z.object({ sourceId: userIdSchema, targetId: userIdSchema });

export type MergeUsersResult = { ok: true } | { ok: false; reason: 'forbidden' | 'failed' };

/**
 * Blocks both Cevi.DB ids of a person when one of them is blocked. The user that stays keeps its
 * own id and gets the MCP keys and devices of the other, and either id can still log in.
 */
const shareBlock = async (
  request: PayloadRequest,
  sourceId: string,
  targetId: string,
): Promise<void> => {
  const [source, target] = await Promise.all(
    [sourceId, targetId].map((id) =>
      request.payload.findByID({ collection: 'users', id, depth: 0 }),
    ),
  );
  const sourceCeviId = source?.cevi_db_uuid;
  const targetCeviId = target?.cevi_db_uuid;
  if (!source || !target) return;
  // a target without an id takes over the one of the source, and its block with it
  if (typeof sourceCeviId !== 'number' || typeof targetCeviId !== 'number') return;

  const [sourceBlock, targetBlock] = await Promise.all([
    findUserBlock(sourceCeviId),
    findUserBlock(targetCeviId),
  ]);
  const block = sourceBlock ?? targetBlock;
  if (block === null || (sourceBlock !== null && targetBlock !== null)) return;
  if (targetId === String(request.user?.id)) throw new Error('Nobody can block themselves');

  const [other, otherCeviId] =
    sourceBlock === null ? [source, sourceCeviId] : [target, targetCeviId];
  await withAuditEvent(
    {
      ...auditActorOf(request),
      area: 'access',
      action: 'user-blocked',
      entity: 'collections/users',
      targetId: other.id,
    },
    () =>
      createUserBlock({
        ceviDbUuid: otherCeviId,
        userName: toDisplayName(other),
        reason: block.reason,
        blockedByName: block.blockedByName,
      }),
  );
};

/**
 * Merges one user into another and deletes the first. A server action is a public endpoint, so
 * it resolves the admin from the request cookies itself; only full admins may merge.
 */
export const mergeUsersAction = async (
  input: z.input<typeof mergeSchema>,
): Promise<MergeUsersResult> => {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: await headers() });
  if (!user) return { ok: false, reason: 'forbidden' };
  const request = await createLocalReq({ user }, payload);
  if (!isFullAdmin({ req: request })) return { ok: false, reason: 'forbidden' };

  const parsed = mergeSchema.safeParse(input);
  // merging the account one is logged in with would delete it under the running session
  if (!parsed.success || parsed.data.sourceId === parsed.data.targetId) {
    return { ok: false, reason: 'failed' };
  }
  const { sourceId, targetId } = parsed.data;
  if (sourceId === String(user.id)) return { ok: false, reason: 'failed' };

  const attributes = {
    'merge.source_user_uuid': sourceId,
    'merge.target_user_uuid': targetId,
    'auth.user_uuid': String(user.id),
  };
  try {
    await shareBlock(request, sourceId, targetId);
    await withAuditEvent(
      {
        ...auditActorOf(request),
        area: 'access',
        action: 'users-merged',
        entity: 'collections/users',
        targetId,
        details: { mergedUser: sourceId },
      },
      async () => mergeUsers(payload, sourceId, targetId),
    );
    logger.info('Merged two users', attributes);
    return { ok: true };
  } catch (error: unknown) {
    logger.error('Merging two users failed', { ...attributes, error });
    return { ok: false, reason: 'failed' };
  }
};
