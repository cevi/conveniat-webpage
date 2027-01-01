/**
 * @jest-environment node
 */
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: jest.fn().mockResolvedValue(true) },
}));
jest.mock('@/lib/db/publish-membership-revoked', () => ({ publishMembershipRevoked: jest.fn() }));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): unknown => ({ debug: jest.fn(), info: jest.fn(), error: jest.fn() }),
}));

import {
  type CourseChatEntry,
  syncCourseChat,
} from '@/features/payload-cms/payload-cms/utils/sync-course-chat';
import { publishMembershipRevoked } from '@/lib/db/publish-membership-revoked';
import type { PrismaClientOrTransaction } from '@/types/types';

interface Membership {
  userId: string;
  chatPermission: string;
}
interface Chat {
  uuid: string;
  name: string;
  status: string;
  capabilities: string[];
  archivedAt: Date | null;
  membersHidden: boolean;
  chatMemberships: Membership[];
}
interface In {
  in: string[];
}
interface SystemMessage {
  contentVersions: { create: { payload: { de: string } }[] };
}

/** The tables the sync reads and writes, for the one block of these tests. */
let chat: Chat | null;
let enrolled: string[];
let messages: string[];
let removedTraces: string[];
let chatUpdates: number;

const known = ['lea', 'tim', 'mia', 'noah'];
const textOf = (message: SystemMessage): string =>
  message.contentVersions.create[0]?.payload.de ?? '';

const tables: Record<string, Record<string, (query: never) => Promise<unknown>>> = {
  user: {
    findMany: ({ where }: { where: { uuid: In } }) =>
      Promise.resolve(
        known.filter((id) => where.uuid.in.includes(id)).map((id) => ({ uuid: id, name: id })),
      ),
  },
  enrollment: {
    findMany: () => Promise.resolve(enrolled.map((id) => ({ user: { uuid: id, name: id } }))),
  },
  chat: {
    findFirst: () => Promise.resolve(chat && structuredClone(chat)),
    create: ({
      data,
    }: {
      data: Omit<Chat, 'chatMemberships'> & {
        chatMemberships: { create: Membership[] };
        messages: { create: SystemMessage };
      };
    }) => {
      chat = {
        ...data,
        uuid: 'chat',
        status: 'OPEN',
        archivedAt: null,
        chatMemberships: data.chatMemberships.create,
      };
      messages.push(textOf(data.messages.create));
      return Promise.resolve({ uuid: 'chat' });
    },
    update: ({ data }: { data: Partial<Chat> }) => {
      chatUpdates += 1;
      Object.assign(chat ?? {}, data);
      return Promise.resolve();
    },
  },
  chatMembership: {
    createMany: ({ data }: { data: Membership[] }) => {
      chat?.chatMemberships.push(...data);
      return Promise.resolve();
    },
    deleteMany: ({ where }: { where: { userId: In } }) => {
      if (chat) {
        chat.chatMemberships = chat.chatMemberships.filter(
          ({ userId }) => !where.userId.in.includes(userId),
        );
      }
      return Promise.resolve();
    },
    updateMany: ({ where, data }: { where: { userId: In }; data: Partial<Membership> }) => {
      for (const membership of chat?.chatMemberships ?? []) {
        if (where.userId.in.includes(membership.userId)) Object.assign(membership, data);
      }
      return Promise.resolve();
    },
  },
  message: {
    create: ({ data }: { data: SystemMessage }) => {
      messages.push(textOf(data));
      return Promise.resolve();
    },
    deleteMany: () => {
      removedTraces.push('messages');
      return Promise.resolve();
    },
  },
  messageReaction: {
    deleteMany: () => {
      removedTraces.push('reactions');
      return Promise.resolve();
    },
  },
};

const block = (changes: Partial<CourseChatEntry> = {}): CourseChatEntry => ({
  id: 'block',
  title: 'Seilbrücke',
  organiser: ['lea'],
  group_chat: 'organisers',
  group_chat_members_visible: true,
  hide_participant_list: false,
  ...changes,
});

