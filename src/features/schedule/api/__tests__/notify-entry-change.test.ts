jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_HOST_URL: 'https://app.test' },
}));
jest.mock('@/features/payload-cms/payload-cms/locales', () => ({
  enabledLocales: ['de', 'fr', 'en'],
}));
jest.mock('@/lib/push/push-queue', () => ({
  countPushRecipients: jest.fn(({ recipientUserIds }: { recipientUserIds: string[] }) =>
    Promise.resolve(recipientUserIds.filter((id) => id !== 'no-device').length),
  ),
  enqueuePushNotification: jest.fn(({ recipientUserIds }: { recipientUserIds: string[] }) =>
    Promise.resolve({ deliveries: 1, people: recipientUserIds.length }),
  ),
}));
jest.mock('@/utils/get-app-short-name', () => ({
  getAppShortName: jest.fn().mockResolvedValue('conveniat27'),
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): unknown => ({ debug: jest.fn(), info: jest.fn(), error: jest.fn() }),
}));

const mockDatabase = {
  scheduleReminder: { findMany: jest.fn() },
  enrollment: { findMany: jest.fn() },
  user: { findMany: jest.fn() },
};
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  get default(): typeof mockDatabase {
    return mockDatabase;
  },
}));

import {
  notifyEntryChange,
  previewEntryCancellation,
  previewEntryMove,
  previewEntryRelocation,
} from '@/features/schedule/api/notify-entry-change';
import { enqueuePushNotification } from '@/lib/push/push-queue';
import { getPayload } from 'payload';

const enqueue = enqueuePushNotification as jest.Mock;

const SLOT = { id: 'slot-q5', type: 'PROGRAM' } as const;
const DATE = '2027-07-24T12:00:00.000Z';
/** Saturday 24 July, 12:00 on the camp's clock */
const NOON = new Date('2027-07-24T10:00:00.000Z');

let stored: { date: string; time: string } | undefined;
let cancelledAt: string | undefined;
const titles: Record<string, string> = { de: 'Ballspiele', fr: 'Jeux de balle' };

beforeEach(() => {
  jest.clearAllMocks();
  stored = { date: DATE, time: '14:00 - 15:00' };
  cancelledAt = undefined;
  (getPayload as jest.Mock).mockResolvedValue({
    findByID: () =>
      Promise.resolve(
        stored === undefined ? JSON.parse('null') : { id: SLOT.id, timeslot: stored, cancelledAt },
      ),
    find: ({ collection, locale }: { collection: string; locale: string }) =>
      Promise.resolve({
        docs:
          collection === 'camp-schedule-entry'
            ? [{ id: SLOT.id, title: titles[locale], location: { title: 'Spielwiese Mitte' } }]
            : [],
      }),
  });
  mockDatabase.scheduleReminder.findMany.mockResolvedValue([
    { userId: 'reminder' },
    { userId: 'both' },
  ]);
  mockDatabase.enrollment.findMany.mockResolvedValue([{ userId: 'both' }, { userId: 'no-device' }]);
  mockDatabase.user.findMany.mockResolvedValue([{ uuid: 'both', reminderLocale: 'fr' }]);
});

describe('asking before a start is moved', () => {
  it('counts everybody with a reminder or an enrolment once, and whom a push reaches', async () => {
    await expect(
      previewEntryMove(SLOT, { date: DATE, time: '15:00 - 16:00' }, NOON),
    ).resolves.toEqual({
      from: '2027-07-24T12:00:00.000Z',
      to: '2027-07-24T13:00:00.000Z',
      affected: 3,
      reached: 2,
    });
  });

  it.each([
    ['only the end changes', { date: DATE, time: '14:00 - 16:00' }],
    ['the new start has passed', { date: DATE, time: '09:00 - 10:00' }],
    ['the time cannot be read', { date: DATE, time: 'nachmittags' }],
  ])('asks nothing when %s', async (_case, timeslot) => {
    await expect(previewEntryMove(SLOT, timeslot, NOON)).resolves.toBeUndefined();
  });
});

