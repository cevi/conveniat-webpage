import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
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

import { getChatMessages } from '@/features/chat/api/queries/get-chat-messages';
import { ChatType } from '@/lib/prisma/enums';

const CHAT = '0193f1a0-0000-7000-8000-000000000001';

/** The messages of the chat, newest first, as the query orders them. */
let stored: { uuid: string }[];

const prisma = {
  chat: {
    findUnique: (): Promise<unknown> =>
      Promise.resolve({
        uuid: CHAT,
        type: ChatType.GROUP,
        adminReadAt: null,
        forumTopicId: null,
        chatMemberships: [{ userId: 'noah' }],
      }),
  },
  chatMembership: { findMany: (): Promise<unknown[]> => Promise.resolve([]) },
  message: {
    // like Prisma: the page starts at the cursor itself, and `skip` leaves that many out
    findMany: ({
      take,
      cursor,
      skip = 0,
    }: {
      take: number;
      cursor?: { uuid: string };
      skip?: number;
    }): Promise<unknown[]> => {
      const start =
        cursor === undefined ? 0 : stored.findIndex((message) => message.uuid === cursor.uuid);
      return Promise.resolve(stored.slice(start + skip, start + skip + take));
    },
    groupBy: (): Promise<unknown[]> => Promise.resolve([]),
  },
};

const caller = createCallerFactory(createTRPCRouter({ getChatMessages }))({
  user: { uuid: 'noah', group_ids: [], name: 'Noah', email: 'noah@example.test' },
  prisma,
  locale: 'de',
} as unknown as Context);

/** Scrolls back to the first message, and gives the ids of every page. */
const loadAllPages = async (limit: number): Promise<string[][]> => {
  const pages: string[][] = [];
  let cursor: string | undefined;
  do {
    const page = await caller.getChatMessages({ chatId: CHAT, limit, cursor });
    pages.push(page.items.map((item) => item.id));
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return pages;
};

it.each([
  ['the last page is not full', 95, [25, 25, 25, 20]],
  ['the last page is exactly full', 50, [25, 25]],
  ['one message is left for the last page', 26, [25, 1]],
  ['all messages fit on one page', 25, [25]],
  ['the chat is empty', 0, [0]],
])('scrolling back shows every message once when %s', async (_, count, pageSizes) => {
  stored = Array.from({ length: count }, (_value, index) => ({
    uuid: `message-${count - index}`,
    createdAt: new Date(0),
    senderId: 'lea',
    sender: { name: 'Lea' },
    type: 'TEXT_MSG',
    messageEvents: [],
    contentVersions: [{ payload: { text: 'Hallo' } }],
    reactions: [],
    replies: [],
  }));

  const pages = await loadAllPages(25);

  expect(pages.flat()).toEqual(stored.map((message) => message.uuid));
  expect(pages.map((page) => page.length)).toEqual(pageSizes);
});
