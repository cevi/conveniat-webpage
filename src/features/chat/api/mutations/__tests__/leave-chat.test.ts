import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
// `addParticipants` reads the group size limit; an unsaved global leaves the default.
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({
  getPayload: (): Promise<unknown> =>
    Promise.resolve({ findGlobal: (): Promise<unknown> => Promise.resolve({}) }),
}));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/db/redis', () => ({
  // every rate limit counter at its first call
  redis: { eval: (): Promise<number> => Promise.resolve(1) },
}));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
// Only the wire transformer; a direct caller never serializes anything.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

const publish = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
// Who may be put into a chat has its own test, see `contact-restriction.test.ts`.
jest.mock('@/features/chat/api/checks/assert-contactable', () => ({
  assertContactable: (): Promise<void> => Promise.resolve(),
}));
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: (...arguments_: unknown[]): unknown => publish(...arguments_) },
}));

import { addParticipants } from '@/features/chat/api/mutations/add-participants';
import { leaveChat } from '@/features/chat/api/mutations/leave-chat';
import { removeParticipant } from '@/features/chat/api/mutations/remove-participant';
import { formatMessageContent } from '@/features/chat/components/chat-view/message/utils/format-message-content';
import { ChatMembershipPermission, ChatStatus, ChatType } from '@/lib/prisma/enums';
import type { StaticTranslationString } from '@/types/types';

type Permission = ChatMembershipPermission;

interface Membership {
  userId: string;
  chatId: string;
  hasDeleted: boolean;
  chatPermission: Permission;
}

interface StoredMessage {
  uuid: string;
  chatId: string;
  senderId: string | null;
  createdAt: Date;
  payload: unknown;
}

const CHAT_ID = 'hof-chat';

let chatType: ChatType;
let chatStatus: ChatStatus;
let archivedAt: Date | null;
let memberships: Membership[];
let messages: StoredMessage[];
/** What a second tap read, set while it crosses the first: the chat as it was before. */
let crossedRead: Membership[] | undefined;

