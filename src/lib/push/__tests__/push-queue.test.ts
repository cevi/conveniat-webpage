jest.mock('@payload-config', () => ({}), { virtual: true });

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    NEXT_PUBLIC_APP_HOST_URL: 'https://example.test',
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'public',
    VAPID_PRIVATE_KEY: 'private',
  },
}));

const mockFind = jest.fn();
const mockPayloadDelete = jest.fn().mockResolvedValue({ docs: [] });
jest.mock('payload', () => ({
  getPayload: (): { find: jest.Mock; delete: jest.Mock } => ({
    find: mockFind,
    delete: mockPayloadDelete,
  }),
}));

const mockSendPushToDevice = jest.fn();
jest.mock('@/lib/push/push-transport', () => ({
  ...jest.requireActual<object>('@/lib/push/push-transport'),
  sendPushToDevice: (...args: unknown[]): unknown => mockSendPushToDevice(...args),
}));

/** The Cevi.DB ids of blocked people; nobody unless a test says so. */
const mockBlocked = new Set<number>();
jest.mock('@/features/next-auth/user-blocks/user-blocks', () => ({
  getBlockedCeviDatabaseIds: (): Promise<Set<number>> => Promise.resolve(mockBlocked),
}));

jest.mock('@/lib/push-metrics', () => ({
  recordPushSend: jest.fn(),
  recordPushRecipients: jest.fn(),
  recordPushDeliveriesEnqueued: jest.fn(),
  recordPushDeliveriesDropped: jest.fn(),
  recordPushDeliveriesSkipped: jest.fn(),
  recordPushNotificationCompleted: jest.fn(),
  registerPushQueueGauges: jest.fn(),
}));

// The factory has to build the logger itself: `jest.mock` is hoisted above any const
// it would close over, and the module under test calls `createLogger` on load.
jest.mock('@/utils/server-logger', () => {
  const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { createLogger: (): typeof logger => logger, __logger: logger };
});

/** Rows each claim hands out, in order; a claim past the end finds nothing due. */
const claimBatches: unknown[][] = [];
const mockNotificationCreate = jest.fn().mockResolvedValue({ id: 'notification-1' });
const mockLogCreateMany = jest.fn().mockResolvedValue({ count: 0 });
const mockNotificationFindMany = jest.fn();
const mockNotificationUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
const mockLogUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
const mockPendingGroups = jest.fn().mockResolvedValue([]);
/** The chat messages a batch finds deleted; none unless a test says so. */
const mockDeletedMessages = jest.fn().mockResolvedValue([]);
/** What people turned off: the user's column, by their id. Nobody turned anything off by default. */
const switchedOff = new Map<string, string>();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    $queryRaw: (strings: TemplateStringsArray): Promise<unknown[]> =>
      Promise.resolve(
        strings.join('').includes('FOR UPDATE SKIP LOCKED') ? (claimBatches.shift() ?? []) : [],
      ),
    $transaction: (work: (transaction: unknown) => Promise<unknown>): Promise<unknown> =>
      work({
        pushNotification: { create: mockNotificationCreate },
        pushNotificationLog: { createMany: mockLogCreateMany },
      }),
    pushNotification: {
      findMany: (...args: unknown[]): unknown => mockNotificationFindMany(...args),
      updateMany: (...args: unknown[]): unknown => mockNotificationUpdateMany(...args),
      findUniqueOrThrow: (): unknown =>
        Promise.resolve({
          kind: 'EMERGENCY',
          createdAt: new Date(Date.now() - 4000),
          chatId: 'chat-1',
          messageId: undefined,
        }),
    },
    user: {
      findMany: ({
        where,
      }: {
        where: { uuid: { in: string[] } } & Record<string, unknown>;
      }): Promise<{ uuid: string }[]> =>
        Promise.resolve(
          where.uuid.in
            .filter((uuid) => where[switchedOff.get(uuid) ?? ''] === false)
            .map((uuid) => ({ uuid })),
        ),
    },
    message: {
      findMany: (...args: unknown[]): unknown => mockDeletedMessages(...args),
    },
    pushNotificationLog: {
      updateMany: (...args: unknown[]): unknown => mockLogUpdateMany(...args),
      groupBy: (query: { by: string[] }): unknown =>
        query.by[0] === 'notificationId' ? mockPendingGroups() : Promise.resolve([]),
    },
  },
}));

