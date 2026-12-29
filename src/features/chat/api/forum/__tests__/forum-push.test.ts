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

let memberships: { userId: string; subscribed: boolean; admin?: boolean }[];
let threadSubscribers: string[];
/** who hid the conversation from their chat list */
let hiddenFor: string[];
let piket: string[];
/** whom the post was forwarded to, or who took it */
let assignees: string[];
/** the post the thread belongs to, as the database holds it */
let storedPost: { approvedAt: Date | null; hidden: boolean };

jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    chatMembership: {
      findMany: ({
        where,
      }: {
        where: { subscribedAt?: unknown; userId?: { not: string }; chatPermission?: unknown };
      }): Promise<unknown[]> =>
        Promise.resolve(
          memberships
            .filter((m) => where.subscribedAt === undefined || m.subscribed)
            .filter((m) => where.chatPermission === undefined || m.admin === true)
            .filter((m) => m.userId !== where.userId?.not)
            .map((m) => ({ userId: m.userId })),
        ),
    },
    threadSubscription: {
      findMany: ({
        where,
      }: {
        where: { user: { chatMemberships: { some: { hasDeleted?: boolean } } } };
      }): Promise<unknown[]> =>
        Promise.resolve(
          threadSubscribers
            .filter(
              (userId) =>
                where.user.chatMemberships.some.hasDeleted !== false || !hiddenFor.includes(userId),
            )
            .map((userId) => ({ userId })),
        ),
    },
    forumPost: {
      findUnique: (): Promise<unknown> =>
        Promise.resolve({
          messageId: 'post',
          chatId: 'topic',
          approvedAt: storedPost.approvedAt,
          message: {
            senderId: 'noah',
            forumRemoval: storedPost.hidden ? { kind: 'HIDDEN' } : null,
          },
        }),
    },
    forumPostAssignment: {
      findMany: (): Promise<unknown[]> =>
        Promise.resolve(assignees.map((assigneeId) => ({ assigneeId }))),
    },
  },
}));
jest.mock('@/features/chat/api/utils/piket-service', () => ({
  getActivePiketMembers: (): Promise<unknown[]> =>
    Promise.resolve(piket.map((id) => ({ id, name: id }))),
}));
const sendNotification = jest.fn<Promise<unknown>, unknown[]>(() => Promise.resolve({}));
jest.mock('@/lib/push/send-notification', () => ({
  sendNotification: (...arguments_: unknown[]): unknown => sendNotification(...arguments_),
}));

import {
  pushForumPerson,
  pushForumThread,
  pushNewForumPost,
} from '@/features/chat/api/forum/forum-push';
import { PushNotificationKind } from '@/lib/prisma/enums';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** who got a push of which kind */
const delivered = (): Record<string, string[]> =>
  Object.fromEntries(
    sendNotification.mock.calls.map((call) => [
      (call[4] as { kind: string }).kind,
      call[1] as string[],
    ]),
  );

/** who got a push, by the switch in Einstellungen that turns it off for them */
const deliveredBySwitch = (): Record<string, string[]> =>
  Object.fromEntries(
    sendNotification.mock.calls.map((call) => [
      (call[4] as { offSwitch: string }).offSwitch,
      call[1] as string[],
    ]),
  );

const post = {
  chatId: 'topic',
  postId: 'post',
  title: 'Toitoi in der Mitte ist voll',
  text: 'Seit gestern Abend voll.',
  topicName: 'Platz & Infrastruktur',
  senderId: 'noah',
  senderName: 'Noah v/o Biber',
};

beforeEach(() => {
  memberships = [
    { userId: 'noah', subscribed: true },
    { userId: 'sina', subscribed: true },
    { userId: 'mats', subscribed: false },
    { userId: 'lea', subscribed: true },
  ];
  threadSubscribers = ['noah', 'sina'];
  hiddenFor = [];
  piket = ['lea'];
  assignees = [];
  storedPost = { approvedAt: new Date(), hidden: false };
  sendNotification.mockClear();
});

