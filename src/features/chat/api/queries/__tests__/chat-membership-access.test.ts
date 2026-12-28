import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });

// Without Payload the chat name falls back to the Postgres user names, which is all this needs.
jest.mock('payload', () => ({
  getPayload: jest.fn().mockRejectedValue(new Error('no payload in this test')),
}));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
// `get-message.ts` takes the enum from the generated client; the values are all it needs.
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [],
    CEVIDB_GROUP_WEB_CORE_TEAM: [],
    CEVIDB_GROUP_TRANSLATION_TEAM: [],
    CEVIDB_GROUP_PROGRAM_TEAM: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_LVZ: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));

// `superjson` ships untranspiled ESM and is only the wire transformer; a direct caller never
// serializes anything, so a stub keeps this suite out of the ESM transform allowlist.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { getChat } from '@/features/chat/api/queries/get-chat';
import { getChatMemberList } from '@/features/chat/api/queries/get-chat-member-list';
import { getMessage } from '@/features/chat/api/queries/get-message';

const CHAT_ID = '0190a5b2-0000-7000-8000-000000000001';
const MESSAGE_ID = 'message-1';

const member = { uuid: 'member-1', group_ids: [], name: 'Member', email: 'm@example.test' };
const outsider = { uuid: 'outsider-1', group_ids: [], name: 'Outsider', email: 'o@example.test' };

const chatUser = (uuid: string): Record<string, unknown> => ({
  uuid,
  name: `Name of ${uuid}`,
  description: undefined,
  lastSeen: new Date(0),
});

const chatMemberships = [
  { userId: member.uuid, chatPermission: 'MEMBER', user: chatUser(member.uuid) },
  { userId: 'someone-else', chatPermission: 'MEMBER', user: chatUser('someone-else') },
];

const message = {
  uuid: MESSAGE_ID,
  chatId: CHAT_ID,
  chat: { type: 'GROUP' },
  createdAt: new Date(0),
  senderId: 'someone-else',
  sender: { name: 'Name of someone-else' },
  type: 'TEXT_MSG',
  parentId: undefined,
  messageEvents: [],
  contentVersions: [{ payload: { de: 'hallo' } }],
  reactions: [],
  replies: [],
};

const chat = {
  uuid: CHAT_ID,
  name: 'Kurs-Chat',
  description: undefined,
  type: 'GROUP',
  status: 'OPEN',
  caseNumber: undefined,
  courseId: undefined,
  archivedAt: undefined,
  adminReadAt: undefined,
  capabilities: [],
  messages: [message],
};

/**
 * Answers the lookups the way Postgres would for a single chat with one message: the chat by id
 * with the membership its query narrows to the caller, the count and the narrowed member reads
 * of the summary, the pages of the member list, and the message by id, narrowed to chats the
 * caller is a member of when the query asks so.
 */
const prisma = {
  chatMembership: {
    count: jest.fn().mockResolvedValue(chatMemberships.length),
    findMany: jest.fn(
      (args: {
        where: { chatPermission?: string; userId?: { not?: string; gt?: string } };
        select?: { chatPermission?: boolean };
        take?: number;
      }): Promise<unknown[]> => {
        if (args.where.chatPermission === 'OWNER') return Promise.resolve([]);
        // the member list pages walk the members by their user id
        if (args.select?.chatPermission === true) {
          const after = args.where.userId?.gt;
          const walkable =
            after === undefined ? chatMemberships : chatMemberships.filter((m) => m.userId > after);
          return Promise.resolve(walkable.slice(0, args.take));
        }
        // the summary's heroes: the members beside the caller, at most `take` of them
        const others = chatMemberships.filter((m) => m.userId !== args.where.userId?.not);
        return Promise.resolve(args.take === undefined ? others : others.slice(0, args.take));
      },
    ),
    findFirst: jest.fn(({ where }: { where: { userId?: string } }): Promise<unknown> =>
      Promise.resolve(
        where.userId === undefined
          ? null
          : (chatMemberships.find((m) => m.userId === where.userId) ?? null),
      ),
    ),
  },
  chat: {
    findUnique: jest.fn(
      ({
        include,
      }: {
        include: { chatMemberships: { where: { userId: string } } };
      }): Promise<Record<string, unknown>> =>
        Promise.resolve({
          ...chat,
          chatMemberships: chatMemberships.filter(
            (m) => m.userId === include.chatMemberships.where.userId,
          ),
        }),
    ),
  },
  message: {
    // the message has no thread
    groupBy: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn(
      ({
        where,
      }: {
        where: { uuid: string; chat?: { chatMemberships: { some: { userId: string } } } };
      }) => {
        if (where.uuid !== MESSAGE_ID) return Promise.resolve();
        const requiredMember = where.chat?.chatMemberships.some.userId;
        if (requiredMember !== undefined) {
          const isMember = chatMemberships.some((m) => m.userId === requiredMember);
          if (!isMember) return Promise.resolve();
        }
        return Promise.resolve(message);
      },
    ),
  },
};

const createCaller = createCallerFactory(
  createTRPCRouter({ getChat, getChatMemberList, getMessage }),
);

const callerAs = (user: unknown): ReturnType<typeof createCaller> =>
  createCaller({ user, prisma, locale: 'de' } as unknown as Context);

const hiddenBy = (userId: string): void => {
  for (const m of chatMemberships) Object.assign(m, { hasDeleted: m.userId === userId });
};

describe('chat reads are limited to members', () => {
  it('shows the chat summary to a member', async () => {
    const details = await callerAs(member).getChat({ chatId: CHAT_ID });

    expect(details.self).toEqual({ chatPermission: 'MEMBER' });
    expect(details.memberCount).toBe(2);
    expect(details.owners).toEqual([]);
    // the members beside the caller, whom the header's member line names
    expect(details.heroes).toEqual([{ id: 'someone-else', name: 'Name of someone-else' }]);
    expect(details.partner).toBeUndefined();
    // the member list itself comes from its own paged query, see below
    expect(details.participants).toBeUndefined();
  });

  it('tells a member whether they hid the chat, not whether somebody else did', async () => {
    const details = (): Promise<{ isHidden?: boolean }> =>
      callerAs(member).getChat({ chatId: CHAT_ID });

    hiddenBy('someone-else');
    await expect(details()).resolves.toMatchObject({ isHidden: false });
    hiddenBy(member.uuid);
    await expect(details()).resolves.toMatchObject({ isHidden: true });
    hiddenBy('');
  });

  it('answers not found to someone who only knows the chat id', async () => {
    await expect(callerAs(outsider).getChat({ chatId: CHAT_ID })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('pages the member list for a member', async () => {
    const first = await callerAs(member).getChatMemberList({ chatId: CHAT_ID });

    expect(first.items.map((item) => item.id)).toEqual([member.uuid, 'someone-else']);
    expect(first.nextCursor).toBeUndefined();
  });

  it('answers not found to someone who only knows the chat id when paging its members', async () => {
    await expect(callerAs(outsider).getChatMemberList({ chatId: CHAT_ID })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('shows a message to a member', async () => {
    await expect(callerAs(member).getMessage({ messageId: MESSAGE_ID })).resolves.toMatchObject({
      id: MESSAGE_ID,
      messagePayload: { de: 'hallo' },
    });
  });

  it('does not show a message to someone outside its chat', async () => {
    await expect(callerAs(outsider).getMessage({ messageId: MESSAGE_ID })).resolves.toBeUndefined();
  });
});
