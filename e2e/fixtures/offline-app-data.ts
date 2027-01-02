import type { BrowserContext, Page } from '@playwright/test';
import { devices, expect, test } from '@playwright/test';
import superjson from 'superjson';

import type { RouterOutputs } from '@/trpc/client';

/**
 * What the offline specs serve in place of the server: one signed-in participant, a chat, a block
 * of the programme, a helper shift and an emergency card.
 *
 * Each value is checked against what its procedure returns, so a change to an answer's shape
 * fails the typecheck here. The copies these specs carried before had drifted until the pages
 * crashed on them (a programme entry without its timeslot), which looked like an offline bug.
 */

const emptyRichText = {
  root: {
    type: 'root',
    children: [],
    direction: null,
    format: '' as const,
    indent: 0,
    version: 1,
  },
};

/** Noon of today in UTC, the way Payload stores a date. */
const todayAtNoon = (): string => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12),
  ).toISOString();
};

export const USER_ID = 'user-123';

/**
 * The user agent of the native app's WebView. The service worker keeps pages for offline use only
 * for the app; opened as a website, a page offline gets the "not available offline" screen.
 */
export const NATIVE_APP_USER_AGENT = `${devices['Desktop Chrome'].userAgent} Conveniat27App/1.0`;

export const scheduleEntry = {
  id: 'sched-1',
  title: 'Morning Camp Gathering',
  kind: 'program',
  description: emptyRichText,
  timeslot: { date: todayAtNoon(), time: '08:00 - 09:00' },
  // a block without a place, as Payload sends it
  location: null,
  organiser: [],
} satisfies RouterOutputs['schedule']['getScheduleEntries'][number];

export const helperShift = {
  id: 'shift-1',
  title: 'Küchenhilfe Mittagessen',
  description: 'Gemüse rüsten und abwaschen.',
  timeslot: { date: todayAtNoon(), time: '11:00 - 13:00' },
  organiser: [],
} satisfies RouterOutputs['schedule']['getHelperShifts'][number];

export const emergencyCard = {
  id: 'card-1',
  title: 'Erste Hilfe Karte',
  description: 'Bei Notfällen Ruhe bewahren.',
  procedure: emptyRichText,
  section: 'guide',
  icon: 'BriefcaseMedical',
  phoneNumbers: [],
  documents: [],
  images: [],
} satisfies RouterOutputs['emergency']['getEmergencyCards'][number];

const alertSettings = {
  id: 'alert-settings',
  finalResponseMessage: 'Hilfe ist unterwegs.',
  emergencyPhoneNumber: '112',
} satisfies RouterOutputs['emergency']['getAlertSettings'];

export const chatMessage = {
  id: 'msg-1',
  createdAt: new Date(),
  messagePayload: 'Welcome to camp!',
  senderId: USER_ID,
  senderName: 'Test User',
  status: 'STORED',
  // a plain string to the type, `MessageType` of the Prisma schema to the chat view
  type: 'TEXT_MSG',
} satisfies RouterOutputs['chat']['infiniteMessages']['items'][number];

export const chatPreview = {
  id: 'chat-1',
  name: 'General Camp Chat',
  status: 'OPEN',
  chatType: 'GROUP',
  lastMessage: {
    id: chatMessage.id,
    senderId: USER_ID,
    senderName: 'Test User',
    messagePreview: 'Welcome to camp!',
    createdAt: chatMessage.createdAt,
    status: 'STORED',
  },
  lastUpdate: chatMessage.createdAt,
  unreadCount: 0,
  messageCount: 1,
  userChatPermission: 'MEMBER',
} satisfies RouterOutputs['chat']['chats'][number];

const chatDetails = {
  id: chatPreview.id,
  name: chatPreview.name,
  type: 'GROUP',
  status: 'OPEN',
  // not archived, as Prisma sends it
  archivedAt: null,
  messages: [chatMessage],
  // the summary the server sends: the caller's own membership and a count, not the member list
  self: { chatPermission: 'MEMBER' },
  memberCount: 1,
  owners: [],
  heroes: [],
  capabilities: ['CAN_SEND_MESSAGES'],
} satisfies RouterOutputs['chat']['chatDetails'];