/** The chat tables, with just enough of Prisma's behaviour for these two procedures. */
const prisma = {
  $transaction: <T>(callback: (tx: unknown) => Promise<T>): Promise<T> => callback(prisma),
  chat: {
    findUniqueOrThrow: ({ where }: { where: { uuid: string } }): Promise<unknown> =>
      Promise.resolve({
        uuid: where.uuid,
        name: 'Cevi Uster',
        type: chatType,
        status: chatStatus,
        archivedAt,
        createdAt: new Date(0),
        lastUpdate: new Date(0),
        chatMemberships: (crossedRead ?? memberships)
          .filter((m) => m.chatId === where.uuid)
          .map((m) => ({ ...m })),
      }),
    update: (): Promise<void> => Promise.resolve(),
  },
  chatMembership: {
    updateManyAndReturn: ({
      where,
    }: {
      where: { userId: string; chatId: string };
    }): Promise<{ userId: string }[]> => {
      const returned = memberships.filter(
        (m) => m.userId === where.userId && m.chatId === where.chatId && m.hasDeleted,
      );
      for (const membership of returned) membership.hasDeleted = false;
      return Promise.resolve(returned.map(({ userId }) => ({ userId })));
    },
    update: ({
      where,
      data,
    }: {
      where: { userId_chatId: { userId: string; chatId: string } };
      data: { chatPermission: Permission };
    }): Promise<void> => {
      const membership = memberships.find(
        (m) => m.userId === where.userId_chatId.userId && m.chatId === where.userId_chatId.chatId,
      );
      if (membership === undefined) throw new Error('Record to update not found.');
      membership.chatPermission = data.chatPermission;
      return Promise.resolve();
    },
    deleteMany: ({
      where,
    }: {
      where: { userId: string; chatId: string };
    }): Promise<{ count: number }> => {
      const before = memberships.length;
      memberships = memberships.filter(
        (m) => !(m.userId === where.userId && m.chatId === where.chatId),
      );
      return Promise.resolve({ count: before - memberships.length });
    },
    createMany: ({
      data,
    }: {
      data: { chatId: string; userId: string; chatPermission: Permission }[];
    }): Promise<void> => {
      for (const entry of data) memberships.push({ ...entry, hasDeleted: false });
      return Promise.resolve();
    },
  },
  message: {
    findFirst: ({
      where,
    }: {
      where: { chatId: string; senderId: { in: string[] } };
    }): Promise<{ senderId: string | null } | null> => {
      const latest = messages
        .filter((m) => m.chatId === where.chatId && where.senderId.in.includes(m.senderId ?? ''))
        .toSorted((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      return Promise.resolve(latest === undefined ? null : { senderId: latest.senderId });
    },
    create: ({
      data,
    }: {
      data: { chatId: string; contentVersions: { create: { payload: unknown }[] } };
    }): Promise<StoredMessage> => {
      const message: StoredMessage = {
        uuid: `message-${messages.length}`,
        chatId: data.chatId,
        senderId: null,
        createdAt: new Date(),
        payload: data.contentVersions.create[0]?.payload,
      };
      messages.push(message);
      return Promise.resolve(message);
    },
  },
};

const createCaller = createCallerFactory(
  createTRPCRouter({ leaveChat, addParticipants, removeParticipant }),
);
const as = (uuid: string): ReturnType<typeof createCaller> =>
  createCaller({
    user: { uuid, group_ids: [], name: `Name of ${uuid}`, email: `${uuid}@example.test` },
    prisma,
    locale: 'de',
  } as unknown as Context);

const member = (userId: string, chatPermission: Permission): Membership => ({
  userId,
  chatId: CHAT_ID,
  hasDeleted: false,
  chatPermission,
});

/** The member took the chat out of their own list. */
const hide = (userId: string): void => {
  const membership = memberships.find((m) => m.userId === userId);
  if (membership !== undefined) membership.hasDeleted = true;
};
const hasHidden = (userId: string): boolean | undefined =>
  memberships.find((m) => m.userId === userId)?.hasDeleted;

const permissionOf = (userId: string): Permission | undefined =>
  memberships.find((m) => m.userId === userId)?.chatPermission;

const wrote = (senderId: string, minutesAgo: number): StoredMessage => ({
  uuid: `${senderId}-${minutesAgo}`,
  chatId: CHAT_ID,
  senderId,
  createdAt: new Date(Date.now() - minutesAgo * 60_000),
  payload: 'Hoi zäme',
});

const leaveAs =
  (uuid: string): (() => Promise<unknown>) =>
  () =>
    as(uuid).leaveChat({ chatUuid: CHAT_ID });
const ownerRemovesAnna = (): Promise<unknown> =>
  as('owner').removeParticipant({ chatId: CHAT_ID, participantId: 'anna' });

/** Runs the call as a second tap that read the chat before `first` changed it. */
const crossing = async <T>(first: () => Promise<unknown>, second: () => Promise<T>): Promise<T> => {
  const read = memberships.map((m) => ({ ...m }));
  await first();
  crossedRead = read;
  try {
    return await second();
  } finally {
    crossedRead = undefined;
  }
};

beforeEach(() => {
  publish.mockClear();
  crossedRead = undefined;
  chatType = ChatType.GROUP;
  chatStatus = ChatStatus.OPEN;
  archivedAt = null;
  messages = [];
  memberships = [
    member('owner', ChatMembershipPermission.OWNER),
    member('anna', ChatMembershipPermission.MEMBER),
    member('ben', ChatMembershipPermission.MEMBER),
  ];
});

describe('leaving a group chat', () => {
  it('removes a member and leaves everybody else in place', async () => {
    await as('anna').leaveChat({ chatUuid: CHAT_ID });

    expect(memberships.map((m) => m.userId)).toEqual(['owner', 'ben']);
    expect(permissionOf('owner')).toBe(ChatMembershipPermission.OWNER);
  });

  it('tells the others in all three locales', async () => {
    await as('anna').leaveChat({ chatUuid: CHAT_ID });

    const payload = messages.at(-1)?.payload as StaticTranslationString;
    expect(formatMessageContent(payload, 'de')).toEqual(['Name of anna hat die Gruppe verlassen']);
    expect(formatMessageContent(payload, 'fr')).toEqual(['Name of anna a quitté le groupe']);
    expect(formatMessageContent(payload, 'en')).toEqual(['Name of anna left the group']);
  });

  it("ends the leaver's live subscription and shows the others the system message", async () => {
    await as('anna').leaveChat({ chatUuid: CHAT_ID });

    expect(publish).toHaveBeenCalledWith('anna', {
      type: 'membership_revoked',
      chatId: CHAT_ID,
      senderId: 'anna',
    });
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'new_message', chatId: CHAT_ID }),
    );
  });

  it('can be undone by adding the member again', async () => {
    await as('anna').leaveChat({ chatUuid: CHAT_ID });
    await as('owner').addParticipants({ chatId: CHAT_ID, participantIds: ['anna'] });

    expect(permissionOf('anna')).toBe(ChatMembershipPermission.MEMBER);
  });

  it('takes a double tap as one leave', async () => {
    await expect(crossing(leaveAs('anna'), leaveAs('anna'))).resolves.toEqual({ success: true });

    expect(memberships.map((m) => m.userId)).toEqual(['owner', 'ben']);
    expect(messages).toHaveLength(1);
  });

  it('hands the chat on once when its last owner taps twice', async () => {
    messages.push(wrote('anna', 30), wrote('ben', 5));
    await crossing(leaveAs('owner'), async () => {
      // somebody else writes between the two taps, the second must not pick them as well
      messages.push(wrote('anna', 0));
      return leaveAs('owner')();
    });

    expect(permissionOf('ben')).toBe(ChatMembershipPermission.OWNER);
    expect(permissionOf('anna')).toBe(ChatMembershipPermission.MEMBER);
  });

  it('refuses somebody who is not a member', async () => {
    await expect(as('stranger').leaveChat({ chatUuid: CHAT_ID })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});

describe('being removed by an owner', () => {
  it("ends the removed member's live subscription to the chat", async () => {
    await as('owner').removeParticipant({ chatId: CHAT_ID, participantId: 'anna' });

    expect(permissionOf('anna')).toBeUndefined();
    expect(publish).toHaveBeenCalledWith('anna', {
      type: 'membership_revoked',
      chatId: CHAT_ID,
      senderId: 'owner',
    });
  });

  it('takes a double tap as one removal', async () => {
    await expect(crossing(ownerRemovesAnna, ownerRemovesAnna)).resolves.toEqual({ success: true });

    expect(permissionOf('anna')).toBeUndefined();
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('never takes the partner out of a private chat', async () => {
    chatType = ChatType.ONE_TO_ONE;

    await expect(ownerRemovesAnna()).rejects.toMatchObject({ code: 'BAD_REQUEST' });

    expect(permissionOf('anna')).toBe(ChatMembershipPermission.MEMBER);
  });

  it('revokes nothing when the removal is refused', async () => {
    await expect(
      as('ben').removeParticipant({ chatId: CHAT_ID, participantId: 'anna' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(publish).not.toHaveBeenCalled();
  });
});

describe('the last owner leaving', () => {
  it('hands the chat to an admin before a member', async () => {
    memberships.push(member('admin', ChatMembershipPermission.ADMIN));
    messages.push(wrote('anna', 1));

    await as('owner').leaveChat({ chatUuid: CHAT_ID });

    expect(permissionOf('admin')).toBe(ChatMembershipPermission.OWNER);
    expect(permissionOf('anna')).toBe(ChatMembershipPermission.MEMBER);
  });

  it('hands the chat to the member who wrote last', async () => {
    messages.push(wrote('anna', 30), wrote('ben', 5));

    await as('owner').leaveChat({ chatUuid: CHAT_ID });

    expect(permissionOf('ben')).toBe(ChatMembershipPermission.OWNER);
    expect(permissionOf('anna')).toBe(ChatMembershipPermission.MEMBER);
    expect(permissionOf('owner')).toBeUndefined();
  });

  it('hands the chat to a member who sees it before an admin who hid it', async () => {
    memberships = [
      member('owner', ChatMembershipPermission.OWNER),
      member('admin', ChatMembershipPermission.ADMIN),
      member('anna', ChatMembershipPermission.MEMBER),
    ];
    hide('admin');

    await as('owner').leaveChat({ chatUuid: CHAT_ID });

    expect(permissionOf('anna')).toBe(ChatMembershipPermission.OWNER);
    expect(hasHidden('admin')).toBe(true);
  });

  it('brings the chat back to its new owner when everybody left had hidden it', async () => {
    messages.push(wrote('ben', 5));
    hide('anna');
    hide('ben');

    await as('owner').leaveChat({ chatUuid: CHAT_ID });

    expect(permissionOf('ben')).toBe(ChatMembershipPermission.OWNER);
    expect(hasHidden('ben')).toBe(false);
    expect(hasHidden('anna')).toBe(true);
    expect(publish).toHaveBeenCalledWith('ben', {
      type: 'new_chat',
      chatId: CHAT_ID,
      senderId: 'owner',
    });
  });

  it('hands the chat over even when nobody has written yet', async () => {
    await as('owner').leaveChat({ chatUuid: CHAT_ID });

    const owners = memberships.filter((m) => m.chatPermission === ChatMembershipPermission.OWNER);
    expect(owners).toHaveLength(1);
  });

  it('hands nothing over while another owner stays', async () => {
    memberships.push(member('co-owner', ChatMembershipPermission.OWNER));

    await as('owner').leaveChat({ chatUuid: CHAT_ID });

    expect(permissionOf('anna')).toBe(ChatMembershipPermission.MEMBER);
    expect(permissionOf('ben')).toBe(ChatMembershipPermission.MEMBER);
  });

  it('is refused when only guests would remain, who cannot run the chat', async () => {
    memberships = [
      member('owner', ChatMembershipPermission.OWNER),
      member('guest', ChatMembershipPermission.GUEST),
    ];

    await expect(as('owner').leaveChat({ chatUuid: CHAT_ID })).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
      reason: 'noGroupSuccessor',
    });
    expect(permissionOf('owner')).toBe(ChatMembershipPermission.OWNER);
  });
});

describe('chats that cannot be left', () => {
  it.each([
    ChatType.ONE_TO_ONE,
    ChatType.ANNOUNCEMENT,
    ChatType.COURSE_GROUP,
    ChatType.EMERGENCY,
    ChatType.SUPPORT_GROUP,
    ChatType.FORUM,
    ChatType.FORUM_CONVERSATION,
  ])('refuses to leave a %s chat', async (type) => {
    chatType = type;

    await expect(as('anna').leaveChat({ chatUuid: CHAT_ID })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      reason: 'cannotLeaveChat',
    });
    expect(permissionOf('anna')).toBe(ChatMembershipPermission.MEMBER);
    expect(messages).toEqual([]);
  });

  it.each([
    [
      'by its admin',
      (): void => {
        archivedAt = new Date(Date.now() - 60_000);
      },
    ],
    [
      'from the admin panel',
      (): void => {
        chatStatus = ChatStatus.CLOSED;
      },
    ],
  ])('refuses to leave a group that was closed for everyone %s', async (_, close) => {
    close();

    await expect(as('anna').leaveChat({ chatUuid: CHAT_ID })).rejects.toMatchObject({
      reason: 'cannotLeaveChat',
    });
    expect(permissionOf('anna')).toBe(ChatMembershipPermission.MEMBER);
  });
});

describe('adding somebody who is already in the group but hid it', () => {
  it('brings the chat back to them, and to nobody else', async () => {
    hide('anna');
    hide('ben');

    await as('owner').addParticipants({ chatId: CHAT_ID, participantIds: ['anna'] });

    expect(hasHidden('anna')).toBe(false);
    expect(hasHidden('ben')).toBe(true);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith('anna', {
      type: 'new_chat',
      chatId: CHAT_ID,
      senderId: 'owner',
    });
  });
});
