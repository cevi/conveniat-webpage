import { environmentVariables } from '@/config/environment-variables';
import { hasAdminOrWebAccess } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { areaOf } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  auditActorOf,
  withAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import type { Endpoint, PayloadHandler, PayloadRequest } from 'payload';

/** The entity the audit log names the session by. */
export const CEVI_DATABASE_SESSION_ENTITY = 'globals/registration-management';

/** Who may see the state of the Cevi.DB session, and replace, check or delete its cookie. */
export const canManageCeviDatabaseSession = ({ req }: { req: PayloadRequest }): boolean =>
  environmentVariables.FEATURE_ENABLE_REGISTRATION_MANAGEMENT && hasAdminOrWebAccess({ req });

const forManagers =
  (handler: PayloadHandler): PayloadHandler =>
  (request) =>
    canManageCeviDatabaseSession({ req: request })
      ? handler(request)
      : new Response(undefined, { status: 403 });

/** Uses the session once, as the keep-alive does, and answers with what that found. */
const checkSession: PayloadHandler = async ({ payload }) => {
  const { keepCeviDatabaseSessionAlive } =
    await import('@/features/payload-cms/payload-cms/utils/cevidb-session-keepalive');
  const { redis } = await import('@/lib/db/redis');
  return Response.json({ state: await keepCeviDatabaseSessionAlive(payload, redis) });
};

/**
 * Deletes the cookie. The entry in the audit log is written here, because the field reads as empty
 * before and after, so the log would see a save that changed nothing.
 */
const deleteCookie: PayloadHandler = async (request) => {
  await withAuditEvent(
    {
      ...auditActorOf(request),
      area: areaOf(CEVI_DATABASE_SESSION_ENTITY),
      action: 'deleted',
      entity: CEVI_DATABASE_SESSION_ENTITY,
      details: { fields: ['browserCookie'] },
    },
    () =>
      request.payload.updateGlobal({
        slug: 'registration-management',
        data: { browserCookie: '' },
        context: { internal: true },
      }),
  );
  return Response.json({});
};

export const ceviDatabaseSessionEndpoints: Endpoint[] = [
  { path: '/check', method: 'post', handler: forManagers(checkSession) },
  { path: '/delete-cookie', method: 'post', handler: forManagers(deleteCookie) },
];