/** Answers of every procedure the pages under test ask for; an empty list for the rest. */
const answers: Record<string, unknown> = {
  'appContent.getDashboardConfig': {
    showNow: true,
    showActionCards: false,
    defaultQuickAccess: [],
    featureFlags: {
      helperShiftsEnabled: true,
      imageUploadEnabled: true,
      photoContestEnabled: true,
      reservationsEnabled: true,
      forumEnabled: true,
    },
  } satisfies RouterOutputs['appContent']['getDashboardConfig'],
  'chat.user': USER_ID,
  'chat.chats': [chatPreview],
  'chat.chatDetails': chatDetails,
  'chat.infiniteMessages': {
    items: [chatMessage],
    nextCursor: undefined,
  } satisfies RouterOutputs['chat']['infiniteMessages'],
  'emergency.getAlertSettings': alertSettings,
  'emergency.getEmergencyCards': [emergencyCard],
  'schedule.getScheduleEntries': [scheduleEntry],
  'schedule.getById': scheduleEntry satisfies RouterOutputs['schedule']['getById'],
  // no course behind the block: nobody enrolls in it
  'schedule.getCourseStatus': null satisfies RouterOutputs['schedule']['getCourseStatus'],
  'schedule.getHelperShifts': [helperShift],
  'map.getMapAnnotations': {
    campMapAnnotationPoints: [],
    campMapAnnotationPolygons: [],
  } satisfies RouterOutputs['map']['getMapAnnotations'],
  'map.getAnnotations': { polygons: [] } satisfies RouterOutputs['map']['getAnnotations'],
  'pushSwitches.getPushSwitches': {
    announcements: true,
    chats: false,
    forum: true,
    reminders: true,
  } satisfies RouterOutputs['pushSwitches']['getPushSwitches'],
  'schedule.reminders.getReminderSettings': {
    leadMinutes: 15,
    atStart: true,
    hasPushDevice: true,
  } satisfies RouterOutputs['schedule']['reminders']['getReminderSettings'],
  'nativePush.registerDevice': { success: true },
  'presence.getPresence': {
    isPresent: true,
    isOutsideTrackingPeriod: false,
  },
};

/**
 * The tRPC answer for a request, as the server sends it: one result per procedure of the batch,
 * each encoded with superjson, so dates arrive as dates. `ownAnswers` go before the ones above.
 */
export const trpcAnswer = (url: string, ownAnswers: Record<string, unknown> = {}): string => {
  const known = { ...answers, ...ownAnswers };
  const pathname = new URL(url).pathname;
  const procedures = (pathname.split('/api/trpc/')[1] ?? '').split(',');
  const results = procedures.map((procedure) => ({
    result: { data: superjson.serialize(procedure in known ? known[procedure] : []) },
  }));
  return JSON.stringify(procedures.length === 1 ? results[0] : results);
};

/**
 * Skips the running test outside Chromium. A mocked answer has to reach the service worker, and
 * Playwright routes the requests a service worker makes in Chromium only: elsewhere the mock never
 * answers, and the test would check the real backend's empty data instead of the offline caches.
 */
export const requireServiceWorkerRouting = (): void => {
  test.skip(
    test.info().project.name !== 'chromium',
    'Playwright routes the requests a service worker makes in Chromium only',
  );
};

/**
 * Serves the signed-in session and the tRPC answers above. On the context, not the page: once the
 * service worker controls the page it makes these requests itself, and `page.route` never sees
 * them.
 */
export const mockAppBackend = async (
  context: BrowserContext,
  ownAnswers?: Record<string, unknown>,
): Promise<void> => {
  requireServiceWorkerRouting();
  await context.route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: { name: 'Test User', email: 'test@cevi.ch', id: USER_ID },
        expires: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    });
  });
  await context.route('**/api/trpc/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: trpcAnswer(route.request().url(), ownAnswers),
    });
  });
};

/** Lets every tRPC request fail the way it does without a connection. */
export const cutTrpc = async (context: BrowserContext): Promise<void> => {
  await context.unroute('**/api/trpc/**');
  await context.route('**/api/trpc/**', async (route) => {
    await route.abort('internetdisconnected');
  });
};

/**
 * Waits until the service worker controls the page. Only then does it answer navigations from
 * its caches; a spec that went offline before that only tested the browser's own error page.
 */
export const waitForServiceWorker = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 30_000,
  });
};

