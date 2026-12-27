import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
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

import { archiveChat } from '@/features/chat/api/mutations/archive-chat';
import { isChatArchived } from '@/lib/chat-shared';
import { ChatMembershipPermission, ChatType } from '@/lib/prisma/enums';

const CHAT_ID = 'chat-1';

interface Membership {
  userId: string;
  chatPermission: ChatMembershipPermission;
  hasDeleted: boolean;
}

let chat: { uuid: string; type: ChatType; archivedAt: Date | null };
let memberships: Membership[];
let systemMessages: number;

/** The chat tables, with just enough of Prisma's behaviour for this procedure. */
const prisma = {
  $transaction: <T>(callback: (tx: unknown) => Promise<T>): Promise<T> => callback(prisma),
  chat: {
    findUniqueOrThrow: (): Promise<unknown> =>
      Promise.resolve({ ...chat, chatMemberships: memberships.map((m) => ({ ...m })) }),
    update: ({ data }: { data: { archivedAt: Date } }): Promise<void> => {
      chat.archivedAt = data.archivedAt;
      return Promise.resolve();
    },
  },
  chatMembership: {
    update: ({
      where,
      data,
    }: {
      where: { userId_chatId: { userId: string } };
      data: { hasDeleted: boolean };
    }): Promise<void> => {
      const membership = memberships.find((m) => m.userId === where.userId_chatId.userId);
      if (membership === undefined) throw new Error('Record to update not found.');
      membership.hasDeleted = data.hasDeleted;
      return Promise.resolve();
    },
  },
  message: {
    create: (): Promise<void> => {
      systemMessages++;
      return Promise.resolve();
    },
  },
};

const createCaller = createCallerFactory(createTRPCRouter({ archiveChat }));
const deleteAs = (uuid: string): Promise<unknown> =>
  createCaller({
    user: { uuid, group_ids: [], name: `Name of ${uuid}` },
    prisma,
    locale: 'de',
  } as unknown as Context).archiveChat({ chatUuid: CHAT_ID });

const member = (userId: string, chatPermission: ChatMembershipPermission): Membership => ({
  userId,
  chatPermission,
  hasDeleted: false,
});

const whoDeleted = (): string[] => memberships.filter((m) => m.hasDeleted).map((m) => m.userId);

beforeEach(() => {
  systemMessages = 0;
});

describe('deleting an emergency chat', () => {
  beforeEach(() => {
    chat = { uuid: CHAT_ID, type: ChatType.EMERGENCY, archivedAt: null };
    memberships = [
      member('reporter', ChatMembershipPermission.MEMBER),
      member('piket-1', ChatMembershipPermission.MEMBER),
      member('piket-2', ChatMembershipPermission.MEMBER),
    ];
  });

  it.each(['reporter', 'piket-1'])('hides it for %s alone and keeps the case open', async (who) => {
    await deleteAs(who);

    expect(whoDeleted()).toEqual([who]);
    expect(isChatArchived(chat)).toBe(false);
    expect(systemMessages).toBe(0);
  });

  it('is refused to somebody who is not a member', async () => {
    await expect(deleteAs('stranger')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(whoDeleted()).toEqual([]);
  });
});

describe('deleting a group chat', () => {
  it('archives it for everyone', async () => {
    chat = { uuid: CHAT_ID, type: ChatType.GROUP, archivedAt: null };
    memberships = [
      member('owner', ChatMembershipPermission.OWNER),
      member('anna', ChatMembershipPermission.MEMBER),
    ];

    await deleteAs('owner');

    expect(isChatArchived(chat)).toBe(true);
    expect(whoDeleted()).toEqual(['owner']);
  });
});
