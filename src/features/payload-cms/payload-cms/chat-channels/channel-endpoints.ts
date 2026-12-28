import { isRole } from '@/features/payload-cms/payload-cms/access-rules/roles';
import type { ChannelAudience } from '@/features/payload-cms/payload-cms/chat-channels/channel-audience';
import {
  findAudienceUserIds,
  MAX_USERS,
} from '@/features/payload-cms/payload-cms/chat-channels/channel-audience';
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

/** Reads an audience out of a request body, dropping whatever does not belong to one. */
const parseAudience = (body: unknown): ChannelAudience | undefined => {
  const { targetType, targetRoles, targetCeviGroups } = (body ?? {}) as Record<string, unknown>;
  if (!TARGET_TYPES.has(targetType as ChannelAudience['targetType'])) return undefined;
  return {
    targetType: targetType as ChannelAudience['targetType'],
    targetRoles: Array.isArray(targetRoles) ? targetRoles.filter((role) => isRole(role)) : [],
    targetCeviGroups: (Array.isArray(targetCeviGroups) ? targetCeviGroups : []).flatMap(
      (group: unknown) => {
        const groupId = toGroupId((group as { groupId?: unknown } | null)?.groupId);
        return groupId === undefined ? [] : [{ groupId }];
      },
    ),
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
 * The endpoints the audience tab calls, under the channel collection's own API path:
 * `/group-suggestions` for the group picker and `/audience-preview` for the count.
 *
 * @param mayManage - who writes the channels of the collection
 */
export const channelEndpoints = (
  mayManage: (args: { req: PayloadRequest }) => boolean,
): Endpoint[] => {
  const guarded =
    (handler: PayloadHandler): PayloadHandler =>
    (request) =>
      mayManage({ req: request })
        ? handler(request)
        : Response.json({ error: 'Unauthorized' }, { status: 401 });
  return [
    { path: '/group-suggestions', method: 'get', handler: guarded(groupSuggestionsHandler) },
    { path: '/audience-preview', method: 'post', handler: guarded(audiencePreviewHandler) },
  ];
};
