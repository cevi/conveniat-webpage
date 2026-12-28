import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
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
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

const cmsUserId = (index: number): string => `user-${String(index).padStart(4, '0')}`;

/** 1500 Payload users, answered like the local API: 10 per page unless told otherwise. */
const cmsUsers = Array.from({ length: 1500 }, (_, index) => ({
  id: cmsUserId(index),
  fullName: `Vorname${index} Nachname${index}`,
  nickname: undefined,
}));

jest.mock('payload', () => ({
  getPayload: jest.fn().mockResolvedValue({
    find: ({
      where,
      limit = 10,
      pagination = true,
    }: {
      where?: { id?: { in?: string[] } };
      limit?: number;
      pagination?: boolean;
    }): Promise<{ docs: typeof cmsUsers }> => {
      const ids = where?.id?.in;
      const matching = ids === undefined ? cmsUsers : cmsUsers.filter((u) => ids.includes(u.id));
      return Promise.resolve({ docs: pagination ? matching.slice(0, limit) : matching });
    },
  }),
}));

import { getChat } from '@/features/chat/api/queries/get-chat';
import { getChatList } from '@/features/chat/api/queries/list-chats';

const ONE_TO_ONE_ID = '0190a5b2-0000-7000-8000-000000000001';
const ANNOUNCEMENT_ID = '0190a5b2-0000-7000-8000-000000000002';
const GROUP_ID = '0190a5b2-0000-7000-8000-000000000003';

const caller = { uuid: cmsUserId(0), group_ids: [], name: 'Anna', email: 'a@example.test' };
/** past the first 1000 users Payload hands out */
const partnerId = cmsUserId(1200);

const prismaUser = (uuid: string): Record<string, unknown> => ({
  uuid,
  name: `cevidb-${uuid}`,
  description: undefined,
  lastSeen: new Date(0),
  profilePictureVersion: undefined,
});

/**
 * One message of a chat, the row its `lastMessageSeq` names. The list reads it by `(chatId, seq)`
 * in one query, see #2791.
 */
const messageFor = (chatId: string): Record<string, unknown> => ({
  uuid: `message-${chatId}`,
  chatId,
  seq: 1,
  createdAt: new Date(0),
  senderId: partnerId,
  sender: { name: 'Partner' },
  type: 'TEXT_MSG',
  parentId: undefined,
  deletedAt: null,
  messageEvents: [],
  contentVersions: [{ payload: { text: 'hallo' } }],
});

const chatRow = (uuid: string, type: string): Record<string, unknown> => ({
  uuid,
  name: type === 'ANNOUNCEMENT' ? 'Infos Gesamtlager' : '',
  description: undefined,
  type,
  status: 'OPEN',
  caseNumber: undefined,
  courseId: undefined,
  archivedAt: null,
  adminReadAt: null,
  lastUpdate: new Date(0),
  pinned: false,
  capabilities: [],
  lastMessageSeq: 1,
  // `getChat` reads the messages of the row itself; the list reads them by `(chatId, seq)`
  messages: [messageFor(uuid)],
});

interface Membership {
  userId: string;
  chatId: string;
  chatPermission: string;
  lastReadSeq: number | null;
  pinnedAt: Date | null;
  mutedAt: Date | null;
  markedUnread: boolean;
}

/**
 * Postgres for one one-to-one chat, one announcement with `announcementSize` members and, when
 * `groupSize` is given, one group with that many members, counting every membership row a query
 * hands back.
 */