const sync = async (entry: CourseChatEntry, isModeChanged = false): Promise<void> => {
  const callbacks: (() => void)[] = [];
  await syncCourseChat(
    { ...tables, $executeRaw: jest.fn() } as unknown as PrismaClientOrTransaction,
    entry,
    (callback) => callbacks.push(callback),
    isModeChanged,
  );
  for (const callback of callbacks) callback();
};

const members = (): Record<string, string> =>
  Object.fromEntries(
    (chat?.chatMemberships ?? []).map(({ userId, chatPermission }) => [userId, chatPermission]),
  );

beforeEach(() => {
  jest.clearAllMocks();
  chat = null;
  enrolled = ['mia'];
  messages = [];
  removedTraces = [];
  chatUpdates = 0;
});

describe('the group chat of a programme block', () => {
  it('opens once the block has an organiser', async () => {
    await sync(block({ organiser: [] }));
    expect(chat).toBeNull();

    await sync(block());
    expect(chat).toMatchObject({ name: 'Seilbrücke', membersHidden: false });
    expect(members()).toEqual({ lea: 'ADMIN', mia: 'GUEST' });
  });

  it.each([
    ['the editors chose none', { group_chat: 'none' as const }],
    ['the block was saved before there was a choice', { group_chat: null }],
    ['the participant list is hidden', { hide_participant_list: true }],
  ])('does not open when %s', async (_label, changes) => {
    await sync(block(changes));
    expect(chat).toBeNull();
  });

  it('follows the enrolments and the organisers', async () => {
    await sync(block());
    enrolled = ['noah', 'lea'];
    await sync(block({ organiser: ['tim'] }));

    expect(members()).toEqual({ lea: 'GUEST', noah: 'GUEST', tim: 'ADMIN' });
    expect(messages).toEqual([
      'Neuer Chat erstellt',
      'noah ist der Gruppe beigetreten',
      'tim ist als Admin beigetreten',
      'mia hat die Gruppe verlassen',
    ]);
    expect(publishMembershipRevoked).toHaveBeenCalledWith('mia', 'chat', 'system');
  });

  it('writes nothing when everything is as it should be', async () => {
    await sync(block());
    await sync(block());

    expect(chatUpdates).toBe(0);
    expect(messages).toHaveLength(1);
  });

  it('lets everybody write, and takes it back', async () => {
    await sync(block({ group_chat: 'everyone', group_chat_members_visible: false }));
    expect(members()).toEqual({ lea: 'ADMIN', mia: 'MEMBER' });
    // whoever writes is seen
    expect(chat?.membersHidden).toBe(false);

    await sync(block());
    expect(members()).toEqual({ lea: 'ADMIN', mia: 'GUEST' });
  });

  it('says nothing about who joins where the enrolled people do not see each other', async () => {
    await sync(block({ group_chat_members_visible: false }));
    enrolled = ['noah'];
    await sync(block({ group_chat_members_visible: false }));

    expect(members()).toEqual({ lea: 'ADMIN', noah: 'GUEST' });
    expect(messages).toEqual(['Neuer Chat erstellt']);
    expect(chat?.capabilities).not.toContain('EMOJI_REACTIONS');
  });

  it('removes what names the others when they are hidden later', async () => {
    await sync(block());
    await sync(block({ group_chat_members_visible: false }));

    expect(removedTraces).toEqual(['messages', 'reactions']);
    expect(chat).toMatchObject({ membersHidden: true });
    expect(chat?.capabilities).not.toContain('EMOJI_REACTIONS');

    await sync(block());
    expect(chat?.capabilities).toContain('EMOJI_REACTIONS');
  });

  it('closes when it is switched off, takes nobody in, and opens again', async () => {
    await sync(block());
    await sync(block({ group_chat: 'none' }), true);
    expect(chat?.archivedAt).toBeInstanceOf(Date);

    enrolled = ['mia', 'noah'];
    await sync(block({ group_chat: 'none' }));
    expect(members()).toEqual({ lea: 'ADMIN', mia: 'GUEST' });

    await sync(block(), true);
    expect(chat?.archivedAt).toBeNull();
    expect(members()).toEqual({ lea: 'ADMIN', mia: 'GUEST', noah: 'GUEST' });
  });
});
