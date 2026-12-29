import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    // the groups the forum's rights read, none of them held here
    CEVIDB_GROUP_FULL_ADMIN: [],
    CEVIDB_GROUP_WEB_CORE_TEAM: [],
    CEVIDB_GROUP_LVZ: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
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
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  get default(): unknown {
    return prisma;
  },
}));

/** the admin panel's switch, "Beiträge vor Veröffentlichung freigeben" */
let moderationRequired = false;
jest.mock('@/lib/read-feature-flags', () => ({
  readFeatureFlag: (name: string): Promise<boolean> =>
    Promise.resolve(name === 'forumModerationRequired' ? moderationRequired : true),
}));
jest.mock('@/lib/db/redis', () => ({
  redis: { eval: (): Promise<number> => Promise.resolve(1) },
}));
const publish = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: (...arguments_: unknown[]): unknown => publish(...arguments_) },
}));
jest.mock('@/lib/ability', () => ({
  Ability: { can: (): Promise<boolean> => Promise.resolve(true) },
}));
const shifts = new Map<string, { scheduleId: string; start: Date; end: Date }>();
jest.mock('@/features/chat/api/utils/piket-service', () => ({
  findActivePiketShift: (userId: string): Promise<unknown> => Promise.resolve(shifts.get(userId)),
  getActivePiketMembers: (): Promise<unknown[]> =>
    Promise.resolve([...shifts.keys()].map((id) => ({ id, name: id }))),
}));
const sendNotification = jest.fn<Promise<unknown>, unknown[]>(() => Promise.resolve({}));
jest.mock('@/lib/push/send-notification', () => ({
  sendNotification: (...arguments_: unknown[]): unknown => sendNotification(...arguments_),
}));

import {
  approveForumPost,
  createForumPost,
  updateForumPostSubscription,
} from '@/features/chat/api/forum/forum-mutations';
import { ChatMembershipPermission, ChatType } from '@/lib/prisma/enums';
import { getPayload } from 'payload';

const TOPIC = '0193f1a0-0000-7000-8000-000000000001';
const POST = '0193f1a0-0000-7000-8000-0000000000aa';

let memberships: {
  userId: string;
  chatPermission: ChatMembershipPermission;
  subscribed: boolean;
}[];
let posts: Map<string, { approvedAt: Date | null; approvedById?: string }>;
/** the topic's own checkbox "Beiträge vor Veröffentlichung freigeben" */
let topicModerationRequired: boolean;
/** posts a moderator or flags hid */
let hiddenPosts: Set<string>;
/** who follows which post, as `userId:postId` */
let subscriptions: Set<string>;
let audit: Record<string, unknown>[];

const membershipOf = (userId: string): (typeof memberships)[number] | undefined =>
  memberships.find((membership) => membership.userId === userId);