const createPrisma = (
  announcementSize: number,
  groupSize = 0,
): { prisma: Record<string, unknown>; membershipRowsRead: () => number } => {
  const chats = new Map([
    [ONE_TO_ONE_ID, chatRow(ONE_TO_ONE_ID, 'ONE_TO_ONE')],
    [ANNOUNCEMENT_ID, chatRow(ANNOUNCEMENT_ID, 'ANNOUNCEMENT')],
  ]);
  if (groupSize > 0) chats.set(GROUP_ID, chatRow(GROUP_ID, 'GROUP'));
  const membership = (userId: string, chatId: string): Membership => ({
    userId,
    chatId,
    chatPermission: 'MEMBER',
    lastReadSeq: null,
    pinnedAt: null,
    mutedAt: null,
    markedUnread: false,
  });
  const memberships: Membership[] = [
    membership(caller.uuid, ONE_TO_ONE_ID),
    membership(partnerId, ONE_TO_ONE_ID),
    ...Array.from({ length: announcementSize }, (_, index) =>
      membership(cmsUserId(index), ANNOUNCEMENT_ID),
    ),
    ...(groupSize === 0
      ? []
      : [
          membership(caller.uuid, GROUP_ID),
          // the caller is `user-0000`, so the others start at one
          ...Array.from({ length: groupSize - 1 }, (_, index) =>
            membership(cmsUserId(index + 1), GROUP_ID),
          ),
        ]),
  ];

  let rowsRead = 0;
  const read = <T>(rows: T[]): Promise<T[]> => {
    rowsRead += rows.length;
    return Promise.resolve(rows);
  };

  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue({ uuid: caller.uuid }) },
    chat: {
      findUnique: ({
        where,
        include,
      }: {
        where: { uuid: string };
        include: { chatMemberships: { where: { userId: string } } };
      }): Promise<Record<string, unknown>> => {
        const own = memberships.filter(
          (m) => m.chatId === where.uuid && m.userId === include.chatMemberships.where.userId,
        );
        rowsRead += own.length;
        return Promise.resolve({
          ...chats.get(where.uuid),
          chatMemberships: own.map((m) => ({ ...m, user: prismaUser(m.userId) })),
        });
      },
    },
    chatMembership: {
      // one row per chat, however many members it has
      groupBy: ({ where }: { where: { chatId: { in: string[] } } }): Promise<unknown[]> =>
        Promise.resolve(
          where.chatId.in.map((chatId) => ({
            chatId,
            _count: { _all: memberships.filter((m) => m.chatId === chatId).length },
          })),
        ),
      count: ({ where }: { where: { chatId: string } }): Promise<number> =>
        Promise.resolve(memberships.filter((m) => m.chatId === where.chatId).length),
      findFirst: ({
        where,
      }: {
        where: { chatId: string; userId?: { not?: string } };
      }): Promise<unknown> => {
        const exclude = where.userId?.not;
        const candidate = memberships.find(
          (m) => m.chatId === where.chatId && (exclude === undefined || m.userId !== exclude),
        );
        if (candidate === undefined) return Promise.resolve(null);
        rowsRead += 1;
        return Promise.resolve({ ...candidate, user: prismaUser(candidate.userId) });
      },
      findMany: ({
        where,
        take,
      }: {
        where: {
          userId?: string | { not?: string };
          chatId?: string | { in: string[] };
          chatPermission?: string;
        };
        take?: number;
      }): Promise<unknown[]> => {
        if (typeof where.userId === 'string') {
          const own = memberships.filter((m) => m.userId === where.userId);
          return read(own.map((m) => ({ ...m, chat: chats.get(m.chatId) })));
        }
        const chatIds = typeof where.chatId === 'string' ? [where.chatId] : where.chatId?.in;
        let members = memberships.filter((m) => chatIds?.includes(m.chatId) === true);
        if (where.chatPermission !== undefined) {
          members = members.filter((m) => m.chatPermission === where.chatPermission);
        }
        if (typeof where.userId === 'object' && where.userId.not !== undefined) {
          const exclude = where.userId.not;
          members = members.filter((m) => m.userId !== exclude);
        }
        if (take !== undefined) members = members.slice(0, take);
        return read(members.map((m) => ({ ...m, user: prismaUser(m.userId) })));
      },
    },
    message: {
      // the last message of a chat, the row its `lastMessageSeq` names, one per chat, see #2791
      findMany: jest.fn(
        ({ where }: { where: { OR?: { chatId: string; seq: number }[] } }): Promise<unknown[]> =>
          Promise.resolve(
            (where.OR ?? []).flatMap(({ chatId, seq }) =>
              chats.get(chatId)?.['lastMessageSeq'] === seq ? [messageFor(chatId)] : [],
            ),
          ),
      ),
      // every chat holds its one message; nothing is unread unless a test says so
      groupBy: jest.fn(
        ({
          where,
          _count,
        }: {
          where: { chatId?: { in: string[] } };
          _count: { uuid?: true };
        }): Promise<unknown[]> =>
          Promise.resolve(
            _count.uuid === true
              ? []
              : (where.chatId?.in ?? []).map((chatId) => ({ chatId, _count: { _all: 1 } })),
          ),
      ),
    },
  };

  return { prisma, membershipRowsRead: () => rowsRead };
};