describe('moving a cancelled entry', () => {
  it('asks nothing and sends nothing: it does not take place anyway', async () => {
    cancelledAt = '2027-07-23T08:00:00.000Z';
    await expect(
      previewEntryMove(SLOT, { date: DATE, time: '15:00 - 16:00' }, NOON),
    ).resolves.toBeUndefined();
    await expect(notifyEntryChange(SLOT, 'moved', NOON)).resolves.toBe(0);
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe('cancelling an entry and taking that back', () => {
  it('names the entry and counts the people before anything happens', async () => {
    await expect(previewEntryCancellation(SLOT, NOON)).resolves.toEqual({
      title: 'Ballspiele',
      place: 'Spielwiese Mitte',
      start: '2027-07-24T12:00:00.000Z',
      affected: 3,
      reached: 2,
    });
  });

  it('reaches nobody once the entry has started', async () => {
    const started = new Date('2027-07-24T12:30:00.000Z');
    await expect(previewEntryCancellation(SLOT, started)).resolves.toMatchObject({
      affected: 3,
      reached: 0,
    });
  });

  it('says that it does not take place, and that it does after all', async () => {
    const bodies = (): string[] =>
      enqueue.mock.calls.map(([push]: [{ body: string }]) => push.body);

    cancelledAt = '2027-07-24T09:00:00.000Z';
    await expect(notifyEntryChange(SLOT, 'cancelled', NOON)).resolves.toBe(3);
    expect(bodies()).toEqual([
      'Ballspiele findet nicht statt: Sa., 24.07., 14:00 · Spielwiese Mitte',
      expect.stringMatching(/^Jeux de balle n'a pas lieu : sam\./),
    ]);

    enqueue.mockClear();
    cancelledAt = undefined;
    await expect(notifyEntryChange(SLOT, 'reinstated', NOON)).resolves.toBe(3);
    expect(bodies()).toEqual([
      'Ballspiele findet doch statt: Sa., 24.07., 14:00 · Spielwiese Mitte',
      expect.stringMatching(/^Jeux de balle a finalement lieu : sam\./),
    ]);
  });

  it('sends nothing that is not true any more', async () => {
    await expect(notifyEntryChange(SLOT, 'cancelled', NOON)).resolves.toBe(0);
    cancelledAt = '2027-07-24T09:00:00.000Z';
    await expect(notifyEntryChange(SLOT, 'reinstated', NOON)).resolves.toBe(0);
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe('telling people about a moved entry', () => {
  it('names the stored start to everybody in their language and says how many got it', async () => {
    stored = { date: DATE, time: '15:00 - 16:00' };

    await expect(notifyEntryChange(SLOT, 'moved', NOON)).resolves.toBe(3);

    const pushes = enqueue.mock.calls.map(
      ([push]: [{ body: string; recipientUserIds: string[] }]) => [
        push.body,
        push.recipientUserIds,
      ],
    );
    expect(pushes).toEqual([
      [
        'Ballspiele wurde verschoben: neu Sa., 24.07., 15:00 · Spielwiese Mitte',
        ['reminder', 'no-device'],
      ],
      [
        expect.stringMatching(/^Nouvel horaire pour Jeux de balle : sam\., 24\.07\. 15:00 · /),
        ['both'],
      ],
    ]);
  });

  it('is no longer delivered once the entry has started, nor after a day', async () => {
    await notifyEntryChange(SLOT, 'moved', NOON);
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ expiresAt: new Date('2027-07-24T12:00:00.000Z') }),
    );

    enqueue.mockClear();
    await notifyEntryChange(SLOT, 'moved', new Date('2027-07-20T10:00:00.000Z'));
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ expiresAt: new Date('2027-07-21T10:00:00.000Z') }),
    );
  });

  it('sends nothing for an entry that has started or was deleted', async () => {
    await expect(
      notifyEntryChange(SLOT, 'moved', new Date('2027-07-24T12:00:00.000Z')),
    ).resolves.toBe(0);
    stored = undefined;
    await expect(notifyEntryChange(SLOT, 'moved', NOON)).resolves.toBe(0);
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe('a new place', () => {
  it('counts whom it is news to, and nobody once the block has started', async () => {
    await expect(previewEntryRelocation(SLOT, NOON)).resolves.toEqual({ affected: 3, reached: 2 });
    await expect(
      previewEntryRelocation(SLOT, new Date('2027-07-24T12:00:00.000Z')),
    ).resolves.toEqual({ affected: 0, reached: 0 });
  });

  it('names the place in the push', async () => {
    await expect(notifyEntryChange(SLOT, 'relocated', NOON)).resolves.toBe(3);

    const bodies = enqueue.mock.calls.map(([push]: [{ body: string }]) => push.body);
    expect(bodies).toContainEqual(
      expect.stringMatching(/^Neuer Ort für Ballspiele: .*Spielwiese Mitte$/),
    );
  });
});