const prisma = {
  $transaction: <T>(callback: (tx: unknown) => Promise<T>): Promise<T> => callback(prisma),
  $executeRaw: (): Promise<number> => Promise.resolve(0),
  chat: {
    findUnique: ({
      where,
      select,
    }: {
      where: { uuid: string };
      select: { chatMemberships?: { where: { userId: string } } };
    }): Promise<unknown> =>
      Promise.resolve({
        uuid: where.uuid,
        name: 'Platz & Infrastruktur',
        type: ChatType.FORUM,
        capabilities: [],
        status: 'OPEN',
        archivedAt: null,
        // only the caller's own membership, as the query asks for
        chatMemberships: memberships
          .filter((m) => m.userId === select.chatMemberships?.where.userId)
          .map((m) => ({ userId: m.userId, chatPermission: m.chatPermission })),
      }),
    update: (): Promise<void> => Promise.resolve(),
  },
  chatMembership: {
    upsert: ({
      create,
    }: {
      create: { userId: string; chatPermission: ChatMembershipPermission };
    }): Promise<void> => {
      if (membershipOf(create.userId) === undefined) {
        memberships.push({ ...create, subscribed: false });
      }
      return Promise.resolve();
    },
    findUnique: ({ where }: { where: { userId_chatId: { userId: string } } }): Promise<unknown> => {
      const membership = membershipOf(where.userId_chatId.userId);
      return Promise.resolve(
        membership === undefined
          ? null
          : { chatPermission: membership.chatPermission, chat: { type: ChatType.FORUM } },
      );
    },
    findMany: ({
      where,
    }: {
      where: { subscribedAt?: unknown; chatPermission?: { in: string[] } };
    }): Promise<unknown[]> =>
      Promise.resolve(
        memberships
          .filter((m) => where.subscribedAt === undefined || m.subscribed)
          .filter(
            (m) =>
              where.chatPermission === undefined ||
              where.chatPermission.in.includes(m.chatPermission),
          )
          .map((m) => ({ userId: m.userId })),
      ),
  },
  message: {
    findUnique: (): Promise<unknown> => Promise.resolve(null),
    create: ({ data }: { data: { uuid: string } }): Promise<unknown> =>
      Promise.resolve({ uuid: data.uuid, createdAt: new Date() }),
  },
  forumPost: {
    create: ({ data }: { data: { messageId: string; approvedAt: Date | null } }): Promise<void> => {
      posts.set(data.messageId, { approvedAt: data.approvedAt });
      return Promise.resolve();
    },
    findUnique: ({ where }: { where: { messageId: string } }): Promise<unknown> =>
      Promise.resolve({
        messageId: where.messageId,
        chatId: TOPIC,
        title: 'Spam? Nein, ein Problem',
        status: 'OPEN',
        statusChangedById: null,
        mergedIntoId: null,
        pinnedAt: null,
        answerMessageId: null,
        approvedAt: posts.get(where.messageId)?.approvedAt ?? null,
        chat: { name: 'Platz & Infrastruktur', type: ChatType.FORUM },
        message: {
          senderId: 'noah',
          deletedAt: null,
          forumRemoval: hiddenPosts.has(where.messageId) ? { kind: 'HIDDEN' } : null,
        },
      }),
    // a post of a topic the caller is in
    findFirst: ({ where }: { where: { messageId: string } }): Promise<unknown> =>
      Promise.resolve(posts.has(where.messageId) ? { messageId: where.messageId } : null),
    findUniqueOrThrow: ({ where }: { where: { messageId: string } }): Promise<unknown> =>
      Promise.resolve({
        approvedAt: posts.get(where.messageId)?.approvedAt ?? null,
        message: {
          createdAt: new Date(),
          sender: { name: 'Noah v/o Biber' },
          contentVersions: [{ payload: { text: 'Beschreibung', images: [] } }],
        },
      }),
    update: ({
      where,
      data,
    }: {
      where: { messageId: string };
      data: { approvedAt: Date; approvedById: string };
    }): Promise<void> => {
      posts.set(where.messageId, data);
      return Promise.resolve();
    },
  },
  forumPostAssignment: {
    // nobody was asked to look after a post here
    findMany: (): Promise<unknown[]> => Promise.resolve([]),
    findFirst: (): Promise<null> => Promise.resolve(null),
  },
  forumAuditEvent: {
    create: ({ data }: { data: Record<string, unknown> }): Promise<void> => {
      audit.push(data);
      return Promise.resolve();
    },
  },
  threadSubscription: {
    createMany: (): Promise<void> => Promise.resolve(),
    upsert: ({ create }: { create: { userId: string; messageId: string } }): Promise<void> => {
      subscriptions.add(`${create.userId}:${create.messageId}`);
      return Promise.resolve();
    },
    findMany: (): Promise<unknown[]> => Promise.resolve([]),
  },
};

const createCaller = createCallerFactory(
  createTRPCRouter({ createForumPost, approveForumPost, updateForumPostSubscription }),
);
const as = (uuid: string): ReturnType<typeof createCaller> =>
  createCaller({
    user: { uuid, group_ids: [], name: `${uuid} v/o Test`, email: `${uuid}@example.test` },
    prisma,
    locale: 'de',
  } as unknown as Context);

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** who got a push of which kind */
const pushedTo = (): Record<string, string[]> =>
  Object.fromEntries(
    sendNotification.mock.calls.map((call) => [
      (call[4] as { kind: string }).kind,
      call[1] as string[],
    ]),
  );

const write = (author: string): Promise<{ pending: boolean }> =>
  as(author).createForumPost({ topicId: TOPIC, postId: POST, title: 'Spam? Nein, ein Problem' });

