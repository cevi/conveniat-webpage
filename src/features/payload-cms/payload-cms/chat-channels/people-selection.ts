import { getAdministeredGroupIds } from '@/features/payload-cms/payload-cms/access-rules/can-access-hof-dashboard';
import {
  MAX_USERS,
  toGroups,
} from '@/features/payload-cms/payload-cms/chat-channels/channel-audience';
import { toHofIds } from '@/features/payload-cms/payload-cms/utils/hof-membership';
import type { Payload, PayloadRequest } from 'payload';

/** People picked by where they belong: Quartiere, Höfe and Cevi.DB groups, added together. */
export interface PeopleSelection {
  quartierIds: string[];
  hofIds: string[];
  ceviGroupIds: number[];
}

/** The Höfe a selection reaches, by document id and by the Cevi.DB group their AVPs manage. */
interface SelectedHoefe {
  ids: ReadonlySet<string>;
  groupIds: ReadonlySet<string>;
}

/** Whether nothing is picked. An empty selection reaches nobody, never everybody. */
export const isEmptySelection = (selection: PeopleSelection): boolean =>
  selection.quartierIds.length === 0 &&
  selection.hofIds.length === 0 &&
  selection.ceviGroupIds.length === 0;

const findSelectedHoefe = async (
  payload: Payload,
  { quartierIds, hofIds }: PeopleSelection,
  request?: PayloadRequest,
): Promise<SelectedHoefe> => {
  if (quartierIds.length === 0 && hofIds.length === 0) {
    return { ids: new Set(), groupIds: new Set() };
  }
  const { docs } = await payload.find({
    collection: 'hoefe',
    where: { or: [{ id: { in: hofIds } }, { quartier: { in: quartierIds } }] },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    select: { groupId: true },
    ...(request === undefined ? {} : { req: request }),
  });
  return {
    ids: new Set(docs.map((hof) => hof.id)),
    groupIds: new Set(docs.map((hof) => hof.groupId)),
  };
};

/**
 * The ids of every user a selection reaches right now, each once: whoever is registered at one
 * of the Höfe or at a Hof of one of the Quartiere, their AVPs, and the members of the groups.
 *
 * An AVP counts through either way Cevi.DB shows one, see `isInChannelAudience`; the main leader
 * of a Hof's camp is registered at it.
 */
export const findSelectedUserIds = async (
  payload: Payload,
  selection: PeopleSelection,
  request?: PayloadRequest,
): Promise<Set<string>> => {
  if (isEmptySelection(selection)) return new Set();
  const [hoefe, users] = await Promise.all([
    findSelectedHoefe(payload, selection, request),
    payload.find({
      collection: 'users',
      depth: 0,
      limit: MAX_USERS,
      pagination: false,
      overrideAccess: true,
      select: { groups: true, hoefe: true },
      ...(request === undefined ? {} : { req: request }),
    }),
  ]);
  const ceviGroupIds = new Set(selection.ceviGroupIds);
  return new Set(
    users.docs
      .filter((user) => {
        const groups = toGroups(user.groups);
        return (
          toHofIds(user.hoefe).some((id) => hoefe.ids.has(id)) ||
          getAdministeredGroupIds(groups).some((id) => hoefe.groupIds.has(id)) ||
          groups.some((group) => ceviGroupIds.has(group.id))
        );
      })
      .map((user) => user.id),
  );
};
