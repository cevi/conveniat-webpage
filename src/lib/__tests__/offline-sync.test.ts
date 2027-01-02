import { syncAllOfflineData, syncEmergencyOffline } from '@/lib/chat-sync';
import { readPreference } from '@/lib/preferences';
import { scheduleEntriesCollection } from '@/lib/tanstack-db';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { fetchSessionVerdict } from '@/utils/session-verdict';
import { onlineManager } from '@tanstack/react-query';

jest.mock('@/utils/session-verdict', () => ({ fetchSessionVerdict: jest.fn() }));

beforeEach(() => {
  jest.mocked(fetchSessionVerdict).mockResolvedValue('valid');
});

/**
 * Stands in for the server: answers every procedure the offline download asks for, and the map
 * with whatever `mapVersion` currently is, like an annotation an editor has changed since.
 */
/** every query client of this file, cleared after each test so no garbage collection timer keeps Jest alive */
const servers: TestTrpc[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.queryClient.clear();
});

// the pictures of the emergency cards and the session are not asked for over the network
beforeEach(() => {
  jest.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response()));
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

describe('the copy of the programme the download leaves on the phone', () => {
  const blocks = ['block-1', 'block-2'].map((id) => ({
    id,
    title: id,
    description: 'Treffpunkt beim Hof',
    timeslot: { date: '2027-07-26T12:00:00.000Z', time: '10:00 - 11:00' },
  }));

  beforeEach(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    await scheduleEntriesCollection.preload();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('is as old as the answer of the server, and holds no block deleted since', async () => {
    const { server, handlers } = createServer();
    handlers['schedule.getCourseStatuses'] = jest.fn().mockResolvedValue({});
    handlers['schedule.getScheduleEntries']?.mockResolvedValue(blocks);
    await syncAllOfflineData(server);
    expect([...scheduleEntriesCollection.state.keys()]).toEqual(['block-1', 'block-2']);

    handlers['schedule.getScheduleEntries']?.mockResolvedValue(blocks.slice(0, 1));
    await syncAllOfflineData(server);

    expect([...scheduleEntriesCollection.state.keys()]).toEqual(['block-1']);
    const { trpc, queryClient } = server;
    const fetchedAt = queryClient.getQueryState(
      trpc.schedule.getScheduleEntries.queryKey(),
    )?.dataUpdatedAt;
    expect(fetchedAt).toBeGreaterThan(0);
    expect(readPreference('programme-fetched-at')).toBe(fetchedAt);
    expect(
      queryClient.getQueryState(trpc.schedule.getById.queryKey({ id: 'block-1' }))?.dataUpdatedAt,
    ).toBe(fetchedAt);
  });

  // The onboarding downloads without the provider that subscribes to the copy.
  test('replaces the copy of an earlier visit that nothing has read yet', async () => {
    const reported = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { server, handlers } = createServer();
    handlers['schedule.getCourseStatuses'] = jest.fn().mockResolvedValue({});
    handlers['schedule.getScheduleEntries']?.mockResolvedValue(blocks);
    await syncAllOfflineData(server);
    // back to how a fresh start finds it: stored, but not read
    await scheduleEntriesCollection.cleanup();
    expect(scheduleEntriesCollection.state.size).toBe(0);

    const moved = { ...blocks[0], title: 'Beim Lagerplatz' };
    handlers['schedule.getScheduleEntries']?.mockResolvedValue([moved]);
    await syncAllOfflineData(server);

    expect(reported).not.toHaveBeenCalled();
    expect([...scheduleEntriesCollection.state.values()].map(({ title }) => title)).toEqual([
      'Beim Lagerplatz',
    ]);
  });
});

/** What a request without an answer fails with. */
const noAnswer = (): Error => new TypeError('Failed to fetch');

/** Runs a sync to its end on a fake clock. Returns whether it failed, and after how many ms. */
const runSync = async (server: TestTrpc): Promise<{ failed: boolean; elapsed: number }> => {
  jest.useFakeTimers();
  try {
    const startedAt = Date.now();
    let result: { failed: boolean; elapsed: number } | undefined;
    const end = (failed: boolean) => (): void => {
      result = { failed, elapsed: Date.now() - startedAt };
    };
    void syncAllOfflineData(server).then(end(false), end(true));
    for (let second = 0; second < 300 && result === undefined; second++) {
      await jest.advanceTimersByTimeAsync(1000);
    }
    if (result === undefined) throw new Error('The sync never ended');
    return result;
  } finally {
    jest.useRealTimers();
  }
};

/** Runs a sync that has to fail. Returns how long it took, in milliseconds. */
const expectFailure = async (server: TestTrpc): Promise<number> => {
  const { failed, elapsed } = await runSync(server);
  expect(failed).toBe(true);
  return elapsed;
};

describe('whether the data counts as downloaded', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    onlineManager.setOnline(true);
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

    expect(await runSync(server)).toMatchObject({ failed: false });
  });

  test('asks again for the rest when a single request fails', async () => {
    const { server, handlers } = createServer();
    const { trpc, queryClient } = server;
    const shifts = [{ id: 'shift-1' }];
    handlers['schedule.getHelperShifts']?.mockRejectedValueOnce(noAnswer());
    handlers['schedule.getHelperShifts']?.mockResolvedValue(shifts);
    handlers['shifts.getShiftStatus'] = jest.fn().mockResolvedValue({});
    handlers['chat.chatDetails']?.mockRejectedValueOnce(noAnswer());
    handlers['chat.chatDetails']?.mockResolvedValue({ id: 'chat-1' });

    await runSync(server);

    expect(queryClient.getQueryData(trpc.schedule.getHelperShifts.queryKey())).toEqual(shifts);
    expect(queryClient.getQueryData(trpc.chat.chatDetails.queryKey({ chatId: 'chat-1' }))).toEqual({
      id: 'chat-1',
    });
  });

  test('waits for the rest when the network stops answering for a moment', async () => {
    const { server, handlers } = createServer();
    const { trpc, queryClient } = server;
    const shifts = [{ id: 'shift-1' }];
    // as the provider of the app does; held queries go on only then
    queryClient.mount();
    handlers['shifts.getShiftStatus'] = jest.fn().mockResolvedValue({});
    handlers['schedule.getHelperShifts']?.mockImplementationOnce(() => {
      onlineManager.setOnline(false);
      setTimeout(() => onlineManager.setOnline(true), 10_000);
      return Promise.reject(noAnswer());
    });
    handlers['schedule.getHelperShifts']?.mockResolvedValue(shifts);

    expect(await runSync(server)).toMatchObject({ failed: false });
    queryClient.unmount();

    expect(queryClient.getQueryData(trpc.schedule.getHelperShifts.queryKey())).toEqual(shifts);
  });

  test('does not ask again after a refusal', async () => {
    const { server, handlers } = createServer();
    handlers['chat.chatDetails']?.mockRejectedValue(testTrpcError('NOT_FOUND'));

    await runSync(server);

    expect(handlers['chat.chatDetails']).toHaveBeenCalledTimes(1);
  });

  test('does without the rest', async () => {
    const { server, handlers } = createServer();
    handlers['chat.chatDetails']?.mockRejectedValue(noAnswer());
    handlers['photoContest.getContests']?.mockRejectedValue(noAnswer());

    expect(await runSync(server)).toMatchObject({ failed: false });
  });

  test('takes a refusal for an answer: there is nothing to download for this person', async () => {
    const { server, handlers } = createServer();
    handlers['chat.chats']?.mockRejectedValue(testTrpcError('FORBIDDEN'));
    handlers['emergency.getEmergencyCards']?.mockRejectedValue(testTrpcError('FORBIDDEN'));

    expect(await runSync(server)).toMatchObject({ failed: false });
  });
});

