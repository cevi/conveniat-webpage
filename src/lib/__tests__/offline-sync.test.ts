import { syncAllOfflineData, syncEmergencyOffline } from '@/lib/chat-sync';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';

/**
 * Stands in for the server: answers every procedure the offline download asks for, and the map
 * with whatever `mapVersion` currently is, like an annotation an editor has changed since.
 */
/** every query client of this file, cleared after each test so no garbage collection timer keeps Jest alive */
const servers: TestTrpc[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.queryClient.clear();
});

const createServer = (): {
  server: TestTrpc;
  handlers: Record<string, jest.Mock>;
  setMapVersion: (version: string) => void;
} => {
  let mapVersion = 'v1';
  const handlers: Record<string, jest.Mock> = {
    'chat.user': jest.fn().mockResolvedValue({}),
    'chat.contacts': jest.fn().mockResolvedValue([]),
    'chat.checkCapability': jest.fn().mockResolvedValue(true),
    'chat.chats': jest.fn().mockResolvedValue([{ id: 'chat-1' }]),
    'chat.hiddenChats': jest.fn().mockResolvedValue([]),
    'chat.chatDetails': jest.fn().mockResolvedValue({}),
    'chat.infiniteMessages': jest.fn().mockResolvedValue({ items: [], nextCursor: undefined }),
    'chat.getFeatureFlags': jest.fn().mockResolvedValue({}),
    'emergency.getAlertSettings': jest.fn().mockResolvedValue({}),
    'emergency.getEmergencyContacts': jest.fn().mockResolvedValue([]),
    'emergency.getEmergencyCards': jest.fn().mockResolvedValue([
      {
        id: 'card-1',
        title: 'Erste Hilfe',
        documents: [{ id: 'doc-1', url: 'https://example.com/doc1.pdf' }],
        images: [{ id: 'img-1', url: 'https://example.com/img1.jpg' }],
      },
    ]),
    'schedule.getScheduleEntries': jest.fn().mockResolvedValue([]),
    'schedule.getMyEnrollments': jest.fn().mockResolvedValue([]),
    'schedule.getMyQuartiere': jest.fn().mockResolvedValue([]),
    'schedule.getLeaderAccess': jest.fn().mockResolvedValue(false),
    'schedule.getLeaderNotesList': jest.fn().mockResolvedValue(null),
    'schedule.reminders.getReminders': jest.fn().mockResolvedValue([]),
    'schedule.reminders.getReminderSettings': jest.fn().mockResolvedValue({}),
    'pushSwitches.getPushSwitches': jest.fn().mockResolvedValue({}),
    'schedule.getHelperShifts': jest.fn().mockResolvedValue([]),
    'shifts.getMyShiftEnrollments': jest.fn().mockResolvedValue([]),
    'shifts.getMyOrganisedShifts': jest.fn().mockResolvedValue([]),
    'map.getMapAnnotations': jest.fn(() => Promise.resolve({ mapVersion })),
    'map.getAnnotations': jest.fn().mockResolvedValue([]),
    'presence.getPresence': jest.fn().mockResolvedValue({}),
    'photoContest.getContests': jest.fn().mockResolvedValue([]),
  };

  const server = createTestTrpc(handlers);
  servers.push(server);
  return {
    server,
    handlers,
    setMapVersion: (version): void => {
      mapVersion = version;
    },
  };
};

describe('Offline Sync Helpers', () => {
  let originalFetch: typeof globalThis.fetch;
  let mockFetch: jest.Mock;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    mockFetch = jest.fn().mockResolvedValue(new Response());
    globalThis.fetch = mockFetch;
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('syncEmergencyOffline prefetches alert settings, emergency cards, and media assets', async () => {
    const { server, handlers } = createServer();

    await syncEmergencyOffline(server);

    expect(handlers['emergency.getAlertSettings']).toHaveBeenCalled();
    expect(handlers['emergency.getEmergencyCards']).toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledWith('https://example.com/doc1.pdf?offline-file=1', {
      mode: 'cors',
    });
    expect(mockFetch).toHaveBeenCalledWith('https://example.com/img1.jpg?offline-file=1', {
      mode: 'cors',
    });
  });

  test('syncAllOfflineData calls syncChatsOffline, syncEmergencyOffline, schedule, map, presence, and photoContest prefetching', async () => {
    const { server, handlers } = createServer();

    await syncAllOfflineData(server);

    expect(handlers['chat.chats']).toHaveBeenCalled();
    expect(handlers['chat.hiddenChats']).toHaveBeenCalled();
    expect(handlers['emergency.getAlertSettings']).toHaveBeenCalled();
    expect(handlers['schedule.getScheduleEntries']).toHaveBeenCalled();
    expect(handlers['map.getMapAnnotations']).toHaveBeenCalledWith({ locale: 'de' });
    expect(handlers['presence.getPresence']).toHaveBeenCalled();
    expect(handlers['photoContest.getContests']).toHaveBeenCalled();
  });

  test('downloads what the Programm and a block need offline: own Quartier, leader access, reminders', async () => {
    const { server, handlers } = createServer();

    await syncAllOfflineData(server);

    expect(handlers['schedule.getMyQuartiere']).toHaveBeenCalled();
    expect(handlers['schedule.getLeaderAccess']).toHaveBeenCalled();
    expect(handlers['schedule.reminders.getReminders']).toHaveBeenCalled();
    expect(handlers['schedule.reminders.getReminderSettings']).toHaveBeenCalled();
    expect(handlers['pushSwitches.getPushSwitches']).toHaveBeenCalled();
  });

  test('downloads the notes for Leitende of all blocks with a single request', async () => {
    const { server, handlers } = createServer();
    const notes = { 'entry-1': { safety: 'Helm tragen.' }, 'entry-2': { badWeather: 'Im Zelt.' } };
    handlers['schedule.getLeaderNotesList']?.mockResolvedValue(notes);

    await syncAllOfflineData(server);

    const { trpc, queryClient } = server;
    expect(queryClient.getQueryData(trpc.schedule.getLeaderNotesList.queryKey())).toEqual(notes);
    expect(handlers['schedule.getLeaderNotesList']).toHaveBeenCalledTimes(1);
  });
});

