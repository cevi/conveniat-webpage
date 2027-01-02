import * as chatRealtimeMetrics from '@/lib/chat-realtime-metrics';
import type { ChatRealtimeEvent } from '@/lib/db/chat-pubsub';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CHAT_DATABASE_URL: 'postgres://test',
    NODE_ENV: 'test',
  },
}));

const mockExecuteRaw = jest.fn().mockResolvedValue(1);
const mockContentFindFirst = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    $executeRaw: (strings: TemplateStringsArray, ...values: unknown[]): Promise<number> =>
      mockExecuteRaw(strings, ...values) as Promise<number>,
    messageContent: {
      findFirst: (...values: unknown[]): unknown => mockContentFindFirst(...values),
    },
  },
}));

// The factory must build the mocks itself: `jest.mock` is hoisted above any const
// it would otherwise close over, and chat-pubsub imports this module on load.
jest.mock('@/lib/chat-realtime-metrics', () => ({
  recordPubSubConnectionEvent: jest.fn(),
  recordPubSubNotification: jest.fn(),
  recordPubSubPublish: jest.fn(),
  setPubSubListening: jest.fn(),
  setPubSubSubscriberCount: jest.fn(),
}));

const mockMetrics = jest.mocked(chatRealtimeMetrics);

type NotificationHandler = (message: { channel: string; payload?: string }) => void;
const pgHandlers: Record<string, unknown> = {};

/** Number of upcoming `connect()` calls that should fail, for the outage tests. */
const pgConnectFailures = { remaining: 0 };
/** Number of upcoming `LISTEN` queries that should fail after a successful connect. */
const pgListenFailures = { remaining: 0 };
const pgClientsCreated = { count: 0 };
/** Every client the module has constructed, so a discarded one can be inspected. */
const pgClients: unknown[] = [];

const connectMock = (): Promise<void> => {
  if (pgConnectFailures.remaining > 0) {
    pgConnectFailures.remaining -= 1;
    return Promise.reject(new Error('connection refused'));
  }
  return Promise.resolve();
};

const queryMock = (sql: string): Promise<void> => {
  if (sql.startsWith('LISTEN') && pgListenFailures.remaining > 0) {
    pgListenFailures.remaining -= 1;
    return Promise.reject(new Error('permission denied for LISTEN'));
  }
  return Promise.resolve();
};

jest.mock('pg', () => ({
  __esModule: true,
  default: {
    Client: class {
      public constructor() {
        pgClientsCreated.count += 1;
        pgClients.push(this);
      }
      public connect = jest.fn().mockImplementation(connectMock);
      public query = jest.fn().mockImplementation(queryMock);
      public end = jest.fn().mockResolvedValue(void 0);
      public on(event: string, callback: unknown): void {
        pgHandlers[event] = callback;
      }
    },
  },
}));

// Import after mocks so the singleton uses the mocked dependencies
import { chatPubSub } from '@/lib/db/chat-pubsub';

const simulateNotification = (event: Record<string, unknown>): void => {
  const handler = pgHandlers['notification'] as NotificationHandler;
  handler({ channel: 'chat_events', payload: JSON.stringify(event) });
};

const publishedEvent = (): ChatRealtimeEvent => {
  const calls = mockExecuteRaw.mock.calls as unknown[][];
  return JSON.parse(calls[0]?.[1] as string) as ChatRealtimeEvent;
};

describe('ChatPubSub channel routing', () => {
  beforeEach(() => {
    mockExecuteRaw.mockClear();
  });

  it('publishes to the chat channel by default', async () => {
    await chatPubSub.publish({ type: 'new_message', chatId: 'chat-1', senderId: 'user-1' });

    expect(mockExecuteRaw).toHaveBeenCalledTimes(1);
    const payload = publishedEvent();
    expect(payload.chatId).toBe('chat-1');
    expect(payload.channel).toBeUndefined();
  });

  it('records the target channel when publishing with the string form', async () => {
    await chatPubSub.publish('user-2', { type: 'new_chat', chatId: 'chat-1', senderId: 'user-1' });

    const payload = publishedEvent();
    expect(payload.chatId).toBe('chat-1');
    expect(payload.channel).toBe('user-2');
  });

  it('does not record a redundant channel when it equals the chatId', async () => {
    await chatPubSub.publish('chat-1', { type: 'new_chat', chatId: 'chat-1', senderId: 'user-1' });

    const payload = publishedEvent();
    expect(payload.channel).toBeUndefined();
  });

  it('delivers events on the overridden channel instead of the chat channel', async () => {
    const chatListener = jest.fn();
    const personalListener = jest.fn();
    const allListener = jest.fn();
    const unsubscribeChat = await chatPubSub.subscribe('chat-1', chatListener);
    const unsubscribePersonal = await chatPubSub.subscribe('user-2', personalListener);
    const unsubscribeAll = await chatPubSub.subscribe('all', allListener);

    simulateNotification({
      type: 'new_chat',
      chatId: 'chat-1',
      senderId: 'user-1',
      channel: 'user-2',
    });

    expect(personalListener).toHaveBeenCalledTimes(1);
    const receivedEvent = (personalListener.mock.calls as unknown[][])[0]?.[0];
    expect(receivedEvent).toMatchObject({ type: 'new_chat', chatId: 'chat-1' });
    expect(chatListener).not.toHaveBeenCalled();
    expect(allListener).toHaveBeenCalledTimes(1);

    unsubscribeChat();
    unsubscribePersonal();
    unsubscribeAll();
  });

  it('delivers events on the chat channel when no channel override is set', async () => {
    const chatListener = jest.fn();
    const unsubscribeChat = await chatPubSub.subscribe('chat-1', chatListener);

    simulateNotification({ type: 'new_message', chatId: 'chat-1', senderId: 'user-1' });

    expect(chatListener).toHaveBeenCalledTimes(1);

    unsubscribeChat();
  });
});

