import { isUserBlocked } from '@/features/next-auth/user-blocks/user-blocks';
import { canReadAlerts, isAlertChat } from '@/lib/chat-admin-access';
import {
  recordSseEventDelivered,
  recordSseStreamClosed,
  recordSseStreamOpened,
  recordSseStreamRejected,
  recordSseSubscribeDuration,
  type SseOpenReason,
  type SseStreamOutcome,
  type SseSubscribeOutcome,
} from '@/lib/chat-realtime-metrics';
import { REALTIME_OPEN_REASONS, type RealtimeOpenReason } from '@/lib/chat-shared';
import { registerSseStream } from '@/lib/chat-sse-streams';
import { chatPubSub, type ChatRealtimeEvent } from '@/lib/db/chat-pubsub';
import prisma from '@/lib/db/prisma';
import { auth } from '@/utils/auth';
import { isValidNextAuthUser } from '@/utils/auth-helpers';
import { createLogger } from '@/utils/server-logger';
import { trace } from '@opentelemetry/api';
import { type NextRequest } from 'next/server';
import superjson from 'superjson';

const logger = createLogger('chat:sse');

/**
 * Cadence of the `heartbeat` frames that let a client detect a stream which is still
 * open but no longer delivering anything.
 */
const HEARTBEAT_INTERVAL_MS = 20_000;

/**
 * Reconnect interval handed to the client when the stream is closed because its
 * subscriptions could not be established.
 */
const SUBSCRIBE_FAILURE_RETRY_MS = 5000;

/**
 * Sent once on every stream. The browser then repeats it as `Last-Event-ID` when it
 * reconnects on its own, which a stream the client opened itself never carries. That is
 * the only way to tell those reconnects apart, because they reuse the URL, `reason` and
 * all.
 */
const STREAM_EVENT_ID = 'stream';

const isRealtimeOpenReason = (value: string | null): value is RealtimeOpenReason =>
  (REALTIME_OPEN_REASONS as readonly (string | null)[]).includes(value);

/** Why the client opened this stream. Only a fixed set of values, to bound the metric. */
const openReasonOf = (request: NextRequest): SseOpenReason => {
  if (request.headers.get('last-event-id') !== null) return 'browser_retry';
  const reason = new URL(request.url).searchParams.get('reason');
  return isRealtimeOpenReason(reason) ? reason : 'unknown';
};

