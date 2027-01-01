import { ChatMembershipPermission } from '@/lib/prisma/enums';

const LEADS: ChatMembershipPermission[] = [
  ChatMembershipPermission.OWNER,
  ChatMembershipPermission.ADMIN,
];

/**
 * Whether the members of a chat are hidden from a caller: a chat whose members do not see each
 * other shows them to its owner and its admins alone.
 */
export const areMembersHiddenFrom = (
  chat: { membersHidden: boolean },
  permission: ChatMembershipPermission | undefined,
): boolean => chat.membersHidden && (permission === undefined || !LEADS.includes(permission));

/** The memberships such a caller still sees: who leads the chat, and their own. */
export const visibleMembersWhere = (
  userId: string,
): {
  OR: [{ chatPermission: { in: ChatMembershipPermission[] } }, { userId: string }];
} => ({ OR: [{ chatPermission: { in: LEADS } }, { userId }] });
