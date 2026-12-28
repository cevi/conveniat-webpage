// eslint-disable-next-line import/no-restricted-paths
import type { PiketMember } from '@/features/chat/api/utils/piket-service';
// eslint-disable-next-line import/no-restricted-paths
import { getActivePiketMembers } from '@/features/chat/api/utils/piket-service';
import { getRoleGroupIds, Roles } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { ChatType } from '@/lib/prisma/enums';
import { formatUserFullName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import type { Payload } from 'payload';

const logger = createLogger('emergency:recipients');

/** Who an alert goes to: the people on emergency piket, or the team that stands in for them. */
export type AlertedTeam = 'piket' | Roles.EmergencyCenter | Roles.FullAdmin;

export interface AlertRecipients {
  team: AlertedTeam;
  /** Without the reporter. Empty when not even a full admin could be found. */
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
 * reporter being the only one, the whole Notfallzentrale stands in, and without anybody there
 * the full admins do. A failed lookup counts as nobody found: it must not stop the alert.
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
    [Roles.FullAdmin, (): Promise<PiketMember[]> => findRoleHolders(payload, Roles.FullAdmin)],
  ];

  for (const [team, lookup] of lookups) {
    const found = await lookup().catch((error: unknown) => {
      logger.error('Failed to look up who an emergency alert goes to', {
        error,
        'alert.team': team,
      });
      return [];
    });
    const members = found.filter((member) => member.id !== reporterId);
    if (members.length > 0) return { team, members };
  }
  return { team: Roles.FullAdmin, members: [] };
};
