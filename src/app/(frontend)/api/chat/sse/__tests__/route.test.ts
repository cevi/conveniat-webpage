/* eslint-disable @typescript-eslint/unbound-method */
import { GET } from '@/app/(frontend)/api/chat/sse/route';
import { hasAccessToThisUser } from '@/features/payload-cms/payload-cms/access-rules/roles';
import * as chatRealtimeMetrics from '@/lib/chat-realtime-metrics';
import { registerSseStream } from '@/lib/chat-sse-streams';
import { chatPubSub } from '@/lib/db/chat-pubsub';
import prisma from '@/lib/db/prisma';
import { auth } from '@/utils/auth';
import { isValidNextAuthUser } from '@/utils/auth-helpers';
import { NextRequest } from 'next/server';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {},
}));

jest.mock('@/features/payload-cms/payload-cms/access-rules/roles', () => ({
  EMERGENCY_READER_ROLES: ['alert-reader'],
  EMERGENCY_HANDLER_ROLES: ['alert-handler'],
  CHAT_OVERSIGHT_ROLES: ['chat-oversight'],
  hasAccessToThisUser: jest.fn().mockReturnValue(false),
}));

jest.mock('superjson', () => ({
  parse: (data: unknown): unknown => JSON.parse(data as string),
  stringify: (data: unknown): string => JSON.stringify(data),
}));

jest.mock('@/utils/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/utils/auth-helpers', () => ({
  isValidNextAuthUser: jest.fn(),
}));

jest.mock('@/lib/chat-realtime-metrics', () => ({
  recordSseEventDelivered: jest.fn(),
  recordSseStreamClosed: jest.fn(),
  recordSseStreamOpened: jest.fn(),
  recordSseStreamRejected: jest.fn(),
  recordSseSubscribeDuration: jest.fn(),
}));

const mockIsUserBlocked = jest.fn<Promise<boolean>, [number | undefined]>();
jest.mock('@/features/next-auth/user-blocks/user-blocks', () => ({
  isUserBlocked: (id: number | undefined): Promise<boolean> => mockIsUserBlocked(id),
}));

jest.mock('@/lib/chat-sse-streams', () => ({
  registerSseStream: jest.fn((): (() => void) => jest.fn()),
}));

jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: {
    subscribe: jest.fn().mockResolvedValue(jest.fn()),
    onConnectionRestored: jest.fn().mockReturnValue(jest.fn()),
  },
}));

jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    chatMembership: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    chat: {
      findUnique: jest.fn(),
    },
  },
}));

const newMessage = (chatId: string, text: string): object => ({
  type: 'new_message',
  chatId,
  senderId: 'hof-leader',
  message: { id: text, messagePayload: text },
});

const mockAuth = auth as unknown as jest.Mock;
const mockIsValidNextAuthUser = isValidNextAuthUser as unknown as jest.Mock;
const mockHasAccess = hasAccessToThisUser as unknown as jest.Mock;
const mockMetrics = jest.mocked(chatRealtimeMetrics);
const mockRegisterSseStream = jest.mocked(registerSseStream);

/** Signs the next request in as someone holding exactly these role sets. */
const signInWithRoles = (...held: string[]): void => {
  mockAuth.mockResolvedValue({ user: { uuid: 'user-uuid-123', group_ids: [] } });
  mockIsValidNextAuthUser.mockReturnValue(true);
  mockHasAccess.mockImplementation(({ requiredRoles }: { requiredRoles: string[] }) =>
    requiredRoles.some((role) => held.includes(role)),
  );
};

/** Opens the `all` channel and returns what reaches the client for the delivered events. */
const readAllChannel = async (events: object[], until: string): Promise<string> => {
  let deliver: ((event: object) => void) | undefined;
  (chatPubSub.subscribe as unknown as jest.Mock)
    .mockImplementationOnce(() => Promise.resolve(jest.fn()))
    .mockImplementationOnce((_channel: string, listener: (event: object) => void) => {
      deliver = listener;
      return Promise.resolve(jest.fn());
    });

  const response = await GET(new NextRequest('https://konekta.ch/api/chat/sse?chatIds=all'));
  const reader = response.body?.getReader();
  await reader?.read();
  await reader?.read();
  for (const event of events) deliver?.(event);

  let frames = '';
  while (!frames.includes(until)) {
    const chunk = await reader?.read();
    if (chunk === undefined || chunk.done) break;
    frames += new TextDecoder().decode(chunk.value);
  }
  await reader?.cancel();
  return frames;
};