const cachedMap = ({ trpc, queryClient }: TestTrpc): unknown =>
  queryClient.getQueryData(trpc.map.getMapAnnotations.queryKey({ locale: 'de' }));

describe('syncAllOfflineData against a real query cache', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    jest.restoreAllMocks();
  });

  test('a second download picks up what changed on the server since the first', async () => {
    const { server, setMapVersion } = createServer();

    await syncAllOfflineData(server);
    expect(cachedMap(server)).toEqual({ mapVersion: 'v1' });

    setMapVersion('v2');
    await syncAllOfflineData(server);

    expect(cachedMap(server)).toEqual({ mapVersion: 'v2' });
  });

  test('offline, fails soon and keeps what was downloaded before', async () => {
    const { server, handlers } = createServer();
    await syncAllOfflineData(server);

    onlineManager.setOnline(false);
    for (const handler of Object.values(handlers)) handler.mockRejectedValue(noAnswer());
    const elapsed = await expectFailure(server);

    expect(elapsed).toBeLessThan(10_000);
    expect(cachedMap(server)).toEqual({ mapVersion: 'v1' });
  });
});

/** What a request without an answer fails with. */
const noAnswer = (): Error => new TypeError('Failed to fetch');

/** Runs a sync that has to fail, on a fake clock. Returns how long it took, in milliseconds. */
const expectFailure = async (server: TestTrpc): Promise<number> => {
  jest.useFakeTimers();
  try {
    const startedAt = Date.now();
    let failedAt: number | undefined;
    void syncAllOfflineData(server).catch(() => {
      failedAt = Date.now();
    });
    for (let second = 0; second < 300 && failedAt === undefined; second++) {
      await jest.advanceTimersByTimeAsync(1000);
    }
    expect(failedAt).toBeDefined();
    return (failedAt ?? Infinity) - startedAt;
  } finally {
    jest.useRealTimers();
  }
};

describe('whether the data counts as downloaded', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test.each([
    'schedule.getScheduleEntries',
    'schedule.getLeaderNotesList',
    'emergency.getEmergencyCards',
    'emergency.getAlertSettings',
    'map.getMapAnnotations',
    'chat.chats',
  ])('fails when %s cannot be loaded', async (procedure) => {
    const { server, handlers } = createServer();
    handlers[procedure]?.mockRejectedValue(noAnswer());

    await expectFailure(server);
  });

  test('ends when the server never answers', async () => {
    const { server, handlers } = createServer();
    handlers['schedule.getScheduleEntries']?.mockReturnValue(new Promise(() => {}));

    expect(await expectFailure(server)).toBeLessThanOrEqual(120_000);

    // the next try asks again instead of waiting for the same request
    handlers['schedule.getScheduleEntries']?.mockResolvedValue([]);
    await expect(syncAllOfflineData(server)).resolves.toBeUndefined();
  });

  test('survives a single request that fails', async () => {
    const { server, handlers } = createServer();
    handlers['schedule.getScheduleEntries']?.mockRejectedValueOnce(noAnswer());

    await expect(syncAllOfflineData(server)).resolves.toBeUndefined();
  });

  test('does without the rest', async () => {
    const { server, handlers } = createServer();
    handlers['chat.chatDetails']?.mockRejectedValue(noAnswer());
    handlers['photoContest.getContests']?.mockRejectedValue(noAnswer());

    await expect(syncAllOfflineData(server)).resolves.toBeUndefined();
  });

  test('takes a refusal for an answer: a guest has no chats to download', async () => {
    const { server, handlers } = createServer();
    handlers['chat.user']?.mockRejectedValue(testTrpcError('UNAUTHORIZED'));
    handlers['chat.chats']?.mockRejectedValue(testTrpcError('UNAUTHORIZED'));
    handlers['emergency.getEmergencyCards']?.mockRejectedValue(testTrpcError('FORBIDDEN'));

    await expect(syncAllOfflineData(server)).resolves.toBeUndefined();
  });
});