describe('forum pushes', () => {
  it('sends a member’s post to the piket as a report and to subscribers as a post', async () => {
    pushNewForumPost({ ...post, byTopicAdmin: false });
    await settle();

    expect(delivered()).toEqual({
      [PushNotificationKind.SUPPORT]: ['lea'],
      [PushNotificationKind.CHAT]: ['sina'],
    });
  });

  it('sends a Kernteam post to the whole audience', async () => {
    pushNewForumPost({ ...post, senderId: 'mira', byTopicAdmin: true });
    await settle();

    expect(delivered()).toEqual({
      [PushNotificationKind.ANNOUNCEMENT]: ['noah', 'sina', 'mats', 'lea'],
    });
  });

  it('sends a comment to the post’s subscribers and the piket, never to its author', async () => {
    pushForumThread({
      chatId: 'topic',
      postId: 'post',
      messageId: 'comment',
      postTitle: post.title,
      text: 'Das rechte geht noch.',
      actorId: 'sina',
      senderName: 'Sina v/o Rubin',
      includePiket: true,
    });
    await settle();

    expect(deliveredBySwitch()).toEqual({ forum: ['noah'], none: ['lea'] });
    expect(sendNotification).toHaveBeenCalledWith(
      'Das rechte geht noch.',
      ['noah'],
      'topic',
      'comment',
      expect.objectContaining({ path: '/app/forum/post', chatName: post.title }),
    );
  });

  it('lets "Forum" turn off a post by the Kernteam', async () => {
    pushNewForumPost({ ...post, senderId: 'mira', byTopicAdmin: true });
    await settle();

    expect(deliveredBySwitch()).toEqual({ forum: ['noah', 'sina', 'mats', 'lea'] });
  });

  it('keeps a new post on for a subscriber of the topic’s Kernteam', async () => {
    memberships = [
      { userId: 'sina', subscribed: true },
      { userId: 'mira', subscribed: true, admin: true },
    ];
    piket = [];
    pushNewForumPost({ ...post, byTopicAdmin: false });
    await settle();

    expect(deliveredBySwitch()).toEqual({ none: ['mira'], forum: ['sina'] });
  });

  it('keeps a status change on for the Kernteam, the piket and whoever has the post', async () => {
    memberships = [{ userId: 'mira', subscribed: false, admin: true }];
    threadSubscribers = ['noah', 'sina', 'mira', 'lea', 'mats'];
    assignees = ['mats'];
    pushForumThread({
      chatId: 'topic',
      postId: 'post',
      postTitle: post.title,
      text: 'In Arbeit',
      actorId: 'sina',
      includePiket: false,
    });
    await settle();

    expect(deliveredBySwitch()).toEqual({ none: ['mira', 'lea', 'mats'], forum: ['noah'] });
  });

  it.each([
    [true, 'none'],
    [false, 'forum'],
  ])('a push to one person who is on duty for it: %s', async (isDuty, offSwitch) => {
    pushForumPerson({
      chatId: 'topic',
      postId: 'post',
      postTitle: post.title,
      text: 'Weitergeleitet',
      recipientId: 'mats',
      isDuty,
    });
    await settle();

    expect(deliveredBySwitch()).toEqual({ [offSwitch]: ['mats'] });
  });

  it('sends nothing to a subscriber who still has the conversation hidden', async () => {
    hiddenFor = ['sina'];
    pushForumThread({
      chatId: 'conversation',
      postId: 'post',
      messageId: 'comment',
      postTitle: post.title,
      text: 'Wir kümmern uns darum.',
      actorId: 'lea',
      includePiket: false,
    });
    await settle();

    expect(delivered()).toEqual({ [PushNotificationKind.CHAT]: ['noah'] });
  });

  it.each([
    ['waits for approval', { approvedAt: null, hidden: false }],
    ['was hidden', { approvedAt: new Date(), hidden: true }],
  ])(
    'sends nothing about a post that %s to a subscriber who no longer sees it',
    async (_, state) => {
      storedPost = state;
      threadSubscribers = ['noah', 'sina'];
      pushForumThread({
        chatId: 'topic',
        postId: 'post',
        messageId: 'comment',
        postTitle: post.title,
        text: 'Wir schauen es an.',
        actorId: 'lea',
        includePiket: false,
      });
      await settle();

      // Noah wrote the post and still sees it; Sina, who only reads the topic, does not
      expect(sendNotification).toHaveBeenCalledWith(
        'Wir schauen es an.',
        ['noah'],
        'topic',
        'comment',
        expect.anything(),
      );
    },
  );
});
