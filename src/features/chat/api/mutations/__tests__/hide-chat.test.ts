import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/db/redis', () => ({
  // every rate limit counter at its first call
  redis: { eval: (): Promise<number> => Promise.resolve(1) },
}));
const publish = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: (...arguments_: unknown[]): unknown => publish(...arguments_) },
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

import { hideChat } from '@/features/chat/api/mutations/hide-chat';
import { ChatStatus, ChatType } from '@/lib/prisma/enums';

const CHAT_ID = '0192f3a4-0000-7000-8000-000000000011';
const ANNA = 'anna';
const BEN = 'ben';

interface Membership {
  hasDeleted: boolean;
  pinnedAt: Date | null;
  mutedAt: Date | null;
  markedUnread: boolean;
}

let chat: { type: ChatType; status: ChatStatus; archivedAt: Date | null };
/** what the caller read before the chat was reopened */
let staleRead: typeof chat | undefined;
let memberships: Map<string, Membership>;

/** The membership table, with just enough of Prisma's behaviour for this procedure. */
const prisma = {
  chatMembership: {
    findUnique: ({ where }: { where: { userId_chatId: { userId: string } } }): Promise<unknown> => {
      const row = memberships.get(where.userId_chatId.userId);
      return Promise.resolve(row === undefined ? null : { ...row, chat: staleRead ?? chat });
    },
    updateMany: ({
      where,
      data,
    }: {
      where: {
        userId: string;
        chat: { OR: [{ status: { not: ChatStatus } }, { archivedAt: { lte: Date } }] };
      };
      data: Partial<Membership>;
    }): Promise<{ count: number }> => {
      const [byStatus, byArchive] = where.chat.OR;
      const isClosed =
        chat.status !== byStatus.status.not ||
        (chat.archivedAt !== null && chat.archivedAt <= byArchive.archivedAt.lte);
      const row = memberships.get(where.userId);
      if (!isClosed || row === undefined) return Promise.resolve({ count: 0 });
      Object.assign(row, data);
      return Promise.resolve({ count: 1 });
    },
    update: ({
      where,
      data,
    }: {
      where: { userId_chatId: { userId: string } };
      data: Partial<Membership>;
    }): Promise<void> => {
      Object.assign(memberships.get(where.userId_chatId.userId) ?? {}, data);
      return Promise.resolve();
    },
  },
};

const createCaller = createCallerFactory(createTRPCRouter({ hideChat }));
const setHidden = (hidden: boolean, uuid = ANNA): Promise<unknown> =>
  createCaller({
    user: { uuid, group_ids: [], name: uuid, email: `${uuid}@example.test` },
    prisma,
    locale: 'de',
  } as unknown as Context).hideChat({ chatId: CHAT_ID, hidden });

const isHidden = (userId: string): boolean | undefined => memberships.get(userId)?.hasDeleted;

const pinned = new Date('2027-07-24T08:00:00Z');
const muted = new Date('2027-07-24T09:00:00Z');

const membership = (): Membership => ({
  hasDeleted: false,
  pinnedAt: pinned,
  mutedAt: muted,
  markedUnread: true,
});

beforeEach(() => {
  publish.mockClear();
  staleRead = undefined;
  chat = { type: ChatType.GROUP, status: ChatStatus.OPEN, archivedAt: null };
  memberships = new Map([
    [ANNA, membership()],
    [BEN, membership()],
  ]);
});

describe('hiding a chat from the own list', () => {
  it.each([
    ChatType.ONE_TO_ONE,
    ChatType.GROUP,
    ChatType.COURSE_GROUP,
    ChatType.FORUM_CONVERSATION,
  ])('hides an open %s chat for the caller alone', async (type) => {
    chat.type = type;

    await setHidden(true);

    expect(isHidden(ANNA)).toBe(true);
    expect(isHidden(BEN)).toBe(false);
  });

  it('drops the pin and the unread mark, but keeps the chat muted', async () => {
    await setHidden(true);

    expect(memberships.get(ANNA)).toEqual({
      hasDeleted: true,
      pinnedAt: null,
      mutedAt: muted,
      markedUnread: false,
    });
  });

  it('tells the caller’s other devices to refetch their chat list', async () => {
    await setHidden(true);

    expect(publish.mock.calls).toEqual([
      [ANNA, { type: 'new_chat', chatId: CHAT_ID, senderId: ANNA }],
    ]);
  });

  it('takes a second tap as done', async () => {
    await setHidden(true);
    await expect(setHidden(true)).resolves.toEqual({ success: true });

    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('is refused to somebody who is not a member', async () => {
    await expect(setHidden(true, 'stranger')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('chats where somebody waits for help', () => {
  const helpChats = [ChatType.EMERGENCY, ChatType.SUPPORT_GROUP];

  const openHelpChats = [
    [ChatType.EMERGENCY, 'cannotHideOpenEmergency'],
    [ChatType.SUPPORT_GROUP, 'cannotHideOpenSupport'],
  ] as const;

  it.each(openHelpChats)('keeps an open %s chat in the list', async (type, reason) => {
    chat.type = type;

    await expect(setHidden(true)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      reason,
    });
    expect(isHidden(ANNA)).toBe(false);
  });

  it.each(openHelpChats)(
    'keeps a %s chat that is reopened while it is being hidden',
    async (type, reason) => {
      chat = { type, status: ChatStatus.OPEN, archivedAt: null };
      staleRead = { ...chat, status: ChatStatus.CLOSED };

      await expect(setHidden(true)).rejects.toMatchObject({ code: 'BAD_REQUEST', reason });
      expect(isHidden(ANNA)).toBe(false);
      expect(publish).not.toHaveBeenCalled();
    },
  );

  it.each(helpChats)('hides a %s chat once it is closed', async (type) => {
    chat = { type, status: ChatStatus.CLOSED, archivedAt: null };
    await setHidden(true);
    expect(isHidden(ANNA)).toBe(true);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it.each(helpChats)('hides a %s chat once it is archived', async (type) => {
    chat = { type, status: ChatStatus.OPEN, archivedAt: new Date(Date.now() - 60_000) };
    await setHidden(true);
    expect(isHidden(ANNA)).toBe(true);
  });
});

describe('chats that are never hidden', () => {
  it('says that an announcement can only be muted', async () => {
    chat.type = ChatType.ANNOUNCEMENT;

    await expect(setHidden(true)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      reason: 'cannotHideAnnouncement',
    });
    expect(isHidden(ANNA)).toBe(false);
  });

  it('refuses a forum topic, which our client never asks for', async () => {
    chat.type = ChatType.FORUM;

    const refusal = await setHidden(true).catch((error: unknown) => error);

    expect(refusal).toMatchObject({ code: 'BAD_REQUEST' });
    expect(refusal).not.toHaveProperty('reason');
    expect(isHidden(ANNA)).toBe(false);
  });
});

describe('putting a hidden chat back', () => {
  it.each(Object.values(ChatType))('brings a %s chat back, still muted', async (type) => {
    chat.type = type;
    memberships.set(ANNA, {
      hasDeleted: true,
      pinnedAt: null,
      mutedAt: muted,
      markedUnread: false,
    });

    await setHidden(false);

    expect(memberships.get(ANNA)).toMatchObject({ hasDeleted: false, mutedAt: muted });
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('changes nothing about a chat that is in the list', async () => {
    const before = { ...memberships.get(ANNA) };
    await expect(setHidden(false)).resolves.toEqual({ success: true });

    expect(memberships.get(ANNA)).toEqual(before);
    expect(publish).not.toHaveBeenCalled();
  });
});
