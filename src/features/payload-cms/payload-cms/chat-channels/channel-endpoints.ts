import { isRole } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { ChannelAudience } from '@/features/payload-cms/payload-cms/chat-channels/channel-audience';
import {
  findAudienceUserIds,
  MAX_USERS,
} from '@/features/payload-cms/payload-cms/chat-channels/channel-audience';
import type { PeopleSelection } from '@/features/payload-cms/payload-cms/chat-channels/people-selection';
import { limitToPushSelection } from '@/features/payload-cms/payload-cms/utils/announcement-push-audience';
import { toHofIds } from '@/features/payload-cms/payload-cms/utils/hof-membership';
import prisma from '@/lib/db/prisma';
import type { Endpoint, PayloadHandler, PayloadRequest } from 'payload';

/** A Cevi.DB group an editor can pick as the audience of a channel. */
export interface CeviGroupSuggestion {
  id: number;
  name: string;
  /** How many logged-in users are in the group; 0 for a Hof or function nobody logged in to. */
  members: number;
}

/** Most Höfe and functions the camp has; far more than it will ever have. */
const MAX_SYNCED_GROUPS = 1000;

const TARGET_TYPES = new Set<ChannelAudience['targetType']>([
  'all',
  'roles',
  'cevi_groups',
  'avps',
]);

const toGroupId = (value: unknown): number | undefined => {
  const id = typeof value === 'string' ? Number(value.trim()) : value;
  return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : undefined;
};

/**
 * Every Cevi.DB group the camp knows of, for the group picker of a channel: the groups of the
 * users as of their last login, the groups of the functions and the groups of the Höfe. A group
 * outside these can still be typed in by its ID.
 */
const groupSuggestionsHandler: PayloadHandler = async (request) => {
  const { payload } = request;
  const [users, funktionen, hoefe] = await Promise.all([
    payload.find({
      collection: 'users',
      depth: 0,
      limit: MAX_USERS,
      pagination: false,
      overrideAccess: true,
      select: { groups: true },
    }),
    payload.find({
      collection: 'funktionen',
      depth: 0,
      limit: MAX_SYNCED_GROUPS,
      pagination: false,
      overrideAccess: true,
      select: { groupId: true, groupName: true },
    }),
    payload.find({
      collection: 'hoefe',
      depth: 0,
      limit: MAX_SYNCED_GROUPS,
      pagination: false,
      overrideAccess: true,
      select: { groupId: true, name: true },
    }),
  ]);

  const groups = new Map<number, CeviGroupSuggestion>();
  const add = (id: number | undefined, name: string | null | undefined, member: boolean): void => {
    if (id === undefined) return;
    const known = groups.get(id) ?? { id, name: '', members: 0 };
    if (known.name === '' && typeof name === 'string') known.name = name.trim();
    if (member) known.members += 1;
    groups.set(id, known);
  };

  for (const user of users.docs) {
    const userGroups: unknown[] = Array.isArray(user.groups) ? user.groups : [];
    // a user holding two roles in one group is still one member of it
    const seen = new Set<number>();
    for (const group of userGroups) {
      const { id, name } = (group ?? {}) as { id?: unknown; name?: unknown };
      const groupId = toGroupId(id);
      if (groupId === undefined || seen.has(groupId)) continue;
      seen.add(groupId);
      add(groupId, typeof name === 'string' ? name : undefined, true);
    }
  }
  for (const funktion of funktionen.docs)
    add(toGroupId(funktion.groupId), funktion.groupName, false);
  for (const hof of hoefe.docs) add(toGroupId(hof.groupId), hof.name, false);

  const suggestions = [...groups.values()].toSorted((a, b) => {
    const byName = a.name.localeCompare(b.name, 'de');
    return byName === 0 ? a.id - b.id : byName;
  });
  return Response.json({ groups: suggestions });
};

/** The rows of a list of Cevi.DB groups in a request body that name a group. */
const toCeviGroupTargets = (rows: unknown): { groupId: number }[] =>
  (Array.isArray(rows) ? rows : []).flatMap((row: unknown) => {
    const groupId = toGroupId((row as { groupId?: unknown } | null)?.groupId);
    return groupId === undefined ? [] : [{ groupId }];
  });

