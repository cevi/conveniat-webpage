import { canUserArchiveChat } from '@/features/chat/api/checks/can-user-archive-chat';
import { ChatMembershipPermission, ChatStatus, ChatType } from '@/lib/prisma/enums';
import type { HitobitoNextAuthUser } from '@/types/hitobito-next-auth-user';

const user = { uuid: 'user-1' } as HitobitoNextAuthUser;
const { OWNER, ADMIN, MEMBER, GUEST } = ChatMembershipPermission;

const chatWith = (
  permission: ChatMembershipPermission,
  {
    archivedAt = null,
    status = ChatStatus.OPEN,
    type = ChatType.GROUP,
  }: { archivedAt?: Date | null; status?: ChatStatus; type?: ChatType } = {},
): Parameters<typeof canUserArchiveChat>[1] => ({
  type,
  status,
  archivedAt,
  chatMemberships: [
    { userId: 'user-3', chatPermission: OWNER },
    { userId: 'user-1', chatPermission: permission },
  ],
});

describe('canUserArchiveChat', () => {
  test('only owners and admins may close an open group', () => {
    expect(canUserArchiveChat(user, chatWith(OWNER))).toBe(true);
    expect(canUserArchiveChat(user, chatWith(ADMIN))).toBe(true);
    expect(canUserArchiveChat(user, chatWith(MEMBER))).toBe(false);
    expect(canUserArchiveChat(user, chatWith(GUEST))).toBe(false);
  });

  test('nobody closes a group twice, but one whose archive date is still ahead', () => {
    const past = new Date(Date.now() - 1000);
    const future = new Date(Date.now() + 60_000);
    expect(canUserArchiveChat(user, chatWith(OWNER, { archivedAt: past }))).toBe(false);
    expect(canUserArchiveChat(user, chatWith(OWNER, { archivedAt: future }))).toBe(true);
  });

  test('nobody closes a group that the admin panel closed', () => {
    expect(canUserArchiveChat(user, chatWith(OWNER, { status: ChatStatus.CLOSED }))).toBe(false);
  });

  test('a stranger may not, whoever else is an owner', () => {
    const stranger = { uuid: 'user-2' } as HitobitoNextAuthUser;
    expect(canUserArchiveChat(stranger, chatWith(OWNER))).toBe(false);
  });

  test.each(Object.values(ChatType).filter((type) => type !== ChatType.GROUP))(
    'the owner of a %s chat may not close it for the others',
    (type) => {
      expect(canUserArchiveChat(user, chatWith(OWNER, { type }))).toBe(false);
    },
  );
});
