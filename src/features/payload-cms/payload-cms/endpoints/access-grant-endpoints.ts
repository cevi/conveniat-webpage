import { environmentVariables } from '@/config/environment-variables';
import {
  isRoleTarget,
  parseAccessGrant,
  toRoleTarget,
} from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import { isGrantable } from '@/features/payload-cms/payload-cms/access-rules/apply-access-grants';
import { refreshAccessGrants } from '@/features/payload-cms/payload-cms/access-rules/refresh-access-grants';
import { ROLE_LABELS } from '@/features/payload-cms/payload-cms/access-rules/role-labels';
import {
  getFixedRoleGroupIds,
  GRANTABLE_ROLES,
  isFullAdmin,
  Roles,
} from '@/features/payload-cms/payload-cms/access-rules/roles';
import type {
  AuditDetails,
  NewAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/audit-events';
import {
  auditActorOf,
  withAuditEvent,
} from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import { refreshAdminPanelAccess } from '@/features/payload-cms/payload-cms/initialization/refresh-admin-panel-access';
import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import { ACCESS_LEVELS } from '@/features/payload-cms/payload-cms/utils/access-levels';
import {
  ACCESS_OVERVIEW_GROUP_PARAMETER,
  ACCESS_OVERVIEW_TAB_PARAMETER,
  listAdminEntities,
} from '@/features/payload-cms/payload-cms/utils/admin-entity-access';
import { findCeviDatabaseGroup } from '@/features/payload-cms/payload-cms/utils/cevidb-group';
import { queueBackgroundEmail } from '@/features/payload-cms/payload-cms/utils/email-outbox';
import { levelLabels } from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import { formatUserFullName } from '@/utils/format-user-name';
import type { PayloadHandler, PayloadRequest } from 'payload';
import { z } from 'zod';

/** Why a change was refused, which the browser puts into words. */
export type AccessGrantRefusal = 'forbidden' | 'invalid' | 'unknown_group';

const refuse = (reason: AccessGrantRefusal, status: number): Response =>
  Response.json({ reason }, { status });

/**
 * Whether a request comes from a page of this site. The login cookie alone does not tell: a
 * browser also sends it along for a page on another subdomain.
 */
const isFromThisSite = (request: PayloadRequest): boolean => {
  const origin = request.headers.get('origin');
  if (origin === new URL(environmentVariables.APP_HOST_URL).origin) return true;
  request.payload.logger.warn(
    { 'http.request.header.origin': origin },
    'Refused to change access rights for a page of another site',
  );
  return false;
};

/** Our own page never gets this answer, so it carries no reason to put into words. */
const refuseOtherSite = (): Response => Response.json({}, { status: 403 });

const groupIdSchema = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

const giveSchema = z.object({
  groupId: z.number().int().positive(),
  rights: z
    .array(
      z.union([
        z.object({ entry: z.string(), level: z.enum(ACCESS_LEVELS) }),
        z.object({ role: z.enum(GRANTABLE_ROLES) }),
      ]),
    )
    .min(1)
    .max(200),
});

interface GrantChange {
  target: string;
  level: AccessLevel | undefined;
}

const isKnownEntry = (entry: string, { payload }: PayloadRequest): boolean =>
  payload.config.collections.some(
    (config) => entry === `collections/${config.slug}` && isGrantable(config),
  ) ||
  payload.config.globals.some(
    (config) => entry === `globals/${config.slug}` && isGrantable(config),
  );

/** A right in German, the language of the mails the system sends to the organisation. */
const describeChange = ({ target, level }: GrantChange, request: PayloadRequest): string => {
  const role = Object.values(Roles).find((candidate) => toRoleTarget(candidate) === target);
  if (role !== undefined) return `Rolle «${ROLE_LABELS[role].de}»`;
  const { config } = request.payload;
  const entity = listAdminEntities(config, request.i18n).find(
    (candidate) => `${candidate.type}/${candidate.slug}` === target,
  );
  return `${entity?.label ?? target}: ${level === undefined ? '' : levelLabels[level].de}`;
};

/**
 * Tells every full admin about a change, so none happens unseen, whoever's account made it. A mail
 * that cannot be queued does not undo the change; the log line holds it as well.
 */
const tellFullAdmins = async (
  request: PayloadRequest,
  action: 'given' | 'removed',
  group: { groupId: number; name: string },
  changes: GrantChange[],
): Promise<void> => {
  const { payload, user } = request;
  try {
    const { docs } = await payload.find({
      collection: 'users',
      where: { 'groups.id': { in: getFixedRoleGroupIds(Roles.FullAdmin) } },
      depth: 0,
      pagination: false,
      select: { email: true },
    });
    if (docs.length === 0) return;

    const actor =
      user?.collection === 'users'
        ? formatUserFullName(user.fullName, user.nickname ?? undefined)
        : '';
    const url = `${environmentVariables.APP_HOST_URL}/admin/access-overview?${ACCESS_OVERVIEW_TAB_PARAMETER}=groups&${ACCESS_OVERVIEW_GROUP_PARAMETER}=${group.groupId}`;
    await queueBackgroundEmail(payload, {
      to: docs.map((admin) => admin.email),
      subject:
        action === 'given'
          ? `Zugriffsrechte vergeben: ${group.name}`
          : `Zugriffsrechte entfernt: ${group.name}`,
      text: [
        action === 'given'
          ? `${actor} hat der Cevi.DB-Gruppe «${group.name}» (${group.groupId}) Rechte gegeben:`
          : `${actor} hat der Cevi.DB-Gruppe «${group.name}» (${group.groupId}) Rechte entzogen:`,
        ...changes.map((change) => `- ${describeChange(change, request)}`),
        '',
        `Alle Rechte der Gruppe: ${url}`,
        '',
        'Diese Mail geht an alle Full Admins.',
      ].join('\n'),
    });
  } catch (error: unknown) {
    payload.logger.error(
      { err: error, 'cevidb.group_id': group.groupId },
      'Could not queue the mail about a changed access right',
    );
  }
};

/**
 * Brings the chats of the people in a group in line with a role the group got or lost: announcement
 * channels and forum topics can be for a role, and who is in them is stored per person.
 */
const syncChatsOfGroup = async ({ payload }: PayloadRequest, groupId: number): Promise<void> => {
  try {
    const { docs } = await payload.find({
      collection: 'users',
      where: { 'groups.id': { equals: groupId } },
      depth: 0,
      pagination: false,
      select: { cevi_db_uuid: true },
    });
    for (const { id } of docs) {
      await payload.jobs.queue({
        task: 'syncNewUserAnnouncementChats',
        input: { userId: id },
      });
    }
  } catch (error: unknown) {
    payload.logger.error(
      { err: error, 'cevidb.group_id': groupId },
      'Could not queue the chat sync of a group whose role changed',
    );
  }
};

/** Puts a change into force, and on record. */
const applyChange = async (
  request: PayloadRequest,
  action: 'given' | 'removed',
  group: { groupId: number; name: string },
  changes: GrantChange[],
): Promise<void> => {
  const { payload, user } = request;
  for (const { target, level } of changes) {
    payload.logger.info(
      {
        'access_grant.action': action,
        'access_grant.target': target,
        'access_grant.level': level,
        'cevidb.group_id': group.groupId,
        'user.id': user?.id,
      },
      'Changed an access right',
    );
  }
  await refreshAccessGrants(payload);
  // before the write to the users, which can fail while the right already works
  await tellFullAdmins(request, action, group, changes);
  if (changes.some(({ target }) => isRoleTarget(target))) {
    await syncChatsOfGroup(request, group.groupId);
  }
  await refreshAdminPanelAccess(payload);
};

/** The entry of the audit log about one right of a group. */
const auditedRight = (
  request: PayloadRequest,
  action: 'right-given' | 'right-removed',
  group: { groupId: number; name: string },
  details: AuditDetails,
): NewAuditEvent => ({
  ...auditActorOf(request),
  area: 'access',
  action,
  entity: 'collections/access-grants',
  targetId: String(group.groupId),
  targetName: group.name,
  details,
});

/** `GET /api/access-grants/group/:groupId`: the group an admin is about to give a right. */
export const findGrantGroupHandler: PayloadHandler = async (request) => {
  if (!isFullAdmin({ req: request })) return refuse('forbidden', 403);
  const groupId = groupIdSchema.safeParse(request.routeParams?.['groupId']);
  if (!groupId.success) return refuse('invalid', 400);
  const group = await findCeviDatabaseGroup(groupId.data, request.payload);
  return group === undefined ? refuse('unknown_group', 404) : Response.json(group);
};

/** `POST /api/access-grants/give`: gives a group rights, or changes the level of ones it has. */
export const giveAccessGrantsHandler: PayloadHandler = async (request) => {
  const { payload, user } = request;
  if (!isFullAdmin({ req: request }) || !user) return refuse('forbidden', 403);
  if (!isFromThisSite(request)) return refuseOtherSite();
  const body: unknown = await request.json?.().catch(() => {});
  const parsed = giveSchema.safeParse(body);
  if (!parsed.success) return refuse('invalid', 400);

  const { groupId, rights } = parsed.data;
  const changes = rights.map((right): GrantChange =>
    'role' in right
      ? { target: toRoleTarget(right.role), level: undefined }
      : { target: right.entry, level: right.level },
  );
  const areKnown = rights.every((right) => 'role' in right || isKnownEntry(right.entry, request));
  const isRepeated = new Set(changes.map(({ target }) => target)).size < changes.length;
  if (!areKnown || isRepeated) return refuse('invalid', 400);

  const group = await findCeviDatabaseGroup(groupId, payload);
  if (group === undefined) return refuse('unknown_group', 404);

  const { docs: existing } = await payload.find({
    collection: 'access-grants',
    where: { groupId: { equals: groupId } },
    depth: 0,
    pagination: false,
  });
  const changed: GrantChange[] = [];
  try {
    for (const { target, level } of changes) {
      const current = existing.find((grant) => grant.target === target);
      const previousLevel = current?.level ?? undefined;
      if (current !== undefined && previousLevel === level) continue;
      const data = {
        groupId,
        groupName: group.name,
        target,
        ...(level === undefined ? {} : { level }),
        grantedBy: String(user.id),
      };
      await withAuditEvent(
        auditedRight(request, 'right-given', group, {
          right: target,
          ...(previousLevel === undefined ? {} : { from: previousLevel }),
          ...(level === undefined ? {} : { to: level }),
        }),
        async () =>
          current === undefined
            ? payload.create({ collection: 'access-grants', data })
            : payload.update({ collection: 'access-grants', id: current.id, data }),
      );
      changed.push({ target, level });
    }
  } finally {
    // the rights stored before a write that failed work as well, so they are logged and mailed too
    if (changed.length > 0) await applyChange(request, 'given', group, changed);
  }
  return Response.json({ changed: changed.length });
};

/** `POST /api/access-grants/remove/:id`: takes a right away again. */
export const removeAccessGrantHandler: PayloadHandler = async (request) => {
  const { payload } = request;
  if (!isFullAdmin({ req: request })) return refuse('forbidden', 403);
  if (!isFromThisSite(request)) return refuseOtherSite();
  const id = request.routeParams?.['id'];
  if (typeof id !== 'string') return refuse('invalid', 400);

  const { docs: found } = await payload.find({
    collection: 'access-grants',
    where: { id: { equals: id } },
    depth: 0,
    limit: 1,
  });
  const [stored] = found;
  // somebody else took it away first, which leaves nothing to do
  if (stored === undefined) return Response.json({ changed: 0 });

  const grant = parseAccessGrant(stored);
  const level = grant?.kind === 'entry' ? grant.level : undefined;
  const group = { groupId: stored.groupId, name: stored.groupName };
  const { docs: removed } = await withAuditEvent(
    auditedRight(request, 'right-removed', group, {
      right: stored.target,
      ...(level === undefined ? {} : { from: level }),
    }),
    async () => {
      const result = await payload.delete({
        collection: 'access-grants',
        where: { id: { equals: id } },
        depth: 0,
      });
      // a delete by query reports what it could not delete instead of throwing
      const [failure] = result.errors;
      if (failure !== undefined) {
        throw new Error('Could not take an access right away', { cause: failure });
      }
      return result;
    },
    ({ docs }) => docs.length === 0,
  );
  if (removed.length === 0) return Response.json({ changed: 0 });
  await applyChange(request, 'removed', group, [{ target: stored.target, level }]);
  return Response.json({ changed: 1 });
};