describe('GET /api/chat/sse', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasAccess.mockReturnValue(false);
    (prisma.chat.findUnique as unknown as jest.Mock).mockImplementation(
      ({ where }: { where: { uuid: string } }) =>
        Promise.resolve({ type: where.uuid.startsWith('alert') ? 'EMERGENCY' : 'GROUP' }),
    );
  });

  it('returns 401 Unauthorized if user is not authenticated', async () => {
    mockAuth.mockResolvedValue(void 0);
    mockIsValidNextAuthUser.mockReturnValue(false);

    const request = new NextRequest('https://konekta.ch/api/chat/sse');
    const response = await GET(request);

    expect(response.status).toBe(401);
    expect(await response.text()).toBe('Unauthorized');
  });

  it('returns 200 OK stream for personal user channel when chatIds is missing or empty', async () => {
    const mockUser = { uuid: 'user-uuid-123', group_ids: [] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);

    const request = new NextRequest('https://konekta.ch/api/chat/sse?chatIds=');
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(chatPubSub.subscribe).toHaveBeenCalledWith('user-uuid-123', expect.any(Function));
  });

  it('returns 400 Bad Request if an invalid UUID format is supplied', async () => {
    const mockUser = { uuid: 'user-uuid-123', group_ids: [] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);

    const request = new NextRequest('https://konekta.ch/api/chat/sse?chatIds=invalid!uuid');
    const response = await GET(request);

    expect(response.status).toBe(400);
    expect(await response.text()).toContain('Invalid chat ID format');
  });

  it('returns 403 Forbidden if non-admin requests subscription to the "all" channel', async () => {
    const mockUser = { uuid: 'user-uuid-123', group_ids: ['member-group'] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);

    const request = new NextRequest('https://konekta.ch/api/chat/sse?chatIds=all');
    const response = await GET(request);

    expect(response.status).toBe(403);
    expect(await response.text()).toContain('Forbidden');
  });

  it('subscribes user to requested valid chat IDs if member', async () => {
    const validChatId = '550e8400-e29b-41d4-a716-446655440000';
    const mockUser = { uuid: 'user-uuid-123', group_ids: ['member-group'] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);
    (prisma.chatMembership.findMany as unknown as jest.Mock).mockResolvedValue([
      { chatId: validChatId, userId: 'user-uuid-123' },
    ]);

    const request = new NextRequest(`https://konekta.ch/api/chat/sse?chatIds=${validChatId}`);
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(chatPubSub.subscribe).toHaveBeenCalledWith('user-uuid-123', expect.any(Function));
    expect(chatPubSub.subscribe).toHaveBeenCalledWith(validChatId, expect.any(Function));
  });

  it('accepts 24-character Mongo ObjectId format for chat/user IDs', async () => {
    const objectId = '6a6702e5dbb6944dd8400954';
    const mockUser = { uuid: 'user-uuid-123', group_ids: ['member-group'] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);
    (prisma.chatMembership.findMany as unknown as jest.Mock).mockResolvedValue([
      { chatId: objectId, userId: 'user-uuid-123' },
    ]);

    const request = new NextRequest(`https://konekta.ch/api/chat/sse?chatIds=${objectId}`);
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(chatPubSub.subscribe).toHaveBeenCalledWith(objectId, expect.any(Function));
  });

  it('ends an open stream once a full admin blocks its person', async () => {
    jest.useFakeTimers();
    try {
      signInWithRoles();
      mockAuth.mockResolvedValue({ user: { uuid: 'user-uuid-123', cevi_db_uuid: 4711 } });
      mockIsUserBlocked.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      const response = await GET(new NextRequest('https://konekta.ch/api/chat/sse'));
      let hasEnded = false;
      const reader = response.body?.getReader();
      const drained = (async (): Promise<void> => {
        let chunk = await reader?.read();
        while (chunk?.done === false) chunk = await reader?.read();
        hasEnded = true;
      })();

      await jest.advanceTimersByTimeAsync(20_000);
      expect(hasEnded).toBe(false);
      await jest.advanceTimersByTimeAsync(20_000);
      await drained;

      expect(mockIsUserBlocked).toHaveBeenLastCalledWith(4711);
      expect(mockMetrics.recordSseStreamClosed).toHaveBeenCalledWith(
        'user_blocked',
        expect.any(Number),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('opens the stream with a heartbeat event, so clients can detect a dead connection', async () => {
    const mockUser = { uuid: 'user-uuid-123', group_ids: [] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);

    const request = new NextRequest('https://konekta.ch/api/chat/sse');
    const response = await GET(request);

    const reader = response.body?.getReader();
    const firstChunk = await reader?.read();
    const opening = new TextDecoder().decode(firstChunk?.value);
    const secondChunk = await reader?.read();
    const heartbeat = new TextDecoder().decode(secondChunk?.value);

    expect(opening).toContain(':ok');
    expect(heartbeat).toContain('event: heartbeat');
    await reader?.cancel();
  });

  it.each([
    ['the reason the client sent', '?reason=watchdog', {}, 'watchdog'],
    ['a reason it does not know as unknown', '?reason=whatever', {}, 'unknown'],
    ['no reason as unknown', '', {}, 'unknown'],
    [
      "the browser's own reconnect, which repeats the stream's event id",
      '?reason=open',
      { 'Last-Event-ID': 'stream' },
      'browser_retry',
    ],
  ])('counts the opened stream by %s', async (_case, query, headers, reason) => {
    signInWithRoles();

    const response = await GET(
      new NextRequest(`https://konekta.ch/api/chat/sse${query}`, { headers }),
    );
    const reader = response.body?.getReader();
    const firstChunk = await reader?.read();
    const opening = new TextDecoder().decode(firstChunk?.value);
    await reader?.cancel();

    expect(opening).toContain('id: stream');
    expect(mockMetrics.recordSseStreamOpened).toHaveBeenCalledWith(reason);
  });

  it('measures how long an event took from its publish to the stream', async () => {
    signInWithRoles();
    let deliver: ((event: object) => void) | undefined;
    (chatPubSub.subscribe as unknown as jest.Mock).mockImplementationOnce(
      (_channel: string, listener: (event: object) => void) => {
        deliver = listener;
        return Promise.resolve(jest.fn());
      },
    );

    const response = await GET(new NextRequest('https://konekta.ch/api/chat/sse'));
    const reader = response.body?.getReader();
    await reader?.read();
    await reader?.read();
    deliver?.({ ...newMessage('user-uuid-123', 'hello'), publishedAt: 1_700_000_000_000 });
    await reader?.read();
    await reader?.cancel();

    expect(mockMetrics.recordSseEventDelivered).toHaveBeenCalledWith(
      'new_message',
      1_700_000_000_000,
    );
    expect(mockMetrics.recordSseSubscribeDuration).toHaveBeenCalledWith(expect.any(Number), 'ok');
  });

  it('ends the stream when the subscription fails, instead of serving a silent one', async () => {
    const mockUser = { uuid: 'user-uuid-123', group_ids: [] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);
    (chatPubSub.subscribe as unknown as jest.Mock).mockRejectedValueOnce(
      new Error('pub/sub unavailable'),
    );

    const request = new NextRequest('https://konekta.ch/api/chat/sse');
    const response = await GET(request);

    const reader = response.body?.getReader();
    let frames = '';
    let done = false;
    while (!done) {
      const chunk = await reader?.read();
      done = chunk?.done ?? true;
      if (chunk?.value) frames += new TextDecoder().decode(chunk.value);
    }

    // A `retry:` hint paces the browser's own reconnect attempts.
    expect(frames).toContain('retry:');
    expect(mockMetrics.recordSseSubscribeDuration).toHaveBeenCalledWith(
      expect.any(Number),
      'failed',
    );
  });

  it('tells the client to refetch when the pub/sub connection was re-established', async () => {
    const mockUser = { uuid: 'user-uuid-123', group_ids: [] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);

    const request = new NextRequest('https://konekta.ch/api/chat/sse');
    const response = await GET(request);

    const restoredCalls = (chatPubSub.onConnectionRestored as unknown as jest.Mock).mock
      .calls as (() => void)[][];
    const onRestored = restoredCalls[0]?.[0];
    if (onRestored === undefined) {
      throw new Error('the route did not subscribe to pub/sub connection changes');
    }

    const reader = response.body?.getReader();
    // Drain the opening frames (`:ok` and the first heartbeat) before the gap
    // notification is written.
    await reader?.read();
    await reader?.read();
    onRestored();
    const chunk = await reader?.read();

    expect(new TextDecoder().decode(chunk?.value)).toContain('event: resync');
    expect(mockMetrics.recordSseEventDelivered).toHaveBeenCalledWith('resync');
    await reader?.cancel();
  });

  it('stops delivering a chat to a user who left it', async () => {
    const validChatId = '550e8400-e29b-41d4-a716-446655440000';
    const mockUser = { uuid: 'user-uuid-123', group_ids: ['member-group'] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);
    (prisma.chatMembership.findMany as unknown as jest.Mock).mockResolvedValue([
      { chatId: validChatId, userId: 'user-uuid-123' },
    ]);
    const unsubscribeChat = jest.fn();
    (chatPubSub.subscribe as unknown as jest.Mock)
      .mockResolvedValueOnce(jest.fn())
      .mockResolvedValueOnce(unsubscribeChat);

    const request = new NextRequest(`https://konekta.ch/api/chat/sse?chatIds=${validChatId}`);
    const response = await GET(request);
    const reader = response.body?.getReader();
    await reader?.read();
    await reader?.read();

    const subscribeCalls = (chatPubSub.subscribe as unknown as jest.Mock).mock.calls as [
      string,
      (event: unknown) => void,
    ][];
    const listener = subscribeCalls.find(([channel]) => channel === 'user-uuid-123')?.[1];
    listener?.({
      type: 'membership_revoked',
      chatId: validChatId,
      senderId: 'user-uuid-123',
      channel: 'user-uuid-123',
    });

    expect(unsubscribeChat).toHaveBeenCalledTimes(1);
    await reader?.cancel();
    // Closing the stream must not try to unsubscribe the chat a second time.
    expect(unsubscribeChat).toHaveBeenCalledTimes(1);
  });

  it("connects for the remaining chats when one requested chat is no longer the user's", async () => {
    const memberChatId = '550e8400-e29b-41d4-a716-446655440000';
    const staleChatId = '550e8400-e29b-41d4-a716-446655440001';
    const mockUser = { uuid: 'user-uuid-123', group_ids: ['member-group'] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);
    (prisma.chatMembership.findMany as unknown as jest.Mock).mockResolvedValue([
      { chatId: memberChatId },
    ]);

    const request = new NextRequest(
      `https://konekta.ch/api/chat/sse?chatIds=${memberChatId},${staleChatId}`,
    );
    const response = await GET(request);
    const reader = response.body?.getReader();
    await reader?.read();
    await reader?.read();

    expect(response.status).toBe(200);
    const channels = (chatPubSub.subscribe as unknown as jest.Mock).mock.calls.map(
      ([channel]) => channel as string,
    );
    expect(channels).toEqual(['user-uuid-123', memberChatId]);
    await reader?.cancel();
  });

  it('writes no further messages of a chat to a user who was removed from it', async () => {
    const removedChatId = '550e8400-e29b-41d4-a716-446655440000';
    const otherChatId = '550e8400-e29b-41d4-a716-446655440001';
    const mockUser = { uuid: 'user-uuid-123', group_ids: ['member-group'] };
    mockAuth.mockResolvedValue({ user: mockUser });
    mockIsValidNextAuthUser.mockReturnValue(true);
    (prisma.chatMembership.findMany as unknown as jest.Mock).mockResolvedValue([
      { chatId: removedChatId },
      { chatId: otherChatId },
    ]);

    // A pub/sub that actually routes by channel, so an unsubscribe really stops delivery.
    const listeners = new Map<string, (event: unknown) => void>();
    const subscribe = (
      channel: string,
      listener: (event: unknown) => void,
    ): Promise<() => void> => {
      listeners.set(channel, listener);
      return Promise.resolve(() => listeners.delete(channel));
    };
    // once per channel: the user's own and the two chats
    (chatPubSub.subscribe as unknown as jest.Mock)
      .mockImplementationOnce(subscribe)
      .mockImplementationOnce(subscribe)
      .mockImplementationOnce(subscribe);
    const deliver = (channel: string, event: object): void => listeners.get(channel)?.(event);

    const request = new NextRequest(
      `https://konekta.ch/api/chat/sse?chatIds=${removedChatId},${otherChatId}`,
    );
    const response = await GET(request);
    const reader = response.body?.getReader();
    await reader?.read();
    await reader?.read();

    // the first message was queued on the chat's channel before the revocation reached us
    const queuedListener = listeners.get(removedChatId);
    deliver('user-uuid-123', {
      type: 'membership_revoked',
      chatId: removedChatId,
      senderId: 'kernteam-admin',
      channel: 'user-uuid-123',
    });
    queuedListener?.(newMessage(removedChatId, 'already queued'));
    deliver(removedChatId, newMessage(removedChatId, 'after removal'));
    deliver(otherChatId, newMessage(otherChatId, 'still delivered'));

    let frames = '';
    while (!frames.includes('still delivered')) {
      const chunk = await reader?.read();
      if (chunk === undefined || chunk.done) break;
      frames += new TextDecoder().decode(chunk.value);
    }

    expect(frames).toContain('membership_revoked');
    expect(frames).toContain('still delivered');
    expect(frames).not.toContain('already queued');
    expect(frames).not.toContain('after removal');
    await reader?.cancel();
  });

  it.each([
    ['whoever reads the alerts', ['alert-reader']],
    ['a full admin', ['alert-reader', 'alert-handler', 'chat-oversight']],
  ])('hands %s only the alerts on the "all" channel', async (_, roles) => {
    signInWithRoles(...roles);

    const frames = await readAllChannel(
      [
        newMessage('private-chat-1', 'between two participants'),
        newMessage('alert-chat-1', 'sent in an alert'),
      ],
      'sent in an alert',
    );

    expect(frames).toContain('sent in an alert');
    expect(frames).not.toContain('between two participants');
  });

  it('tells the reader of the alerts to refetch when an event could not be checked', async () => {
    signInWithRoles('alert-reader');
    (prisma.chat.findUnique as unknown as jest.Mock).mockRejectedValueOnce(
      new Error('connection lost'),
    );

    const frames = await readAllChannel(
      [newMessage('alert-chat-3', 'a new emergency alert')],
      'event: resync',
    );

    expect(frames).toContain('event: resync');
    expect(frames).not.toContain('a new emergency alert');
  });

  it('records a stream the shutdown drain closed as server_shutdown, not as a client disconnect', async () => {
    // The drain closes streams through the closer the route registered; the metric
    // has to tell those apart from streams the client left on its own.
    let drainCloser: (() => void) | undefined;
    mockRegisterSseStream.mockImplementationOnce((close: () => void): (() => void) => {
      drainCloser = close;
      return jest.fn();
    });
    signInWithRoles();

    const response = await GET(new NextRequest('https://konekta.ch/api/chat/sse'));
    const reader = response.body?.getReader();
    // The opening frames, so the stream has set up and registered its closer.
    await reader?.read();
    await reader?.read();
    expect(drainCloser).toBeDefined();

    drainCloser?.();

    expect(mockMetrics.recordSseStreamClosed).toHaveBeenCalledWith(
      'server_shutdown',
      expect.any(Number),
    );
    // The client sees the stream end, and reconnects on its own.
    const chunk = await reader?.read();
    expect(chunk?.done).toBe(true);
  });

  it('does not subscribe a full admin to a private chat they are not a member of', async () => {
    const privateChatId = '550e8400-e29b-41d4-a716-446655440000';
    signInWithRoles('alert-reader', 'chat-oversight');
    (prisma.chatMembership.findMany as unknown as jest.Mock).mockResolvedValue([]);

    const response = await GET(
      new NextRequest(`https://konekta.ch/api/chat/sse?chatIds=all,${privateChatId}`),
    );
    const reader = response.body?.getReader();
    await reader?.read();
    await reader?.read();

    const channels = (chatPubSub.subscribe as unknown as jest.Mock).mock.calls.map(
      ([channel]) => channel as string,
    );
    expect(channels).toEqual(['user-uuid-123', 'all']);
    await reader?.cancel();
  });
});