/**
 * Waits until the worker has kept the pages every phone has without the offline download. The
 * programme is the last of them, see `savePages`.
 */
export const waitForSavedPages = async (page: Page): Promise<void> => {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const status = await caches.open('offline-status-cache-v1');
          return (await status.match('/saved-page/app/schedule')) !== undefined;
        }),
      { message: 'the worker should have saved the pages', timeout: 30_000 },
    )
    .toBe(true);
};

/**
 * The name of the cache the running worker keeps its pages in, or their RSC payloads. It carries the
 * build, so it is looked up.
 */
export const nameOfPageCache = async (
  page: Page,
  kind: 'pages-cache-' | 'next-rsc-cache-' = 'pages-cache-',
): Promise<string> => {
  const names = await page.evaluate(() => caches.keys());
  return names.find((name) => name.startsWith(kind)) ?? `${kind}not-there-yet`;
};

/** The records of the query cache as the app keeps them in IndexedDB, the personal one and the public ones. */
export const readPersisted = async (page: Page): Promise<string[]> =>
  await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const open = indexedDB.open('conveniat-db');
        open.addEventListener('error', () => resolve([]));
        open.addEventListener('success', () => {
          const database = open.result;
          if (!database.objectStoreNames.contains('keyval')) {
            database.close();
            resolve([]);
            return;
          }
          const read = database.transaction('keyval').objectStore('keyval').getAll();
          read.addEventListener('success', () => {
            database.close();
            resolve(read.result.filter((text) => typeof text === 'string'));
          });
        });
      }),
  );

/**
 * Deletes what the phone keeps for the user, as a logout or an expired session does, or as a phone
 * not opened for over a week finds it, and leaves the phone offline. Leaves the app first, which would
 * write its cache back, and does so online: offline the worker answers every address with its offline
 * page, which loads itself again and can overtake the test's next navigation.
 */
export const deletePersonalQueries = async (page: Page): Promise<void> => {
  await page.context().setOffline(false);
  await page.goto('/manifest.webmanifest');
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('conveniat-db');
        open.addEventListener('error', () => reject(new Error('no database')));
        open.addEventListener('success', () => {
          const write = open.result.transaction('keyval', 'readwrite');
          write.objectStore('keyval').delete('conveniat-query-cache-idb');
          write.addEventListener('complete', () => {
            open.result.close();
            resolve();
          });
        });
      }),
  );
  await page.context().setOffline(true);
};

/**
 * Waits until the persisted query cache holds an answer for each of the given procedures. The app
 * writes it at most once a second, and a full page load drops a write still waiting; a test that
 * leaves a page right after it showed its data may find nothing restored, where a phone kept open
 * a moment longer does.
 * @param page the page whose IndexedDB to read
 * @param procedures tRPC paths like `chat.chatDetails`
 */
export const waitForPersisted = async (page: Page, ...procedures: string[]): Promise<void> => {
  // polled from the test: `waitForFunction` does not wait for an async predicate, whose pending
  // promise already counts as true
  await expect
    .poll(
      async () => {
        const records = await readPersisted(page);
        const answered = records
          .map(
            (text) =>
              JSON.parse(text) as {
                json: {
                  clientState: { queries: { queryHash: string; state: { data?: unknown } }[] };
                };
              },
          )
          .flatMap(({ json }) => json.clientState.queries)
          .filter((query) => query.state.data !== undefined && query.state.data !== null)
          .map((query) => query.queryHash);
        return procedures.filter((procedure) => {
          const [router, name] = procedure.split('.');
          return !answered.some((hash) => hash.startsWith(`[["${router}","${name}"]`));
        });
      },
      { message: 'the persisted query cache should hold these answers', timeout: 10_000 },
    )
    .toEqual([]);
};

/**
 * Runs the service worker's part of the offline download, the pages and assets, until it reports
 * that it is done.
 */
export const downloadOfflinePages = async (page: Page): Promise<void> => {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('the offline download never finished')),
          90_000,
        );
        navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
          if ((event.data as { type?: string } | null)?.type !== 'OFFLINE_DOWNLOAD_COMPLETE')
            return;
          clearTimeout(timer);
          resolve();
        });
        navigator.serviceWorker.controller?.postMessage({ type: 'START_OFFLINE_DOWNLOAD' });
      }),
  );
};
