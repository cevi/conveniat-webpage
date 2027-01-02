import { CapabilityAction, CapabilitySubject } from '@/lib/capabilities/types';
import { CHAT_PAGE_SIZE } from '@/lib/chat-shared';
import { chunkCourseIds } from '@/lib/course-status-chunks';
import { writePreference } from '@/lib/preferences';
import type { TrpcQueries } from '@/trpc/client';
import { shouldRetryQuery } from '@/trpc/query-client';
import { asOfflineFile } from '@/utils/offline-file';
import { ServiceWorkerMessages } from '@/utils/service-worker-messages';
import { fetchSessionVerdict } from '@/utils/session-verdict';
import { isTRPCClientError } from '@trpc/client';

/**
 * For every query of the download: a bad connection drops single requests, and a query fetched
 * through the client is not tried again by itself. What it would have loaded is then missing at camp.
 */
const retrying = { retry: shouldRetryQuery } as const;

/**
 * Prefetches all chats, chat details, and recent messages (first page) for the current user.
 * This populates the TanStack Query cache, which is automatically persisted in localStorage.
 */
export const syncChatsOffline = async ({ trpc, queryClient }: TrpcQueries): Promise<void> => {
  try {
    console.log('[Offline Sync] Starting offline chat sync...');

    // 1. Ensure the user details, contacts, and capabilities are cached
    await queryClient.query(trpc.chat.user.queryOptions({}, retrying));
    await queryClient.query(trpc.chat.contacts.queryOptions({}, retrying)).catch(console.warn);
    await queryClient
      .query(
        trpc.chat.checkCapability.queryOptions(
          {
            action: CapabilityAction.Create,
            subject: CapabilitySubject.Chat,
          },
          retrying,
        ),
      )
      .catch(console.warn);

    // 2. Fetch the list of chats and cache it
    const chats = await queryClient.query(trpc.chat.chats.queryOptions({}, retrying));
    console.log(`[Offline Sync] Found ${chats.length} chats to sync.`);

    // the list leads to them, and the search finds them; their messages stay online only
    await queryClient.query(trpc.chat.hiddenChats.queryOptions({}, retrying)).catch(console.warn);

    // 3. Concurrently prefetch details and infinite message history for each chat
    const chatUrlsToCache: string[] = [];
    await Promise.all(
      chats.map(async (chat) => {
        try {
          // Prefetch individual chat details
          await queryClient.query(
            trpc.chat.chatDetails.queryOptions({ chatId: chat.id }, retrying),
          );

          // Prefetch first page of infinite messages matching exact hook query key signature
          await queryClient
            .infiniteQuery(
              trpc.chat.infiniteMessages.infiniteQueryOptions(
                { chatId: chat.id, limit: CHAT_PAGE_SIZE, parentId: undefined },
                { ...retrying, getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
              ),
            )
            .catch(() => {});

          chatUrlsToCache.push(`/app/chat/${chat.id}`);

          console.log(`[Offline Sync] Successfully synced chat data for: ${chat.id}`);
        } catch (error) {
          console.warn(`[Offline Sync] Failed to prefetch chat data for ${chat.id}:`, error);
        }
      }),
    );

    if (
      chatUrlsToCache.length > 0 &&
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      navigator.serviceWorker.controller
    ) {
      navigator.serviceWorker.controller.postMessage({
        type: ServiceWorkerMessages.CACHE_DYNAMIC_ROUTES,
        urls: chatUrlsToCache,
      });
      console.log(
        `[Offline Sync] Requested SW to cache ${chatUrlsToCache.length} dynamic chat routes.`,
      );
    }

    console.log('[Offline Sync] Offline chat sync complete.');
  } catch (error) {
    console.error('[Offline Sync] Failed to execute offline chat sync:', error);
  }
};

/**
 * Prefetches emergency alert settings and emergency cards (including linked images and documents)
 * for the current user. This populates the TanStack Query cache and SW asset cache for offline availability.
 */
export const syncEmergencyOffline = async ({ trpc, queryClient }: TrpcQueries): Promise<void> => {
  try {
    console.log('[Offline Sync] Starting offline emergency cards sync...');

    // 1. Fetch and cache emergency alert settings
    await queryClient.query(trpc.emergency.getAlertSettings.queryOptions(undefined, retrying));

    // the numbers for the address book, which the settings show; the locale is part of their key
    await Promise.all(
      (['de', 'en', 'fr'] as const).map((locale) =>
        queryClient.query(trpc.emergency.getEmergencyContacts.queryOptions({ locale }, retrying)),
      ),
    );

    // 2. Fetch and cache emergency cards

    const emergencyCards = await queryClient.query(
      trpc.emergency.getEmergencyCards.queryOptions(undefined, retrying),
    );
    console.log(`[Offline Sync] Found ${emergencyCards.length} emergency cards to sync.`);

    // 3. Pre-fetch linked images and documents for offline viewing
    const assetUrls = new Set<string>();
    for (const card of emergencyCards) {
      if (Array.isArray(card.documents)) {
        for (const document_ of card.documents) {
          if (typeof document_ !== 'string' && document_.url) {
            assetUrls.add(document_.url);
          }
        }
      }
      if (Array.isArray(card.images)) {
        for (const img of card.images) {
          if (typeof img !== 'string' && img.url) {
            assetUrls.add(img.url);
          }
        }
      }
    }

    if (assetUrls.size > 0 && typeof globalThis.fetch === 'function') {
      console.log(
        `[Offline Sync] Pre-fetching ${assetUrls.size} media assets for emergency cards...`,
      );
      await Promise.all(
        [...assetUrls].map(async (url) => {
          try {
            // the service worker keeps the answer
            await fetch(asOfflineFile(url), { mode: 'cors' });
          } catch (error) {
            console.warn(`[Offline Sync] Failed to pre-fetch asset ${url}:`, error);
          }
        }),
      );
    }

    console.log('[Offline Sync] Offline emergency cards sync complete.');
  } catch (error) {
    console.error('[Offline Sync] Failed to execute offline emergency cards sync:', error);
  }
};

const safePrefetch = async <T>(promise: Promise<T>): Promise<T | undefined> => {
  try {
    return await promise;
  } catch (error) {
    // Log friendly debug message instead of throwing unhandled HTML/JSON syntax errors
    if (error instanceof Error && error.message.includes('not valid JSON')) {
      console.warn(
        '[Offline Sync] Server returned HTML page instead of JSON during prefetch (server error or offline redirect).',
      );
    } else {
      console.warn('[Offline Sync] Prefetch skipped due to network/server condition:', error);
    }
    return undefined;
  }
};

/** How long the essential data may take, on a connection that answers but hardly delivers. */
const ESSENTIAL_DATA_TIMEOUT_MS = 120_000;
/** How long to wait for the rest once the essential data is there. It goes on loading after. */
const OTHER_DATA_WAIT_MS = 30_000;

/** Waits for a promise, but not longer than `ms`. Resolves to whether it settled in time. */
const isSettledWithin = async (promise: Promise<unknown>, ms: number): Promise<boolean> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  try {
    return await Promise.race([promise.then(() => true), tooLate]);
  } finally {
    clearTimeout(timer);
  }
};

