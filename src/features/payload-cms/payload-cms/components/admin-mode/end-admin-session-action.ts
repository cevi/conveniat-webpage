'use server';

import {
  endAdminSession,
  findAdminSessionOwner,
} from '@/features/next-auth/admin-mode/admin-sessions';
import { getRolesOfGroups, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { getCachedSession } from '@/utils/auth';
import { createLogger } from '@/utils/server-logger';
import { z } from 'zod';

/*
 * Server action of the list of admin sessions in the admin panel. Payload admin components cannot
 * reach tRPC, which is why it exists; the app never calls it.
 */

const logger = createLogger('admin-mode');

const idSchema = z.string().uuid();

export type EndAdminSessionResult = { ok: true } | { ok: false; reason: 'forbidden' | 'failed' };

/**
 * Ends an admin session from the list. A server action is a public endpoint, so it reads the
 * acting person from the request itself: somebody in admin mode ends their own sessions, a full
 * admin in admin mode everybody's. The audit entry names the full admin who ended somebody else's.
 */
export const endAdminSessionAction = async (id: string): Promise<EndAdminSessionResult> => {
  const session = await getCachedSession();
  const actor = session?.user;
  const actorId = actor?.uuid;
  if (actor?.admin_mode_until === undefined || actorId === undefined) {
    return { ok: false, reason: 'forbidden' };
  }

  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { ok: false, reason: 'failed' };

  try {
    const owner = await findAdminSessionOwner(parsed.data);
    if (owner === undefined) return { ok: false, reason: 'failed' };
    const actorRoles = getRolesOfGroups(actor.group_ids ?? []);
    const isOwn = owner === actorId;
    if (!isOwn && !actorRoles.includes(Roles.FullAdmin)) return { ok: false, reason: 'forbidden' };

    await endAdminSession(
      parsed.data,
      'revoked',
      isOwn ? undefined : { userId: actorId, userName: actor.name ?? '', roles: actorRoles },
    );
    return { ok: true };
  } catch (error: unknown) {
    logger.error('Could not end an admin session from the list', {
      error,
      'auth.admin_session_id': parsed.data,
      'auth.user_uuid': actorId,
    });
    return { ok: false, reason: 'failed' };
  }
};
