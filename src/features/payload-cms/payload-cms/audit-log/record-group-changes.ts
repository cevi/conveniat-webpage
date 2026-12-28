import { getAdminPanelGroupIds } from '@/features/payload-cms/payload-cms/access-rules/roles';
import { recordAuditEventIfPossible } from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import type { User } from '@/features/payload-cms/payload-types';

/**
 * Records that a login brought or took groups that open the admin panel. Cevi.DB decides who is in
 * a group, so this is how a person gains or loses their rights without anybody changing one here.
 */
export const recordGroupChanges = async (
  userId: string,
  before: User['groups'],
  after: User['groups'],
): Promise<void> => {
  const idsBefore = new Set((before ?? []).map((group) => group.id));
  const idsAfter = new Set((after ?? []).map((group) => group.id));
  const changed = [...idsBefore.symmetricDifference(idsAfter)];
  if (changed.length === 0) return;

  const groupsWithRights = new Set(getAdminPanelGroupIds());
  const relevant = changed.filter((id) => groupsWithRights.has(id));
  if (relevant.length === 0) return;
  await recordAuditEventIfPossible({
    actorId: null,
    actorName: 'Cevi.DB',
    actorRoles: [],
    channel: 'login',
    area: 'access',
    action: 'groups-changed',
    entity: 'collections/users',
    targetId: userId,
    details: {
      groupsAdded: relevant.filter((id) => idsAfter.has(id)),
      groupsRemoved: relevant.filter((id) => idsBefore.has(id)),
    },
  });
};