/** Reads an audience out of a request body, dropping whatever does not belong to one. */
const parseAudience = (body: unknown): ChannelAudience | undefined => {
  const { targetType, targetRoles, targetCeviGroups } = (body ?? {}) as Record<string, unknown>;
  if (!TARGET_TYPES.has(targetType as ChannelAudience['targetType'])) return undefined;
  return {
    targetType: targetType as ChannelAudience['targetType'],
    targetRoles: Array.isArray(targetRoles) ? targetRoles.filter((role) => isRole(role)) : [],
    targetCeviGroups: toCeviGroupTargets(targetCeviGroups),
  };
};

/**
 * How many logged-in users the audience being edited reaches, before it is saved. Like the
 * save, it counts only users the chat database knows, so the number matches the guests the
 * chat will have; the editor who creates it joins on top as its owner.
 */
const audiencePreviewHandler: PayloadHandler = async (request) => {
  let body: unknown;
  try {
    body = await request.json?.();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const audience = parseAudience(body);
  if (audience === undefined) {
    return Response.json({ error: 'Unknown target type' }, { status: 400 });
  }

  const userIds = await findAudienceUserIds(request.payload, audience, request);
  const count = await prisma.user.count({ where: { uuid: { in: userIds } } });
  return Response.json({ count });
};

/**
 * How many members of its channel the push of the announcement being edited goes to, before it is
 * published. Counts like the publish: the members who are in the selection, without the author.
 */
const pushAudiencePreviewHandler: PayloadHandler = async (request) => {
  let body: unknown;
  try {
    body = await request.json?.();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { channel, author, pushQuartiere, pushHoefe, pushCeviGroups } = (body ?? {}) as Record<
    string,
    unknown
  >;
  if (typeof channel !== 'string' || channel === '') {
    return Response.json({ error: 'Missing channel' }, { status: 400 });
  }
  const selection: PeopleSelection = {
    quartierIds: toHofIds(pushQuartiere),
    hofIds: toHofIds(pushHoefe),
    ceviGroupIds: toCeviGroupTargets(pushCeviGroups).map(({ groupId }) => groupId),
  };

  const { chatUuid } = await request.payload.findByID({
    collection: 'announcement-channels',
    id: channel,
    depth: 0,
    select: { chatUuid: true },
    req: request,
  });
  const members = await prisma.chatMembership.findMany({
    where: { chatId: chatUuid ?? '' },
    select: { userId: true },
  });
  const authorId = typeof author === 'string' ? author : request.user?.id;
  const recipients = await limitToPushSelection(
    request.payload,
    members.map(({ userId }) => userId).filter((userId) => userId !== authorId),
    selection,
    request,
  );
  return Response.json({ count: recipients.length });
};

type MayManage = (args: { req: PayloadRequest }) => boolean;

const guardedBy =
  (mayManage: MayManage) =>
  (handler: PayloadHandler): PayloadHandler =>
  (request) =>
    mayManage({ req: request })
      ? handler(request)
      : Response.json({ error: 'Unauthorized' }, { status: 401 });

/**
 * The endpoints the audience tab calls, under the channel collection's own API path:
 * `/group-suggestions` for the group picker and `/audience-preview` for the count.
 *
 * @param mayManage - who writes the channels of the collection
 */
export const channelEndpoints = (mayManage: MayManage): Endpoint[] => {
  const guarded = guardedBy(mayManage);
  return [
    { path: '/group-suggestions', method: 'get', handler: guarded(groupSuggestionsHandler) },
    { path: '/audience-preview', method: 'post', handler: guarded(audiencePreviewHandler) },
  ];
};

/**
 * The same two endpoints for the push selection of an announcement, see `pushAudienceFields`.
 *
 * @param mayManage - who writes the announcements
 */
export const pushAudienceEndpoints = (mayManage: MayManage): Endpoint[] => {
  const guarded = guardedBy(mayManage);
  return [
    { path: '/group-suggestions', method: 'get', handler: guarded(groupSuggestionsHandler) },
    { path: '/audience-preview', method: 'post', handler: guarded(pushAudiencePreviewHandler) },
  ];
};