// Generous on purpose: a reconnect attempt walks connect -> LISTEN -> teardown ->
// the retry scheduler, and each hop adds microtask turns the tests have to sit out.
const flushPendingPromises = async (): Promise<void> => {
  for (let index = 0; index < 20; index++) {
    await Promise.resolve();
  }
};

const failCurrentConnection = (): void => {
  const handler = pgHandlers['error'] as (error: Error) => void;
  handler(new Error('connection terminated unexpectedly'));
};

/** Hands what was given to `pg_notify` back to the module, as Postgres does for a listener. */
const deliverPublished = async (): Promise<void> => {
  for (const [, payload] of mockExecuteRaw.mock.calls as [unknown, string][]) {
    // Postgres refuses a payload of 8000 bytes or more
    expect(Buffer.byteLength(payload, 'utf8')).toBeLessThan(8000);
    (pgHandlers['notification'] as NotificationHandler)({ channel: 'chat_events', payload });
  }
  await flushPendingPromises();
};

describe('ChatPubSub events over the pg_notify limit', () => {
  const body = 'Bitte füllt eure Flaschen am Infozelt auf. '.repeat(31).slice(0, 1300);
  const inOneLanguage = { text: `*Hitze*\n\n${body}`, title: 'Hitze', body };
  const announcementPayload = { de: inOneLanguage, fr: inOneLanguage, en: inOneLanguage };
  const announcement: ChatRealtimeEvent = {
    type: 'new_message',
    chatId: 'chat-long',
    senderId: 'author',
    message: {
      id: 'message-long',
      createdAt: new Date('2027-07-26T08:00:00Z'),
      messagePayload: announcementPayload,
      senderId: 'author',
      senderName: 'Kernteam',
      status: 'STORED',
      type: 'TEXT_MSG',
    },
  };

  beforeEach(() => {
    mockExecuteRaw.mockClear();
    mockContentFindFirst.mockReset();
    mockMetrics.recordPubSubPublish.mockClear();
  });

  it('delivers a long announcement in three languages with its whole text', async () => {
    mockContentFindFirst.mockResolvedValue({ payload: announcementPayload });
    const listener = jest.fn();
    const unsubscribe = await chatPubSub.subscribe('chat-long', listener);
    try {
      await chatPubSub.publish(announcement);
      await deliverPublished();

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(expect.objectContaining(announcement));
    } finally {
      unsubscribe();
    }
  });

  it('keeps an event for one person on their own channel', async () => {
    mockContentFindFirst.mockResolvedValue({ payload: announcementPayload });
    const chatListener = jest.fn();
    const personalListener = jest.fn();
    const unsubscribeChat = await chatPubSub.subscribe('chat-long', chatListener);
    const unsubscribePersonal = await chatPubSub.subscribe('user-2', personalListener);
    try {
      await chatPubSub.publish('user-2', announcement);
      await deliverPublished();

      expect(personalListener).toHaveBeenCalledTimes(1);
      expect(chatListener).not.toHaveBeenCalled();
    } finally {
      unsubscribeChat();
      unsubscribePersonal();
    }
  });

  it('delivers nothing when the message was deleted in the meantime', async () => {
    mockContentFindFirst.mockResolvedValue(null);
    const listener = jest.fn();
    const unsubscribe = await chatPubSub.subscribe('chat-long', listener);
    try {
      await chatPubSub.publish(announcement);
      await deliverPublished();

      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it('tells the streams to refetch when the message cannot be read', async () => {
    mockContentFindFirst.mockRejectedValue(new Error('database unavailable'));
    const refetch = jest.fn();
    const unsubscribe = await chatPubSub.subscribe('chat-long', jest.fn());
    const unsubscribeRestored = chatPubSub.onConnectionRestored(refetch);
    try {
      await chatPubSub.publish(announcement);
      await deliverPublished();

      expect(refetch).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribeRestored();
      unsubscribe();
    }
  });
});

describe('ChatPubSub LISTEN recovery', () => {
  it('keeps retrying until the LISTEN connection is back', async () => {
    const unsubscribe = await chatPubSub.subscribe('chat-recovery', jest.fn());
    const restored = jest.fn();
    const unsubscribeRestored = chatPubSub.onConnectionRestored(restored);

    jest.useFakeTimers();
    try {
      // The next reconnect attempt fails; without a retry loop the process would
      // stay detached from Postgres while every SSE stream looks healthy.
      pgConnectFailures.remaining = 1;
      const clientsBefore = pgClientsCreated.count;

      failCurrentConnection();

      jest.advanceTimersByTime(5000);
      await flushPendingPromises();
      expect(pgClientsCreated.count).toBe(clientsBefore + 1);
      expect(restored).not.toHaveBeenCalled();

      jest.advanceTimersByTime(5000);
      await flushPendingPromises();
      expect(pgClientsCreated.count).toBe(clientsBefore + 2);
      expect(restored).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
      unsubscribeRestored();
      unsubscribe();
    }
  });
});

describe('ChatPubSub LISTEN setup failure', () => {
  /**
   * A client that connected but never got past `LISTEN` is unreachable from the
   * instance and has no `error` handler attached yet, so leaving it open strands a
   * backend session and arms an unhandled `error` event that would take the process
   * down. The retry loop fires every few seconds, so each attempt would arm another.
   */
  it('closes the client when the LISTEN query fails after connecting', async () => {
    const unsubscribe = await chatPubSub.subscribe('chat-listen-fail', jest.fn());
    jest.useFakeTimers();
    try {
      failCurrentConnection();
      pgListenFailures.remaining = 1;
      const clientsBefore = pgClients.length;

      jest.advanceTimersByTime(5000);
      await flushPendingPromises();

      expect(pgClients.length).toBe(clientsBefore + 1);
      const discardedClient = pgClients.at(-1) as { end: jest.Mock };
      expect(discardedClient.end).toHaveBeenCalledTimes(1);

      // ... and the retry loop still brings a healthy connection back afterwards.
      jest.advanceTimersByTime(5000);
      await flushPendingPromises();
      expect(pgClients.length).toBe(clientsBefore + 2);
      const listeningClient = pgClients.at(-1) as { end: jest.Mock };
      expect(listeningClient.end).not.toHaveBeenCalled();
    } finally {
      pgListenFailures.remaining = 0;
      jest.useRealTimers();
      unsubscribe();
    }
  });
});

describe('ChatPubSub telemetry', () => {
  beforeEach(() => {
    mockMetrics.recordPubSubConnectionEvent.mockClear();
    mockMetrics.recordPubSubNotification.mockClear();
    mockMetrics.recordPubSubPublish.mockClear();
    mockMetrics.setPubSubListening.mockClear();
  });

  it('counts a successful publish', async () => {
    await chatPubSub.publish({ type: 'new_message', chatId: 'chat-t1', senderId: 'user-1' });

    expect(mockMetrics.recordPubSubPublish).toHaveBeenCalledWith('published');
  });

  it('stamps the publish time on the event, so subscribers can measure delivery lag', async () => {
    jest.useFakeTimers({ now: new Date('2027-07-26T08:00:00Z') });
    mockExecuteRaw.mockClear();
    try {
      await chatPubSub.publish({ type: 'new_message', chatId: 'chat-t3', senderId: 'user-1' });
    } finally {
      jest.useRealTimers();
    }

    const [[, payload]] = mockExecuteRaw.mock.calls as [[TemplateStringsArray, string]];
    expect(JSON.parse(payload)).toMatchObject({
      chatId: 'chat-t3',
      publishedAt: Date.parse('2027-07-26T08:00:00Z'),
    });
  });

  it('counts an event too large for pg_notify that has no message instead of publishing it', async () => {
    await chatPubSub.publish({
      type: 'typing',
      chatId: 'chat-t2',
      senderId: 'user-1',
      typing: { name: 'x'.repeat(8000) },
    });

    expect(mockMetrics.recordPubSubPublish).toHaveBeenCalledWith('oversized');
  });

  it('counts notifications received from Postgres', async () => {
    const unsubscribe = await chatPubSub.subscribe('chat-t3', jest.fn());
    try {
      simulateNotification({ type: 'new_message', chatId: 'chat-t3', senderId: 'user-1' });

      expect(mockMetrics.recordPubSubNotification).toHaveBeenCalledWith('delivered');
    } finally {
      unsubscribe();
    }
  });

  it('reports the replica as no longer listening once the connection is recycled', async () => {
    const unsubscribe = await chatPubSub.subscribe('chat-t4', jest.fn());
    jest.useFakeTimers();
    try {
      failCurrentConnection();

      // The gauge is what makes a deaf replica visible; without it the process keeps
      // serving streams that deliver nothing and every other signal stays green.
      expect(mockMetrics.setPubSubListening).toHaveBeenCalledWith(false);
      expect(mockMetrics.recordPubSubConnectionEvent).toHaveBeenCalledWith(
        'recycled',
        'client_error',
      );
    } finally {
      jest.useRealTimers();
      unsubscribe();
    }
  });
});
