import { recordAdminModeEvent } from '@/features/next-auth/admin-mode/admin-mode-events';
import { takeAdminModeRequest } from '@/features/next-auth/admin-mode/admin-mode-request';
import type {
  AdminSessionOwner,
  OpenAdminSession,
} from '@/features/next-auth/admin-mode/admin-sessions';
import {
  endAdminSession,
  findOpenAdminSession,
  noteAdminSessionCountry,
  startAdminSession,
} from '@/features/next-auth/admin-mode/admin-sessions';
import type { LoginOrigin } from '@/features/next-auth/login-audit/login-origin';
import { describeOrigin } from '@/features/next-auth/login-audit/login-origin';
import { holdsAdminModeRole } from '@/features/payload-cms/payload-cms/access-rules/admin-mode-groups';
import { createLogger } from '@/utils/server-logger';
import type { JWT } from 'next-auth/jwt';
import { headers } from 'next/headers';

const logger = createLogger('admin-mode');

/**
 * Opens admin mode for a login the admin panel asked for, see `admin-mode-request.ts`, when the
 * person holds a role it is for. A login never fails because of it: without a request, a role or
 * Postgres it goes on without admin mode.
 *
 * @returns the id for the token, or nothing
 */
export const openAdminModeOfLogin = async (
  owner: AdminSessionOwner,
  groupIds: readonly number[],
): Promise<string | undefined> => {
  if (!(await takeAdminModeRequest())) return undefined;
  if (!holdsAdminModeRole(groupIds)) {
    logger.info('Admin mode was asked for by somebody without a role it opens', {
      'auth.user_uuid': owner.userId,
    });
    return undefined;
  }
  try {
    return await startAdminSession(owner);
  } catch (error: unknown) {
    logger.error('Could not open admin mode, the login goes on without it', {
      error,
      'auth.user_uuid': owner.userId,
    });
    return undefined;
  }
};

/** Where the request comes from; nothing outside a request. */
const originOfRequest = async (): Promise<LoginOrigin | undefined> => {
  try {
    return await describeOrigin(await headers());
  } catch {
    return undefined;
  }
};

/**
 * Notices when an admin session is used from another country than its login: an entry, and the
 * full admins are told. The session goes on; a phone that roams or a VPN is no reason to end it.
 * The new country counts from then on, so a trip is announced once.
 */
const checkCountry = async (session: OpenAdminSession): Promise<void> => {
  const origin = await originOfRequest();
  const country = origin?.country;
  if (origin === undefined || country === undefined) return;
  if (session.country === undefined || country === session.country) return;
  logger.warn('An admin session was used from another country than its login', {
    'auth.admin_session_id': session.id,
    'auth.user_uuid': session.userId,
  });
  await noteAdminSessionCountry(session.id, country);
  await recordAdminModeEvent('admin-mode-country-changed', session, {}, undefined, {
    from: session.country,
    to: country,
  });
  // late, like the `jwt` callback: the Payload config imports this module through its auth
  // strategy
  const [{ alertFullAdmins }, { getPayload }, { default: config }] = await Promise.all([
    import('@/features/next-auth/login-audit/login-watch'),
    import('payload'),
    import('@payload-config'),
  ]);
  await alertFullAdmins(
    await getPayload({ config }),
    {
      userId: session.userId,
      userName: session.userName,
      sessionId: session.appSessionId,
      origin,
      at: new Date(),
    },
    ['country-changed'],
  );
};

/**
 * The open admin session of a token, if it has one. A session whose person Cevi.DB no longer gives
 * any role it is for ends here, whatever was taken away.
 */
export const findAdminSessionOfToken = async (
  token: JWT,
): Promise<OpenAdminSession | undefined> => {
  const { admin_session_id: id, uuid: userId, session_id: appSessionId } = token;
  if (id === undefined || userId === undefined || appSessionId === undefined) return undefined;
  const session = await findOpenAdminSession(id, { userId, appSessionId }, (used) =>
    checkCountry(used).catch((error: unknown) => {
      logger.error('Could not check the country of an admin session', {
        error,
        'auth.admin_session_id': used.id,
      });
    }),
  );
  if (session === undefined) return undefined;
  if (!holdsAdminModeRole(token.group_ids ?? [])) {
    await endAdminSession(id, 'role-lost').catch((error: unknown) => {
      logger.warn('Could not end the admin session of somebody who lost their roles', {
        error,
        'auth.admin_session_id': id,
      });
    });
    return undefined;
  }
  return session;
};

/** Ends the admin session of a token, if it has one; a failure is logged. */
export const endAdminModeOfToken = async (
  token: JWT,
  reason: 'ended' | 'logout',
): Promise<void> => {
  if (token.admin_session_id === undefined) return;
  try {
    await endAdminSession(token.admin_session_id, reason);
  } catch (error: unknown) {
    logger.error('Could not end an admin session', {
      error,
      'auth.admin_session_id': token.admin_session_id,
    });
  }
};
