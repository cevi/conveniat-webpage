import { canDeleteChat, isDeletedForEveryone } from '@/features/chat/utils/can-delete-chat';
import { ChatMembershipPermission, ChatType } from '@/lib/prisma/enums';

describe('deleting a chat from the list', () => {
  it('says an emergency chat only leaves the own list, and offers it to every member', () => {
    const chat = {
      chatType: ChatType.EMERGENCY,
      userChatPermission: ChatMembershipPermission.MEMBER,
    };

    expect(canDeleteChat(chat)).toBe(true);
    expect(isDeletedForEveryone(chat)).toBe(false);
  });

  it('says an open group is deleted for everyone, an archived one is not', () => {
    expect(isDeletedForEveryone({ chatType: ChatType.GROUP })).toBe(true);
    expect(isDeletedForEveryone({ chatType: ChatType.GROUP, isArchived: true })).toBe(false);
  });
});