/** Whether the server refused a call for who is asking, not logged in or without the right. */
const isRefusal = (error: unknown): boolean => {
  if (!isTRPCClientError(error)) return false;
  const { code } = (error.data ?? {}) as { code?: unknown };
  return code === 'UNAUTHORIZED' || code === 'FORBIDDEN';
};

/**
 * Loads what a participant must have at camp without signal: the programme, with its notes for
 * Leitende where the user may read them, the emergency cards and numbers, the places on the map
 * and the list of their chats, which a guest has not. Rejects when one of them could not be had; a
 * refusal is an answer, there is nothing to save for this person.
 */
const syncEssentialData = async (
  { trpc, queryClient }: TrpcQueries,
  isGuest: boolean,
): Promise<void> => {
  // `always`: a query otherwise waits for the connection to return, and the download with it
  const essential = { ...retrying, networkMode: 'always' } as const;
  const loaded = Promise.all(
    [
      queryClient.query(trpc.schedule.getScheduleEntries.queryOptions(undefined, essential)),
      queryClient.query(trpc.schedule.getLeaderNotesList.queryOptions(undefined, essential)),
      queryClient.query(trpc.emergency.getAlertSettings.queryOptions(undefined, essential)),
      queryClient.query(trpc.emergency.getEmergencyCards.queryOptions(undefined, essential)),
      ...(isGuest ? [] : [queryClient.query(trpc.chat.chats.queryOptions({}, essential))]),
      ...(['de', 'en', 'fr'] as const).map((locale) =>
        queryClient.query(trpc.map.getMapAnnotations.queryOptions({ locale }, essential)),
      ),
    ].map((query: Promise<unknown>) =>
      query.catch((error: unknown) => {
        if (!isRefusal(error)) throw error;
      }),
    ),
  );
  if (!(await isSettledWithin(loaded, ESSENTIAL_DATA_TIMEOUT_MS))) {
    // or the next try would wait for the same unanswered requests instead of sending its own
    for (const queryKey of [
      trpc.schedule.getScheduleEntries.queryKey(),
      trpc.schedule.getLeaderNotesList.queryKey(),
      trpc.emergency.getAlertSettings.queryKey(),
      trpc.emergency.getEmergencyCards.queryKey(),
      trpc.chat.chats.queryKey({}),
      trpc.map.getMapAnnotations.queryKey(),
    ]) {
      void queryClient.cancelQueries({ queryKey });
    }
    throw new Error('The essential data took too long');
  }
};

