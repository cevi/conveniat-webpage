import type {
  AuditAction,
  AuditDetails,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { SESSION_ENTITY } from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import { recordAuditEventIfPossible } from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';

/** Whoever acted on an admin session other than its owner, such as a full admin ending it. */
export interface AdminModeActor {
  userId: string;
  userName: string;
  roles: string[];
}

/** The admin session an entry is about. */
interface AdminModeSubject {
  userId: string;
  userName: string;
  appSessionId: string;
  /** the roles its owner held, where they are known */
  roles?: string[];
}

/**
 * Writes an entry about admin mode, on the app session it belongs to, so the entries of a session
 * list its login, its admin mode and its end together. A failure is only logged.
 */
export const recordAdminModeEvent = async (
  action: Extract<
    AuditAction,
    'admin-mode-started' | 'admin-mode-ended' | 'admin-mode-country-changed'
  >,
  subject: AdminModeSubject,
  login: NonNullable<AuditDetails['login']>,
  actor?: AdminModeActor,
  extra: Pick<AuditDetails, 'from' | 'to'> = {},
): Promise<void> => {
  await recordAuditEventIfPossible({
    actorId: actor?.userId ?? subject.userId,
    actorName: actor?.userName ?? subject.userName,
    actorRoles: actor?.roles ?? subject.roles ?? [],
    channel: 'login',
    area: 'login',
    action,
    entity: SESSION_ENTITY,
    targetId: subject.appSessionId,
    ...(actor === undefined ? {} : { targetName: subject.userName }),
    details: { login, ...extra },
  });
};