describe('who the download is for', () => {
  /** what the server answers only to somebody logged in */
  const personal = [
    'chat.user',
    'chat.chats',
    'chat.hiddenChats',
    'chat.getFeatureFlags',
    'schedule.reminders.getReminders',
    'schedule.reminders.getReminderSettings',
    'pushSwitches.getPushSwitches',
    'presence.getPresence',
  ];

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // a refused call signs the client out and leaves the page
  test('a guest gets the public content, and nothing is asked that needs a login', async () => {
    jest.mocked(fetchSessionVerdict).mockResolvedValue('expired');
    const { server } = createServer();

    await runSync(server);

    const asked = new Set(server.calls.map(({ path }) => path));
    expect(personal.filter((path) => asked.has(path))).toEqual([]);
    expect(asked).toContain('schedule.getScheduleEntries');
    expect(asked).toContain('emergency.getEmergencyCards');
    expect(asked).toContain('map.getMapAnnotations');
  });

  test('without an answer about the session, the chats are downloaded as well', async () => {
    // eslint-disable-next-line unicorn/no-useless-undefined
    jest.mocked(fetchSessionVerdict).mockResolvedValue(undefined);
    const { server } = createServer();

    await runSync(server);

    const asked = new Set(server.calls.map(({ path }) => path));
    expect(personal.filter((path) => !asked.has(path))).toEqual([]);
  });
});