/**
 * Downloads what only somebody logged in has: the chats, the reminders with their settings and
 * whether they are on at all, and the presence.
 */
const syncPersonalData = async ({ trpc, queryClient }: TrpcQueries): Promise<void> => {
  await Promise.all([
    safePrefetch(syncChatsOffline({ trpc, queryClient })),
    safePrefetch(
      queryClient.query(trpc.schedule.reminders.getReminders.queryOptions(undefined, retrying)),
    ),
    safePrefetch(
      queryClient.query(
        trpc.schedule.reminders.getReminderSettings.queryOptions(undefined, retrying),
      ),
    ),
    safePrefetch(
      queryClient.query(trpc.pushSwitches.getPushSwitches.queryOptions(undefined, retrying)),
    ),
    safePrefetch(queryClient.query(trpc.presence.getPresence.queryOptions(undefined, retrying))),
    safePrefetch(queryClient.query(trpc.chat.getFeatureFlags.queryOptions(undefined, retrying))),
  ]);
};

/**
 * Syncs all offline application data (chats, emergency cards, schedule, map, presence, photo contest).
 * Always ends, and rejects when the data of {@link syncEssentialData} could not be loaded. The rest
 * may be missing: the messages of a single chat or the seats left in a course are no reason to
 * call the whole download failed.
 */
