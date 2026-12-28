import { canCloseChatForEveryone, canHideChat, canLeaveChat } from '@/lib/chat-action-permissions';
import { ChatMembershipPermission, ChatStatus, ChatType } from '@/lib/prisma/enums';

const { OPEN, CLOSED } = ChatStatus;
const allTypes = Object.values(ChatType);
const typesExcept = (...excluded: ChatType[]): ChatType[] =>
  allTypes.filter((type) => !excluded.includes(type));

describe('canHideChat', () => {
  // [while open, once closed, once archived]
  const expected: Record<ChatType, [boolean, boolean, boolean]> = {
    [ChatType.ONE_TO_ONE]: [true, true, true],
    [ChatType.GROUP]: [true, true, true],
    [ChatType.COURSE_GROUP]: [true, true, true],
    [ChatType.FORUM_CONVERSATION]: [true, true, true],
    [ChatType.EMERGENCY]: [false, true, true],
    [ChatType.SUPPORT_GROUP]: [false, true, true],
    [ChatType.ANNOUNCEMENT]: [false, false, false],
    [ChatType.FORUM]: [false, false, false],
  };

  it.each(allTypes)('of a %s chat', (chatType) => {
    expect([
      canHideChat({ chatType, status: OPEN, isArchived: false }),
      canHideChat({ chatType, status: CLOSED, isArchived: false }),
      canHideChat({ chatType, status: OPEN, isArchived: true }),
    ]).toEqual(expected[chatType]);
  });

  it('keeps an open emergency from a chat list persisted without the archive', () => {
    expect(canHideChat({ chatType: ChatType.EMERGENCY, status: OPEN })).toBe(false);
  });
});

describe('canCloseChatForEveryone', () => {
  const { OWNER, ADMIN, MEMBER, GUEST } = ChatMembershipPermission;

  it.each([
    [OWNER, true],
    [ADMIN, true],
    [MEMBER, false],
    [GUEST, false],
  ])('of an open group as %s is %s', (userChatPermission, allowed) => {
    const chat = { chatType: ChatType.GROUP, userChatPermission };
    expect(canCloseChatForEveryone({ ...chat, isArchived: false })).toBe(allowed);
    expect(canCloseChatForEveryone(chat)).toBe(allowed);
    expect(canCloseChatForEveryone({ ...chat, isArchived: true })).toBe(false);
  });

  it('is refused to the owner of a group closed from the admin panel', () => {
    const chat = { chatType: ChatType.GROUP, isArchived: false, userChatPermission: OWNER };
    expect(canCloseChatForEveryone({ ...chat, status: OPEN })).toBe(true);
    expect(canCloseChatForEveryone({ ...chat, status: CLOSED })).toBe(false);
  });

  it.each(typesExcept(ChatType.GROUP))('of a %s chat is refused to its owner', (chatType) => {
    expect(
      canCloseChatForEveryone({ chatType, isArchived: false, userChatPermission: OWNER }),
    ).toBe(false);
  });
});

describe('canLeaveChat', () => {
  it('allows it in an open group only', () => {
    expect(canLeaveChat({ chatType: ChatType.GROUP, isArchived: false })).toBe(true);
    expect(canLeaveChat({ chatType: ChatType.GROUP })).toBe(true);
    expect(canLeaveChat({ chatType: ChatType.GROUP, isArchived: true })).toBe(false);
    expect(canLeaveChat({ chatType: ChatType.GROUP, status: OPEN, isArchived: false })).toBe(true);
    expect(canLeaveChat({ chatType: ChatType.GROUP, status: CLOSED, isArchived: false })).toBe(
      false,
    );
  });

  it.each(typesExcept(ChatType.GROUP))('refuses it in a %s chat', (chatType) => {
    expect(canLeaveChat({ chatType, isArchived: false })).toBe(false);
  });
});
