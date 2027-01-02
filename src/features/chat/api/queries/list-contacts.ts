import { getContactFilter } from '@/features/chat/api/checks/assert-contactable';
import { findCmsUserNames } from '@/features/chat/api/utils/find-cms-user-names';
import {
  describeFunktionen,
  getFunktionDirectory,
  type FunktionLabel,
} from '@/features/payload-cms/payload-cms/utils/funktionen';
import {
  describeHoefe,
  describeHofRoles,
  getHofDirectory,
  type HofLabel,
  type HofRole,
} from '@/features/payload-cms/payload-cms/utils/hof-directory';
import { readFeatureFlag } from '@/lib/read-feature-flags';
import { trpcBaseProcedure } from '@/trpc/init';
import type { Locale } from '@/types/types';
import { accountLanguageOf } from '@/utils/account-language';
import { formatUserFullName } from '@/utils/format-user-name';
import { profilePictureUrlOrUndefined } from '@/utils/profile-picture-url';
import { createLogger } from '@/utils/server-logger';
import { z } from 'zod';

const logger = createLogger('chat:queries');

export interface Contact {
  userId: string;
  name: string;
  nickname?: string | null | undefined;
  description?: string | null | undefined;
  /** Names of the Höfe the contact is registered at; missing when hidden by the feature flag. */
  hoefe?: string[] | undefined;
  /** Names of the Quartiere of those Höfe, each once. */
  quartiere?: string[] | undefined;
  /** Each Hof with its Quartier and whether the contact is its AVP; newer than `hoefe`. */
  hofRoles?: HofRole[] | undefined;
  /** Functions in the camp organisation, e.g. "Ressortleitung Infrastruktur", in order. */
  funktionen?: string[] | undefined;
  /** The profile picture from Cevi.DB; missing without one, and in caches from before. */
  pictureUrl?: string | undefined;
  /** The language of their account; missing when not known, and in caches from before. */
  language?: Locale | undefined;
}

/**
 * Lists the contacts of the current user, see `getContactFilter` for who that is. The same
 * filter decides who `createChat` and `addParticipants` accept.
 *
 * Formats contact names as "Vorname Nachname v/o Ceviname" if nickname is present,
 * or "Vorname Nachname" if nickname is not set.
 */
export const listContacts = trpcBaseProcedure
  .input(z.object({})) // no input needed for this query
  .query(async ({ ctx }) => {
    const { user, prisma } = ctx;

    const _contacts = await prisma.user.findMany({
      where: await getContactFilter(prisma, user),
      select: {
        uuid: true,
        name: true,
        description: true,
        hofIds: true,
        avpHofIds: true,
        funktionIds: true,
        profilePictureVersion: true,
        locale: true,
      },
    });

    const hideHofAndQuartier = await readFeatureFlag('hideHofAndQuartier');
    let hofDirectory = new Map<string, HofLabel>();
    let funktionDirectory = new Map<string, FunktionLabel>();

    try {
      const { getPayload } = await import('payload');
      const { default: config } = await import('@payload-config');
      const payload = await getPayload({ config });

      if (!hideHofAndQuartier) hofDirectory = await getHofDirectory(payload);
      funktionDirectory = await getFunktionDirectory(payload, ctx.locale);
    } catch (error) {
      // Fall back to no Höfe and Funktionen, if the payload query fails
      logger.warn('Falling back to no Höfe and Funktionen, the Payload directory query failed', {
        error,
      });
    }

    // Ask Payload for exactly the names of these contacts, so the list stays complete however
    // many users there are and the query stays as small as the list on screen. The contact
    // filter already excludes hidden people, so no `hidden` filter is needed here.
    const cmsUsersMap = await findCmsUserNames(
      _contacts.map((contact) => contact.uuid),
      { 'contact.count': _contacts.length },
    );

    return _contacts.map((contact) => {
      const cmsUser = cmsUsersMap.get(contact.uuid);
      let name = contact.name;
      const nickname = cmsUser?.nickname ?? undefined;

      if (cmsUser?.fullName) {
        name = formatUserFullName(cmsUser.fullName, cmsUser.nickname);
      }

      return {
        userId: contact.uuid,
        name,
        nickname,
        description: contact.description,
        ...(hideHofAndQuartier
          ? {}
          : {
              ...describeHoefe(contact.hofIds, hofDirectory),
              hofRoles: describeHofRoles(contact.hofIds, contact.avpHofIds, hofDirectory),
            }),
        funktionen: describeFunktionen(contact.funktionIds, funktionDirectory),
        pictureUrl: profilePictureUrlOrUndefined(contact.uuid, contact.profilePictureVersion),
        language: accountLanguageOf(contact.locale),
      };
    });
  });