const createCaller = createCallerFactory(createTRPCRouter({ getChat, getChatList }));

const callerWith = (prisma: Record<string, unknown>): ReturnType<typeof createCaller> =>
  createCaller({ user: caller, prisma, locale: 'de' } as unknown as Context);

describe('chat list and chat details at camp scale', () => {
  it('reads as many membership rows for an announcement to 3000 as for one to 3', async () => {
    const small = createPrisma(3);
    const large = createPrisma(3000);

    await callerWith(small.prisma).getChatList({});
    await callerWith(large.prisma).getChatList({});

    expect(large.membershipRowsRead()).toBe(small.membershipRowsRead());
  });

  it('reads as many membership rows for the details of a group to 3000 as for one to 500', async () => {
    const medium = createPrisma(3, 500);
    const large = createPrisma(3, 3000);

    await callerWith(medium.prisma).getChat({ chatId: GROUP_ID });
    await callerWith(large.prisma).getChat({ chatId: GROUP_ID });

    expect(large.membershipRowsRead()).toBe(medium.membershipRowsRead());
  });

  it('caps the unread count of an announcement to 3000 at 1 and marks it large', async () => {
    const { prisma } = createPrisma(3000);
    const messages = prisma['message'] as { groupBy: jest.Mock };
    const countMessages = messages.groupBy.getMockImplementation() as (query: {
      _count: { uuid?: true };
    }) => Promise<unknown[]>;
    messages.groupBy.mockImplementation((query: { _count: { uuid?: true } }) =>
      query._count.uuid === true
        ? Promise.resolve([{ chatId: ANNOUNCEMENT_ID, _count: { uuid: 5 } }])
        : countMessages(query),
    );

    const chats = await callerWith(prisma).getChatList({});

    expect(chats.find((c) => c.id === ANNOUNCEMENT_ID)).toMatchObject({
      unreadCount: 1,
      isLarge: true,
      messageCount: 1,
    });
    expect(chats.find((c) => c.id === ONE_TO_ONE_ID)).toMatchObject({ isLarge: false });
  });

  it('names a one-to-one chat after a partner beyond the first 1000 users', async () => {
    const { prisma } = createPrisma(3);

    const chats = await callerWith(prisma).getChatList({});

    expect(chats.find((c) => c.id === ONE_TO_ONE_ID)?.name).toBe('Vorname1200 Nachname1200');
  });

  it('names the open one-to-one chat after that partner too', async () => {
    const { prisma } = createPrisma(3);

    const details = await callerWith(prisma).getChat({ chatId: ONE_TO_ONE_ID });

    expect(details.name).toBe('Vorname1200 Nachname1200');
    // the summary names the partner instead of sending the member list
    expect(details.partner?.id).toBe(partnerId);
    expect(details.memberCount).toBe(2);
    expect(details.participants).toBeUndefined();
  });

  it('shows the members of an announcement only themselves, without reading the others', async () => {
    const { prisma, membershipRowsRead } = createPrisma(3000);

    const details = await callerWith(prisma).getChat({ chatId: ANNOUNCEMENT_ID });

    // the summary sends the caller's own membership and nothing of the 3000 others
    expect(details.self).toEqual({ chatPermission: 'MEMBER' });
    expect(details.memberCount).toBeUndefined();
    expect(details.owners).toBeUndefined();
    expect(details.heroes).toBeUndefined();
    expect(details.participants).toBeUndefined();
    expect(membershipRowsRead()).toBe(1);
  });
});
