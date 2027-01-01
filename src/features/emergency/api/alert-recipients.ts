// eslint-disable-next-line import/no-restricted-paths
import type { PiketMember } from '@/features/chat/api/utils/piket-service';
// eslint-disable-next-line import/no-restricted-paths
import { getActivePiketMembers } from '@/features/chat/api/utils/piket-service';
import { getRoleGroupIds, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { ChatType } from '@/lib/prisma/enums';
import { findBlockedUserIds } from '@/lib/push/find-blocked-user-ids';
import { formatUserFullName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import type { Payload } from 'payload';

const logger = createLogger('emergency:recipients');

/** Who an alert goes to: the people on emergency piket, or the team that stands in for them. */
export type AlertedTeam = 'piket' | Roles.EmergencyCenter;

export interface AlertRecipients {
  team: AlertedTeam;
  /** Without the reporter and blocked people, whom no push reaches. Empty when nobody is on piket and nobody in the Einsatzzentrale. */
  members: PiketMember[];
}

const findRoleHolders = async (payload: Payload, role: Roles): Promise<PiketMember[]> => {
  const groupIds = getRoleGroupIds(role);
  if (groupIds.length === 0) return [];
  const { docs } = await payload.find({
    collection: 'users',
    where: { 'groups.id': { in: groupIds } },
    select: { fullName: true, nickname: true },
    depth: 0,
    pagination: false,
  });
  return docs.map((user) => ({
    id: user.id,
    name: formatUserFullName(user.fullName, user.nickname ?? undefined),
  }));
};

/**
 * Finds the people an alert has to wake up. With nobody on emergency piket, which includes the
 * reporter or a blocked person being the only one, the whole Einsatzzentrale stands in. Nobody stands in for the
 * Einsatzzentrale: the full admins maintain the app and are not on duty at the camp. A failed
 * lookup counts as nobody found: it must not stop the alert.
 */
export const findAlertRecipients = async (
  payload: Payload,
  reporterId: string,
  date: Date,
): Promise<AlertRecipients> => {
  const lookups: [AlertedTeam, () => Promise<PiketMember[]>][] = [
    ['piket', (): Promise<PiketMember[]> => getActivePiketMembers(ChatType.EMERGENCY, date)],
    [
      Roles.EmergencyCenter,
      (): Promise<PiketMember[]> => findRoleHolders(payload, Roles.EmergencyCenter),
    ],
  ];

  const blocked = await findBlockedUserIds(payload).catch((error: unknown) => {
    logger.error('Failed to look up who is blocked, an alert may go to them', { error });
    return new Set<string>();
  });
  for (const [team, lookup] of lookups) {
    const found = await lookup().catch((error: unknown) => {
      logger.error('Failed to look up who an emergency alert goes to', {
        error,
        'alert.team': team,
      });
      return [];
    });
    const members = found.filter((member) => member.id !== reporterId && !blocked.has(member.id));
    if (members.length > 0) return { team, members };
  }
  return { team: Roles.EmergencyCenter, members: [] };
};