import {
  recordPushDeliveriesDropped,
  recordPushDeliveriesSkipped,
  recordPushRecipients,
} from '@/lib/push-metrics';
import { drainPushQueue, enqueuePushNotification } from '@/lib/push/push-queue';

interface MockLogger {
  info: jest.Mock;
  warn: jest.Mock;
  error: jest.Mock;
}
const { __logger: mockLogger } = jest.requireMock<{ __logger: MockLogger }>(
  '@/utils/server-logger',
);

const hour = 60 * 60 * 1000;

/** What the queue writes to a push it completes. */
interface CompletionUpdate {
  where: Record<string, unknown>;
  data: { completedAt: unknown; title?: string; body?: string };
}

const notification = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'notification-1',
  kind: 'ANNOUNCEMENT',
  title: 'conveniat27',
  body: 'Das Gesamtlager startet morgen',
  url: 'https://example.test/app/chat/chat-1',
  chatId: 'chat-1',
  messageId: 'message-1',
  notificationType: null,
  ignoreIfUrlMatches: true,
  createdAt: new Date(),
  expiresAt: new Date(Date.now() + hour),
  completedAt: null,
  ...overrides,
});

const claimed = (id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  userId: `user-${id}`,
  subscriptionId: `sub-${id}`,
  notificationId: 'notification-1',
  attempts: 1,
  channel: 'WEB_PUSH',
  ...overrides,
});

const webSubscription = (id: string): Record<string, unknown> => ({
  id,
  platform: 'web',
  endpoint: `https://push.example.test/${id}`,
  keys: { p256dh: 'p256dh', auth: 'auth' },
});

/** The subscriptions a batch finds in Mongo: one per claimed row unless told otherwise. */
const givenSubscriptions = (ids: string[]): void => {
  mockFind.mockResolvedValue({ docs: ids.map((id) => webSubscription(id)) });
};

const writesOf = (): { where: { id: { in: string[] } }; data: Record<string, unknown> }[] =>
  (mockLogUpdateMany.mock.calls as unknown[][]).map(
    (call) => call[0] as { where: { id: { in: string[] } }; data: Record<string, unknown> },
  );

beforeEach(() => {
  jest.clearAllMocks();
  claimBatches.length = 0;
  switchedOff.clear();
  mockBlocked.clear();
  mockNotificationFindMany.mockResolvedValue([notification()]);
  mockDeletedMessages.mockResolvedValue([]);
  mockSendPushToDevice.mockResolvedValue({ outcome: 'accepted' });
});