export const syncAllOfflineData = async ({ trpc, queryClient }: TrpcQueries): Promise<void> => {
  // from here on every answer is in the language chosen now; a switch while this runs sets it again
  writePreference('language-switched', false);

  // A download is the user asking for the current state, so everything cached counts as stale and
  // each `fetch` below goes to the server. `refetchType: 'none'` leaves the fetching to them
  // instead of also refetching whatever happens to be mounted.
  await queryClient.invalidateQueries({ ...trpc.pathFilter(), refetchType: 'none' });

  // A refused call would send a guest to the login in the middle of the download, see
  // `expiredSessionLink`. Without a clear answer everything is asked for, so that a bad
  // connection never leaves the chats out.
  const isGuest = (await fetchSessionVerdict()) === 'expired';

  // First, so what asks for the same data below shares these requests and their retries.
  const essentialData = syncEssentialData({ trpc, queryClient }, isGuest);
  const otherData = Promise.all([
    ...(isGuest ? [] : [syncPersonalData({ trpc, queryClient })]),
    safePrefetch(syncEmergencyOffline({ trpc, queryClient })),
    (async (): Promise<void> => {
      const scheduleEntries = await safePrefetch(
        queryClient.query(trpc.schedule.getScheduleEntries.queryOptions(undefined, retrying)),
      );
      if (Array.isArray(scheduleEntries) && scheduleEntries.length > 0) {
        // when the server sent them: the blocks and the copy below are as old as the list
        const fetchedAt =
          queryClient.getQueryState(trpc.schedule.getScheduleEntries.queryKey())?.dataUpdatedAt ??
          0;
        for (const entry of scheduleEntries) {
          if (typeof entry.id === 'string' && entry.id.length > 0) {
            queryClient.setQueryData(trpc.schedule.getById.queryKey({ id: entry.id }), entry, {
              updatedAt: fetchedAt,
            });
          }
        }
        try {
          const { storeServerEntries } = await import('@/context/schedule-entries-context');
          storeServerEntries(scheduleEntries, fetchedAt);
        } catch (error) {
          console.warn('[Offline Sync] Failed to update TanStack DB schedule collection:', error);
        }

        // Pre-cache course statuses for enrollment display
        const courseIds = scheduleEntries
          .map((entry) => entry.id)
          .filter((id): id is string => typeof id === 'string' && id.length > 0);

        if (courseIds.length > 0) {
          // the same chunks the Programm asks for, so the prefetch lands on their query keys
          for (const chunk of chunkCourseIds(courseIds)) {
            await safePrefetch(
              queryClient.query(
                trpc.schedule.getCourseStatuses.queryOptions({ courseIds: chunk }, retrying),
              ),
            );
          }
        }
      }
    })(),
    safePrefetch(
      queryClient.query(trpc.schedule.getMyEnrollments.queryOptions(undefined, retrying)),
    ),
    // what the Programm and a block need to look the same offline: the own Quartier for the
    // view, and whether "Für Leitende" is offered
    safePrefetch(queryClient.query(trpc.schedule.getMyQuartiere.queryOptions(undefined, retrying))),
    safePrefetch(
      queryClient.query(trpc.schedule.getLeaderAccess.queryOptions(undefined, retrying)),
    ),

    safePrefetch(
      queryClient.query(trpc.shifts.getMyShiftEnrollments.queryOptions(undefined, retrying)),
    ),
    safePrefetch(
      queryClient.query(trpc.shifts.getMyOrganisedShifts.queryOptions(undefined, retrying)),
    ),
    (async (): Promise<void> => {
      const shifts = await safePrefetch(
        queryClient.query(trpc.schedule.getHelperShifts.queryOptions(undefined, retrying)),
      );
      const shiftIds = Array.isArray(shifts)
        ? shifts.map((shift) => shift.id).filter((id) => typeof id === 'string' && id.length > 0)
        : [];

      if (shiftIds.length > 0) {
        // One request per shift, all released in the same tick, meant the whole camp's shifts hit
        // the server as a single unbounded batch. Unlike the course statuses above there is no
        // list procedure to spread the load over, so chunk the fan-out the same way: whichever
        // shift lost that race came back empty and was rendered as "offline" from then on (#1537).
        const CHUNK_SIZE = 40;
        const chunks = Array.from({ length: Math.ceil(shiftIds.length / CHUNK_SIZE) }, (_, index) =>
          shiftIds.slice(index * CHUNK_SIZE, index * CHUNK_SIZE + CHUNK_SIZE),
        );

        for (const chunk of chunks) {
          await Promise.all(
            chunk.map((shiftId) =>
              safePrefetch(
                queryClient.query(trpc.shifts.getShiftStatus.queryOptions({ shiftId }, retrying)),
              ),
            ),
          );
        }
      }
    })(),
    safePrefetch(
      queryClient.query(trpc.map.getMapAnnotations.queryOptions({ locale: 'de' }, retrying)),
    ),
    safePrefetch(
      queryClient.query(trpc.map.getMapAnnotations.queryOptions({ locale: 'en' }, retrying)),
    ),
    safePrefetch(
      queryClient.query(trpc.map.getMapAnnotations.queryOptions({ locale: 'fr' }, retrying)),
    ),
    safePrefetch(
      queryClient.query(trpc.map.getAnnotations.queryOptions({ locale: 'de' }, retrying)),
    ),
    safePrefetch(
      queryClient.query(trpc.map.getAnnotations.queryOptions({ locale: 'en' }, retrying)),
    ),
    safePrefetch(
      queryClient.query(trpc.map.getAnnotations.queryOptions({ locale: 'fr' }, retrying)),
    ),
    safePrefetch(
      queryClient.query(trpc.photoContest.getContests.queryOptions(undefined, retrying)),
    ),
  ]);
  await essentialData;
  // While the network does not answer, these queries are held, and they go on once it does. So the
  // wait applies then too: a short gap must not leave data out.
  await isSettledWithin(otherData, OTHER_DATA_WAIT_MS);
};