export async function GET(request: NextRequest): Promise<Response> {
  const session = await auth();
  const user = isValidNextAuthUser(session?.user) ? session.user : undefined;

  if (typeof user?.uuid !== 'string' || user.uuid === '') {
    recordSseStreamRejected('unauthorized');
    return new Response('Unauthorized', { status: 401 });
  }

  const ceviDatabaseId = session?.user.cevi_db_uuid;

  const { searchParams } = new URL(request.url);
  const chatIdsParameter = searchParams.get('chatIds');

  const rawChatIds =
    typeof chatIdsParameter === 'string' && chatIdsParameter.trim() !== ''
      ? chatIdsParameter
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : [];

  // Filter out user.uuid as they automatically subscribe to their own channel
  const requestedChatIds = rawChatIds.filter((id) => id !== user.uuid);

  // Whoever reads the alerts gets the `all` channel narrowed to them, see below.
  const mayReadAlerts = canReadAlerts(user);

  const containsAll = rawChatIds.includes('all');
  if (containsAll && !mayReadAlerts) {
    recordSseStreamRejected('forbidden');
    logger.warn('Non-admin requested the all channel', { 'chat.user.id': user.uuid });
    return new Response('Forbidden: Non-admins cannot subscribe to the all channel', {
      status: 403,
    });
  }

  // Validate UUID format to prevent injection and invalid queries (except for 'all' channel)
  const validIdRegex =
    /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{24}|[a-z0-9_-]{1,64})$/i;
  for (const id of requestedChatIds) {
    if (id === 'all') continue;
    if (!validIdRegex.test(id)) {
      recordSseStreamRejected('bad_request');
      return new Response(`Invalid chat ID format: ${id}`, { status: 400 });
    }
  }

  // Only chats the user is still a member of. A client that was removed from a chat keeps
  // its id until it refetches the chat list, and rejecting the whole stream for that one id
  // would cut every other chat off from realtime as well.
  let chatIds = requestedChatIds;
  const requestedChats = requestedChatIds.filter((id) => id !== 'all');
  if (requestedChats.length > 0) {
    const memberships = await prisma.chatMembership.findMany({
      where: { userId: user.uuid, chatId: { in: requestedChats } },
      select: { chatId: true },
    });
    const memberOf = new Set(memberships.map((membership) => membership.chatId));
    chatIds = requestedChatIds.filter((id) => id === 'all' || memberOf.has(id));

    if (chatIds.length !== requestedChatIds.length) {
      // Debug: expected on every reconnect between a removal and the client's next refetch.
      logger.debug('Skipping requested chats the user is not a member of', {
        'chat.user.id': user.uuid,
        requested: requestedChatIds.length,
        allowed: chatIds.length,
      });
    }
  }

  const openReason = openReasonOf(request);

  // The subscribed channels are the one thing that makes an SSE trace readable: the
  // span otherwise records only that "some stream" ran for a while.
  trace.getActiveSpan()?.setAttributes({
    'chat.user.id': user.uuid,
    'chat.sse.channel_count': chatIds.length + 1,
    'chat.sse.is_admin': mayReadAlerts,
    'chat.sse.open_reason': openReason,
  });

  const encoder = new TextEncoder();
  let keepAliveInterval: NodeJS.Timeout | undefined = undefined;
  const activeListeners = new Map<string, () => void>();
  /** Chats revoked while this stream is open; nothing from them may reach the client. */
  const revokedChatIds = new Set<string>();
  let unsubscribeConnectionRestored: (() => void) | undefined = undefined;
  /** Removes this stream from the registry the shutdown drain reads; set once `start` registers it. */
  let unregisterSseStream: (() => void) | undefined = undefined;
  let cleanedUp = false;
  const isCleanedUp = (): boolean => cleanedUp;

  const openedAt = Date.now();
  let deliveredEvents = 0;
  /**
   * Overwritten by `failSubscription` and by the shutdown drain; a stream that
   * simply ends was closed by the client.
   */
  let closeOutcome: SseStreamOutcome = 'client_disconnect';

  const onAbort = (): void => {
    cleanup();
  };

  const cleanup = (): void => {
    if (cleanedUp) return;
    cleanedUp = true;
    unregisterSseStream?.();
    request.signal.removeEventListener('abort', onAbort);
    if (keepAliveInterval) {
      clearInterval(keepAliveInterval);
    }
    unsubscribeConnectionRestored?.();
    unsubscribeConnectionRestored = undefined;
    for (const unsubscribe of activeListeners.values()) {
      unsubscribe();
    }
    activeListeners.clear();

    const durationSeconds = (Date.now() - openedAt) / 1000;
    recordSseStreamClosed(closeOutcome, durationSeconds);
    // Debug, not info: this fires for every navigation. The metric carries the signal;
    // the line is here for when a single user's session has to be reconstructed.
    logger.debug('Stream closed', {
      'chat.user.id': user.uuid,
      'chat.sse.outcome': closeOutcome,
      'chat.sse.duration_s': durationSeconds,
      'chat.sse.events_delivered': deliveredEvents,
    });
  };

  const stream = new ReadableStream({
    async start(controller: ReadableStreamDefaultController<Uint8Array>): Promise<void> {
      // Send initial handshake comment, and the id the browser repeats on its own reconnects.
      controller.enqueue(encoder.encode(`:ok\nid: ${STREAM_EVENT_ID}\n\n`));
      recordSseStreamOpened(openReason);

      const write = (frame: string): boolean => {
        try {
          controller.enqueue(encoder.encode(frame));
          return true;
        } catch {
          // Stream might be already closed, handled in cancel/abort
          cleanup();
          return false;
        }
      };

      // Named heartbeat rather than a `:keepalive` comment: comments keep the
      // connection warm but are invisible to `EventSource`, so a client cannot tell a
      // silently dead stream apart from a quiet one. Clients time out after three
      // missed beats; keep HEARTBEAT_INTERVAL_MS and that watchdog in sync.
      const sendHeartbeat = (): void => {
        write(`event: heartbeat\ndata: ${JSON.stringify({ at: Date.now() })}\n\n`);
      };

      // The session is only checked when the stream opens, and a stream stays open for hours. The
      // client then reconnects, is refused, and its next request signs it out.
      const closeIfBlocked = async (): Promise<void> => {
        if (!(await isUserBlocked(ceviDatabaseId)) || isCleanedUp()) return;
        closeOutcome = 'user_blocked';
        cleanup();
        controller.close();
      };

      sendHeartbeat();
      keepAliveInterval = setInterval((): void => {
        sendHeartbeat();
        closeIfBlocked().catch((error: unknown) => {
          logger.debug('Could not close the stream of a blocked person', { error });
        });
      }, HEARTBEAT_INTERVAL_MS);
      // The open request keeps the process alive on its own; the timer must not.
      keepAliveInterval.unref();

      // Make this stream reachable by a graceful shutdown: the SIGTERM handler drains
      // the registry and closes each stream at a jittered moment, so the clients
      // reconnect spread out instead of all at once. See #2794 step 3.
      unregisterSseStream = registerSseStream((): void => {
        // The drain, or a late close during the shutdown, ended this stream: record
        // it as such, so the metric tells drained streams apart from client disconnects.
        closeOutcome = 'server_shutdown';
        cleanup();
        try {
          controller.close();
        } catch {
          // The client may already be gone; the stream is closed either way.
        }
      });
      // The client may have left while the setup below was still running, in which
      // case cleanup already ran and there is nothing left for the drain to close.
      if (isCleanedUp()) {
        unregisterSseStream();
      }

      const listener = (event: ChatRealtimeEvent): void => {
        // Membership is only checked when the stream opens. A user who leaves or is removed
        // from a chat must stop receiving it now, not on the next reconnect.
        if (event.type === 'membership_revoked' && event.channel === user.uuid) {
          revokedChatIds.add(event.chatId);
          activeListeners.get(event.chatId)?.();
          activeListeners.delete(event.chatId);
        } else if (revokedChatIds.has(event.channel ?? event.chatId)) {
          // Already queued on the chat's channel when the revocation arrived.
          return;
        }

        try {
          const dataString = superjson.stringify(event);
          controller.enqueue(encoder.encode(`data: ${dataString}\n\n`));
          deliveredEvents += 1;
          recordSseEventDelivered(event.type, event.publishedAt);
        } catch (error) {
          logger.error('Failed to write event to stream controller', {
            error,
            'chat.user.id': user.uuid,
            'chat.event.type': event.type,
          });
          // A closed controller never recovers; releasing the subscriptions here keeps
          // the process from holding listeners for a stream nobody reads anymore.
          cleanup();
        }
      };

      // The `all` channel carries every chat's events, message bodies included. Whoever
      // reads the alerts is handed those of the alerts only. The lookup is asynchronous, so events
      // are chained to reach the client in the order they were published.
      let alertQueue: Promise<void> = Promise.resolve();
      const alertListener = (event: ChatRealtimeEvent): void => {
        alertQueue = alertQueue
          .then(async (): Promise<void> => {
            if (isCleanedUp()) return;
            if (await isAlertChat(prisma, event.chatId)) listener(event);
          })
          .catch((error: unknown) => {
            logger.error('Failed to check whether an event of the all channel is of an alert', {
              error,
              'chat.user.id': user.uuid,
              'chat.event.type': event.type,
            });
            // The event may have been a new emergency alert, and heartbeats keep the stream
            // looking healthy. Nothing is replayed, so tell the client to refetch.
            if (write('event: resync\ndata: {}\n\n')) recordSseEventDelivered('resync');
          });
      };

      // The Postgres LISTEN connection behind the pub/sub can be recycled while this
      // stream stays open. Nothing is replayed, so tell the client to refetch.
      const unsubscribeRestored = chatPubSub.onConnectionRestored((): void => {
        if (write('event: resync\ndata: {}\n\n')) recordSseEventDelivered('resync');
      });
      if (isCleanedUp()) {
        unsubscribeRestored();
      } else {
        unsubscribeConnectionRestored = unsubscribeRestored;
      }

      /**
       * A stream whose subscriptions failed delivers nothing while still looking
       * perfectly healthy to the client - heartbeats keep arriving. Ending it instead
       * lets the browser reconnect (paced by the `retry` hint) once the pub/sub
       * backend is reachable again.
       */
      const subscribeStartedAt = performance.now();
      const recordSubscribe = (outcome: SseSubscribeOutcome): void => {
        recordSseSubscribeDuration((performance.now() - subscribeStartedAt) / 1000, outcome);
      };

      const failSubscription = (context: string, error: unknown): void => {
        recordSubscribe('failed');
        closeOutcome = 'subscribe_failed';
        logger.error('Subscription failed, closing the stream so the client reconnects', {
          error,
          context,
          'chat.user.id': user.uuid,
        });
        write(`retry: ${SUBSCRIBE_FAILURE_RETRY_MS}\n\n`);
        cleanup();
        try {
          controller.close();
        } catch {
          // Already closed by the client going away.
        }
      };

      // Automatically subscribe to the user's personal channel (user.uuid) to receive direct updates
      try {
        const unsubscribeUser = await chatPubSub.subscribe(user.uuid, listener);
        if (isCleanedUp()) {
          unsubscribeUser();
        } else {
          activeListeners.set(user.uuid, unsubscribeUser);
        }
      } catch (error) {
        failSubscription(`Failed to subscribe to user channel ${user.uuid}`, error);
        return;
      }

      // Register subscriber for each chat channel
      for (const chatId of chatIds) {
        if (isCleanedUp()) break;

        try {
          const unsubscribe = await chatPubSub.subscribe(
            chatId,
            chatId === 'all' ? alertListener : listener,
          );

          // Guard against race conditions if client aborted during the await
          if (isCleanedUp()) {
            unsubscribe();
            break;
          }
          // Revoked while the subscription was still being set up.
          if (revokedChatIds.has(chatId)) {
            unsubscribe();
            continue;
          }

          activeListeners.set(chatId, unsubscribe);
        } catch (error) {
          failSubscription(`Failed to subscribe to chat ${chatId}`, error);
          return;
        }
      }

      // A client that left halfway through ends the setup early; still a sample of how long it took.
      recordSubscribe(isCleanedUp() ? 'aborted' : 'ok');
    },

    // `cleanup` already records the close and logs it; cancelling is just one of the
    // ways a stream ends, not an event worth a line of its own.
    cancel(): void {
      cleanup();
    },
  });

  // Handle client abort gracefully
  if (request.signal.aborted) {
    cleanup();
  } else {
    request.signal.addEventListener('abort', onAbort, { once: true });
  }

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