describe('enqueuePushNotification', () => {
  const push = {
    kind: 'EMERGENCY' as const,
    offSwitch: 'none' as const,
    recipientUserIds: ['anna', 'ben', 'cleo'],
    title: 'Piket',
    body: '*Notfall* beim Hof Züri 11',
    chatId: 'chat-1',
  };

  beforeEach(() => {
    mockFind.mockResolvedValue({
      docs: [
        { id: 'sub-anna-phone', user: 'anna', platform: 'ios' },
        { id: 'sub-anna-laptop', user: 'anna', platform: 'web' },
        { id: 'sub-ben', user: 'ben', platform: 'web' },
      ],
    });
  });

  it('stores one delivery per device, with the priority and lifetime of its kind', async () => {
    const before = Date.now();

    const result = await enqueuePushNotification(push);
    await drainPushQueue('urgent');

    expect(result).toEqual({ notificationId: 'notification-1', deliveries: 3, people: 2 });
    const rows = (
      (mockLogCreateMany.mock.calls as unknown[][])[0]?.[0] as { data: Record<string, unknown>[] }
    ).data;
    expect(rows.map((row) => [row['subscriptionId'], row['channel'], row['priority']])).toEqual([
      ['sub-anna-phone', 'NATIVE_FCM', 3],
      ['sub-anna-laptop', 'WEB_PUSH', 3],
      ['sub-ben', 'WEB_PUSH', 3],
    ]);
    const { data } = (mockNotificationCreate.mock.calls as unknown[][])[0]?.[0] as {
      data: { body: string; expiresAt: Date };
    };
    // Stored the way the device shows it, so a retry sends exactly what the first try did.
    expect(data.body).toBe('Notfall beim Hof Züri 11');
    expect(data.expiresAt.getTime() - before).toBeGreaterThanOrEqual(hour);
    expect(recordPushRecipients).toHaveBeenCalledWith('EMERGENCY', 2, 1);
  });

  it('holds a delayed push back until it is due', async () => {
    jest.useFakeTimers();
    try {
      await enqueuePushNotification({ ...push, delaySeconds: 5 });

      const rows = (
        (mockLogCreateMany.mock.calls as unknown[][])[0]?.[0] as { data: Record<string, unknown>[] }
      ).data;
      expect(rows[0]?.['nextAttemptAt']).toEqual(new Date(Date.now() + 5000));

      claimBatches.push([claimed('a')]);
      givenSubscriptions(['sub-a']);
      await jest.advanceTimersByTimeAsync(4999);
      expect(mockSendPushToDevice).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(mockSendPushToDevice).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  /**
   * Payload applies an explicit `limit` even when `pagination` is false, so a limit here
   * silently drops every recipient past it — no error, no log.
   */
  it('does not cap the recipient lookup', async () => {
    await enqueuePushNotification(push);
    await drainPushQueue('urgent');

    const query = (mockFind.mock.calls as unknown[][])[0]?.[0] as {
      pagination?: boolean;
      limit?: number;
    };
    expect(query.pagination).toBe(false);
    expect(query.limit).toBeUndefined();
  });

  it('reaches nobody a full admin blocked, not even with an emergency', async () => {
    mockBlocked.add(4711);
    mockFind.mockImplementation(
      ({
        collection,
        where,
      }: {
        collection: string;
        where: { user?: { in: string[] }; cevi_db_uuid?: { in: number[] } };
      }) =>
        Promise.resolve({
          docs:
            collection === 'users'
              ? (where.cevi_db_uuid?.in ?? []).map((id) => ({ id: id === 4711 ? 'anna' : 'other' }))
              : (where.user?.in ?? []).map((user) => ({
                  id: `sub-${user}`,
                  user,
                  platform: 'web',
                })),
        }),
    );

    await expect(enqueuePushNotification(push)).resolves.toMatchObject({ people: 2 });

    const [call] = mockLogCreateMany.mock.calls as [{ data: { userId: string }[] }][];
    expect(call?.[0].data.map((row) => row.userId)).toEqual(['ben', 'cleo']);
  });

  it('drops a push that waited while its person was blocked', async () => {
    mockBlocked.add(4711);
    claimBatches.push([claimed('a'), claimed('b')]);
    mockFind.mockImplementation(({ collection }: { collection: string }) =>
      Promise.resolve({
        docs:
          collection === 'users'
            ? [{ id: 'user-a' }]
            : [webSubscription('sub-a'), webSubscription('sub-b')],
      }),
    );

    await drainPushQueue('all');

    expect(mockSendPushToDevice).toHaveBeenCalledTimes(1);
    expect(recordPushDeliveriesDropped).toHaveBeenCalledWith('ANNOUNCEMENT', 'user_blocked', 1);
  });

  it('skips a phone with notifications off and counts it instead of logging it as sent', async () => {
    mockFind.mockResolvedValue({
      docs: [
        { id: 'sub-anna-phone', user: 'anna', platform: 'android', notificationsEnabled: false },
        { id: 'sub-anna-laptop', user: 'anna', platform: 'web' },
        { id: 'sub-ben-phone', user: 'ben', platform: 'android', notificationsEnabled: false },
        { id: 'sub-cleo-phone', user: 'cleo', platform: 'ios', notificationsEnabled: true },
      ],
    });

    const result = await enqueuePushNotification(push);

    expect(result).toEqual({ notificationId: 'notification-1', deliveries: 2, people: 2 });
    const rows = (
      (mockLogCreateMany.mock.calls as unknown[][])[0]?.[0] as { data: Record<string, unknown>[] }
    ).data;
    expect(rows.map((row) => row['subscriptionId'])).toEqual(['sub-anna-laptop', 'sub-cleo-phone']);
    expect(recordPushDeliveriesSkipped).toHaveBeenCalledWith('EMERGENCY', 'notifications_off', 2);
    // Ben's only phone has notifications off, so nothing reaches him.
    expect(recordPushRecipients).toHaveBeenCalledWith('EMERGENCY', 2, 1);
    expect(mockLogger.info).toHaveBeenCalledWith(
      'Push queued',
      expect.objectContaining({ 'push.subscriptions_notifications_off': 2 }),
    );
  });

  describe('with switches off in Einstellungen', () => {
    const turnedOff = {
      announcer: 'pushAnnouncements',
      chatter: 'pushChats',
      poster: 'pushForum',
      planner: 'pushReminders',
    };
    const everybody = [...Object.keys(turnedOff), 'untouched'];

    /** who a push gets a delivery for */
    const reached = async (
      overrides: Partial<Parameters<typeof enqueuePushNotification>[0]>,
    ): Promise<unknown[]> => {
      await enqueuePushNotification({ ...push, recipientUserIds: everybody, ...overrides });
      const [call] = mockLogCreateMany.mock.calls as [{ data: { userId: string }[] }][];
      return call?.[0].data.map((row) => row.userId) ?? [];
    };

    beforeEach(() => {
      for (const [user, column] of Object.entries(turnedOff)) switchedOff.set(user, column);
      mockFind.mockImplementation(({ where }: { where: { user: { in: string[] } } }) =>
        Promise.resolve({
          docs: where.user.in.map((user) => ({ id: `sub-${user}`, user, platform: 'web' })),
        }),
      );
    });

    it.each([
      ['announcements', 'ANNOUNCEMENT', 'announcer'],
      ['chats', 'CHAT', 'chatter'],
      ['forum', 'CHAT', 'poster'],
      // a post by the Kernteam goes out as an announcement, and is still the forum's
      ['forum', 'ANNOUNCEMENT', 'poster'],
      ['reminders', 'REMINDER', 'planner'],
    ] as const)('a push of %s (%s) skips only who turned it off', async (offSwitch, kind, user) => {
      expect(await reached({ offSwitch, kind })).toEqual(everybody.filter((id) => id !== user));
      expect(recordPushRecipients).toHaveBeenCalledWith(kind, everybody.length - 1, 0);
    });

    it.each([
      ['a warning', { offSwitch: 'none', kind: 'ANNOUNCEMENT' }],
      ['a forum push to somebody on duty', { offSwitch: 'none', kind: 'CHAT' }],
      ['an emergency', { offSwitch: 'chats', kind: 'EMERGENCY' }],
      ['a report to the piket', { offSwitch: 'forum', kind: 'SUPPORT' }],
    ] as const)('%s reaches everybody', async (_, overrides) => {
      expect(await reached(overrides)).toEqual(everybody);
    });
  });

  it('stores nothing when none of the recipients has a device', async () => {
    mockFind.mockResolvedValue({ docs: [] });

    const result = await enqueuePushNotification(push);

    expect(result).toEqual({ deliveries: 0, people: 0 });
    expect(mockNotificationCreate).not.toHaveBeenCalled();
    expect(mockLogger.info).toHaveBeenCalledWith('Push reached no device', expect.anything());
  });
});

describe('drainPushQueue', () => {
  it('marks a delivery the push service accepted as sent', async () => {
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);

    const summary = await drainPushQueue('all');

    expect(summary).toMatchObject({ batches: 1, accepted: 1 });
    expect(mockSendPushToDevice).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'sub-a' }),
      expect.objectContaining({ body: 'Das Gesamtlager startet morgen', messageId: 'message-1' }),
      expect.objectContaining({ logId: 'a', urgent: false }),
    );
    // A device can report DELIVERED before the batch is written back; that must survive.
    expect(writesOf()[0]).toMatchObject({
      where: { id: { in: ['a'] }, status: 'PENDING' },
      // Prisma clears a column only through null
      data: { status: 'SENT', error: null, leaseUntil: null },
    });
  });

  it('puts a delivery the push service could not take back on the queue for later', async () => {
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);
    mockSendPushToDevice.mockResolvedValueOnce({
      outcome: 'retry',
      error: 'Push service answered 503',
    });

    const summary = await drainPushQueue('all');

    expect(summary.retried).toBe(1);
    const [write] = writesOf();
    expect(write?.data).toMatchObject({ status: 'PENDING', error: 'Push service answered 503' });
    expect((write?.data['nextAttemptAt'] as Date).getTime()).toBeGreaterThan(Date.now());
  });

  it('gives up on a delivery that failed on its last attempt', async () => {
    claimBatches.push([claimed('a', { attempts: 5 })]);
    givenSubscriptions(['sub-a']);
    mockSendPushToDevice.mockResolvedValueOnce({ outcome: 'retry', error: 'Socket timeout' });

    await drainPushQueue('all');

    expect(writesOf()[0]?.data).toMatchObject({
      status: 'FAILED',
      error: 'Gave up after 5 attempts: Socket timeout',
    });
    expect(recordPushDeliveriesDropped).toHaveBeenCalledWith(
      'ANNOUNCEMENT',
      'attempts_exhausted',
      1,
    );
    expect(mockLogger.warn).toHaveBeenCalledWith('Push deliveries given up', expect.anything());
  });

  it('deletes the subscription of a device that unsubscribed', async () => {
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);
    mockSendPushToDevice.mockResolvedValueOnce({
      outcome: 'expired',
      error: 'Push service answered 410',
    });

    await drainPushQueue('all');

    expect(writesOf()[0]?.data).toMatchObject({ status: 'FAILED' });
    expect(mockPayloadDelete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ['sub-a'] } } }),
    );
  });

  // The queue was down longer than the push stays useful: sending it now only wakes
  // somebody for something that is over.
  it('does not send a push that expired while it waited', async () => {
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);
    mockNotificationFindMany.mockResolvedValue([
      notification({ expiresAt: new Date(Date.now() - 1000) }),
    ]);

    await drainPushQueue('all');

    expect(mockSendPushToDevice).not.toHaveBeenCalled();
    expect(writesOf()[0]?.data).toMatchObject({
      status: 'FAILED',
      error: 'Expired before it could be sent',
    });
  });

  // The sender took the message back before its push went out, or before a retry.
  it('does not send a push about a chat message deleted while it waited', async () => {
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);
    mockDeletedMessages.mockResolvedValue([{ uuid: 'message-1' }]);

    await drainPushQueue('all');

    expect(mockSendPushToDevice).not.toHaveBeenCalled();
    expect(recordPushDeliveriesDropped).toHaveBeenCalledWith('ANNOUNCEMENT', 'message_deleted', 1);
    expect(writesOf()[0]?.data).toMatchObject({
      status: 'FAILED',
      error: 'The message was deleted',
    });
  });

  it('does not send to a device that unsubscribed while the delivery waited', async () => {
    claimBatches.push([claimed('a')]);
    givenSubscriptions([]);

    await drainPushQueue('all');

    expect(mockSendPushToDevice).not.toHaveBeenCalled();
    expect(recordPushDeliveriesDropped).toHaveBeenCalledWith(
      'ANNOUNCEMENT',
      'subscription_gone',
      1,
    );
  });

  it('logs an error for a delivery the push service refused for good', async () => {
    claimBatches.push([claimed('a'), claimed('b')]);
    givenSubscriptions(['sub-a', 'sub-b']);
    mockSendPushToDevice.mockResolvedValueOnce({
      outcome: 'failed',
      error: 'Push service answered 403: invalid JWT provided',
    });

    await drainPushQueue('all');

    // One line for the batch, not one per device.
    expect(mockLogger.error).toHaveBeenCalledTimes(1);
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Push deliveries failed',
      expect.objectContaining({
        'push.failed': 1,
        'push.accepted': 1,
        'push.errors': ['Push service answered 403: invalid JWT provided'],
      }),
    );
  });

  it('works through every due batch', async () => {
    claimBatches.push([claimed('a')], [claimed('b')]);
    givenSubscriptions(['sub-a', 'sub-b']);

    await expect(drainPushQueue('all')).resolves.toMatchObject({ batches: 2, accepted: 2 });
  });

  /**
   * Both replicas can settle the last rows of one push at the same moment. Only the one
   * whose update stamped `completedAt` reports it, so Loki shows each push once.
   */
  it('reports a push as complete only from the worker that settled it', async () => {
    mockNotificationFindMany.mockResolvedValue([notification({ kind: 'EMERGENCY' })]);
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);

    await drainPushQueue('urgent');
    expect(mockLogger.info).toHaveBeenCalledWith('Push completed', expect.anything());

    jest.clearAllMocks();
    // another worker completed it: neither conditional update matches
    mockNotificationUpdateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 0 });
    claimBatches.push([claimed('b')]);
    givenSubscriptions(['sub-b']);
    await drainPushQueue('urgent');
    expect(mockLogger.info).not.toHaveBeenCalledWith('Push completed', expect.anything());
  });

  it('forgets the text of a push in a chat once its last delivery settled', async () => {
    mockNotificationFindMany.mockResolvedValue([notification({ kind: 'CHAT' })]);
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);

    await drainPushQueue('all');

    // the message lives in the chat; the push kept it only for a retry
    expect(mockNotificationUpdateMany).toHaveBeenCalledTimes(1);
    const [update] = mockNotificationUpdateMany.mock.calls[0] as [CompletionUpdate];
    expect(update.where).toEqual({
      id: 'notification-1',
      completedAt: null,
      chatId: { not: null },
    });
    expect(update.data).toMatchObject({ title: '', body: '' });
    expect(update.data.completedAt).toBeInstanceOf(Date);
  });

  it('keeps the text of a push outside a chat, like a reminder', async () => {
    // no row matches the update for a push in a chat
    mockNotificationUpdateMany.mockResolvedValueOnce({ count: 0 });
    mockNotificationFindMany.mockResolvedValue([notification({ kind: 'REMINDER', chatId: null })]);
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);

    await drainPushQueue('all');

    const [update] = mockNotificationUpdateMany.mock.calls.at(-1) as [CompletionUpdate];
    expect(update.where).toEqual({ id: 'notification-1', completedAt: null });
    expect(Object.keys(update.data)).toEqual(['completedAt']);
    expect(mockLogger.info).toHaveBeenCalledWith('Push completed', expect.anything());
  });

  it('does not report a push as complete while deliveries are still waiting', async () => {
    mockPendingGroups.mockResolvedValueOnce([{ notificationId: 'notification-1' }]);
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);

    await drainPushQueue('all');

    expect(mockNotificationUpdateMany).not.toHaveBeenCalled();
  });

  it('never has more than 25 sends in flight', async () => {
    const ids = Array.from({ length: 100 }, (_, index) => `row-${String(index)}`);
    claimBatches.push(ids.map((id) => claimed(id)));
    givenSubscriptions(ids.map((id) => `sub-${id}`));
    let inFlight = 0;
    let peak = 0;
    mockSendPushToDevice.mockImplementation(async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight--;
      return { outcome: 'accepted' };
    });

    await drainPushQueue('all');

    expect(mockSendPushToDevice).toHaveBeenCalledTimes(100);
    expect(peak).toBe(25);
  });

  // A burst of chat messages kicks the queue once per message. Starting a loop each time
  // would multiply the sends in flight by the size of the burst.
  it('joins a drain already running instead of starting a second one', async () => {
    claimBatches.push([claimed('a')]);
    givenSubscriptions(['sub-a']);

    const first = drainPushQueue('all');
    const second = drainPushQueue('all');

    expect(second).toBe(first);
    await first;
  });
});
