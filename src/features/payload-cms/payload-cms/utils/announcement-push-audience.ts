import type { PeopleSelection } from '@/features/payload-cms/payload-cms/chat-channels/people-selection';
import { findSelectedUserIds } from '@/features/payload-cms/payload-cms/chat-channels/people-selection';
import { toHofIds } from '@/features/payload-cms/payload-cms/utils/hof-membership';
import type { Announcement } from '@/features/payload-cms/payload-types';
import type { Locale, StaticTranslationString } from '@/types/types';
import type { QuartierLabel } from '@/utils/quartier-names';
import { quartierOrderOf } from '@/utils/quartier-names';
import type { Payload, PayloadRequest } from 'payload';

/** Whom the push of an announcement goes to, as the editor chose it. */
export type AnnouncementPushAudience = Pick<
  Announcement,
  'pushAudience' | 'pushQuartiere' | 'pushHoefe' | 'pushCeviGroups'
>;

/**
 * Whom an announcement is for, as its chat message carries it. Everybody in the channel reads
 * the announcement, so the message says who got the push.
 */
export interface AnnouncementAudienceLabel {
  quartiere: QuartierLabel[];
  /** The names of the Höfe and of the Cevi.DB groups. */
  names: string[];
}

const groupLabel = (id: number): StaticTranslationString => ({
  en: `Group ${String(id)}`,
  de: `Gruppe ${String(id)}`,
  fr: `Groupe ${String(id)}`,
});

/**
 * The people an announcement limits its push to; undefined when it goes to the whole channel.
 * A limited push with nothing picked, as a draft can hold it, is an empty selection.
 */
export const pushSelectionOf = (
  announcement: Partial<AnnouncementPushAudience>,
): PeopleSelection | undefined => {
  if (announcement.pushAudience !== 'selection') return undefined;
  return {
    quartierIds: toHofIds(announcement.pushQuartiere),
    hofIds: toHofIds(announcement.pushHoefe),
    ceviGroupIds: (announcement.pushCeviGroups ?? [])
      .map((group) => group.groupId)
      .filter((id) => typeof id === 'number'),
  };
};

/**
 * Keeps those members of a channel the push of an announcement goes to: all of them, or the
 * selected people among them. Who belongs to the selection is decided now, so a Hof that changed
 * its Quartier or a person who changed their Hof since the draft counts where they are today.
 */
export const limitToPushSelection = async (
  payload: Payload,
  memberIds: string[],
  selection: PeopleSelection | undefined,
  request?: PayloadRequest,
): Promise<string[]> => {
  if (selection === undefined) return memberIds;
  const selected = await findSelectedUserIds(payload, selection, request);
  return memberIds.filter((id) => selected.has(id));
};

/**
 * Names the selection of an announcement for its chat message, per locale; undefined when the
 * push goes to the whole channel. A Quartier or Hof that no longer exists is left out.
 */
export const describePushAudience = async (
  payload: Payload,
  announcement: Partial<AnnouncementPushAudience>,
): Promise<((locale: Locale) => AnnouncementAudienceLabel) | undefined> => {
  const selection = pushSelectionOf(announcement);
  if (selection === undefined) return undefined;
  const [quartiere, hoefe] = await Promise.all([
    selection.quartierIds.length === 0
      ? []
      : payload
          .find({
            collection: 'quartiere',
            where: { id: { in: selection.quartierIds } },
            depth: 0,
            pagination: false,
            select: { name: true, number: true, rufname: true },
          })
          .then(({ docs }) => docs),
    selection.hofIds.length === 0
      ? []
      : payload
          .find({
            collection: 'hoefe',
            where: { id: { in: selection.hofIds } },
            depth: 0,
            pagination: false,
            select: { name: true },
          })
          .then(({ docs }) => docs),
  ]);
  const quartierLabels = quartiere
    .map(({ name, number, rufname }) => ({ name, number, rufname }))
    .toSorted((a, b) => quartierOrderOf(a) - quartierOrderOf(b));
  const hofNames = hoefe.map((hof) => hof.name).toSorted((a, b) => a.localeCompare(b, 'de'));

  return (locale) => ({
    quartiere: quartierLabels,
    names: [
      ...hofNames,
      ...(announcement.pushCeviGroups ?? [])
        .filter((group) => typeof group.groupId === 'number')
        .map((group) => {
          const name = group.groupName?.trim() ?? '';
          return name === '' ? groupLabel(group.groupId)[locale] : name;
        }),
    ],
  });
};