beforeEach(() => {
  moderationRequired = false;
  memberships = [
    { userId: 'mira', chatPermission: ChatMembershipPermission.ADMIN, subscribed: false },
    { userId: 'noah', chatPermission: ChatMembershipPermission.MEMBER, subscribed: false },
    { userId: 'sina', chatPermission: ChatMembershipPermission.MEMBER, subscribed: true },
  ];
  posts = new Map();
  audit = [];
  topicModerationRequired = false;
  hiddenPosts = new Set();
  subscriptions = new Set();
  jest.mocked(getPayload).mockResolvedValue({
    find: () =>
      Promise.resolve({
        docs: [{ chatUuid: TOPIC, moderationRequired: topicModerationRequired }],
      }),
  } as never);
  shifts.clear();
  shifts.set('lea', { scheduleId: 'shift', start: new Date(0), end: new Date(8.64e15) });
  sendNotification.mockClear();
  publish.mockClear();
});

describe('forum moderation', () => {
  it('publishes a post at once while the admin panel does not ask for approval', async () => {
    const { pending } = await write('noah');

    expect(pending).toBe(false);
    expect(posts.get(POST)?.approvedAt).toBeInstanceOf(Date);
  });

  it('holds a post back while approval is required, and tells only the moderators', async () => {
    moderationRequired = true;
    const { pending } = await write('noah');
    await settle();

    expect(pending).toBe(true);
    expect(posts.get(POST)?.approvedAt).toBeNull();
    // the Kernteam of the topic and the piket on duty, nobody else; no live event either
    expect(pushedTo()).toEqual({ SUPPORT: ['mira', 'lea'] });
    expect(publish).not.toHaveBeenCalled();
  });

  it('needs no approval for a post by the Kernteam', async () => {
    moderationRequired = true;
    const { pending } = await write('mira');

    expect(pending).toBe(false);
  });

  it('makes a post public when the piket approves it, and only then announces it', async () => {
    moderationRequired = true;
    await write('noah');
    await settle();
    sendNotification.mockClear();

    await as('lea').approveForumPost({ postId: POST });
    await settle();

    expect(posts.get(POST)?.approvedAt).toBeInstanceOf(Date);
    expect(posts.get(POST)?.approvedById).toBe('lea');
    expect(audit).toEqual([
      expect.objectContaining({ action: 'APPROVED', actorId: 'lea', capacity: 'PIKET' }),
    ]);
    // the subscribers of the topic hear of it now, the piket as a report
    expect(pushedTo()).toEqual({ SUPPORT: ['lea'], CHAT: ['sina'] });
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ type: 'new_message' }));
  });

  it('approves once, however often it is asked', async () => {
    moderationRequired = true;
    await write('noah');
    await as('lea').approveForumPost({ postId: POST });
    await as('mira').approveForumPost({ postId: POST });

    expect(audit).toHaveLength(1);
  });

  it('refuses the approval of someone who is no moderator', async () => {
    moderationRequired = true;
    await write('noah');

    await expect(as('sina').approveForumPost({ postId: POST })).rejects.toMatchObject({
      reason: 'notAllowed',
    });
    expect(posts.get(POST)?.approvedAt).toBeNull();
  });

  it('holds a post back in a topic whose editors ask for approval', async () => {
    topicModerationRequired = true;
    const { pending } = await write('noah');

    expect(pending).toBe(true);
    expect(posts.get(POST)?.approvedAt).toBeNull();
  });

  it('refuses a private report, which conversations replaced, instead of publishing it', async () => {
    await expect(
      as('tim').createForumPost({ topicId: TOPIC, postId: POST, title: 'Etwas', private: true }),
    ).rejects.toMatchObject({ reason: 'conversationsUnavailable' });
    expect(posts.size).toBe(0);
    expect(publish).not.toHaveBeenCalled();
  });

  it('lets another member of the topic follow a public post', async () => {
    await write('noah');

    await as('sina').updateForumPostSubscription({ postId: POST, subscribed: true });

    expect(subscriptions.has(`sina:${POST}`)).toBe(true);
  });

  it('does not let another member follow a post waiting for approval', async () => {
    moderationRequired = true;
    await write('noah');

    await expect(
      as('sina').updateForumPostSubscription({ postId: POST, subscribed: true }),
    ).rejects.toMatchObject({ reason: 'postGone' });
    expect(subscriptions.size).toBe(0);
  });

  it('does not let another member follow a hidden post', async () => {
    await write('noah');
    hiddenPosts.add(POST);

    await expect(
      as('sina').updateForumPostSubscription({ postId: POST, subscribed: true }),
    ).rejects.toMatchObject({ reason: 'postGone' });
    expect(subscriptions.size).toBe(0);
  });
});
