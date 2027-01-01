import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({
  getPayload: jest.fn(),
  ValidationError: class ValidationError extends Error {
    constructor(readonly data: { errors: { path: string }[] }) {
      super('invalid');
    }
  },
}));
jest.mock('next/cache', () => ({ revalidateTag: jest.fn() }));
// the rate limiter lets a call through when Redis does not answer
jest.mock('@/lib/db/redis', () => ({ redis: {} }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_HOST_URL: 'https://example.test' },
}));
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('fr'),
}));
jest.mock('@/features/chat/api/database-interactions/create-new-chat', () => ({
  createNewChat: jest.fn(),
}));
jest.mock('@/features/payload-cms/payload-cms/utils/sync-course-chat', () => ({
  syncCourseChat: jest.fn(),
}));
jest.mock('@/features/schedule/api/organiser-entries', () => ({ ensureOrganiserStars: jest.fn() }));
jest.mock('@/lib/db/publish-membership-revoked', () => ({ publishMembershipRevoked: jest.fn() }));
jest.mock('@/features/schedule/api/notify-entry-change', () => ({
  notifyEntryChange: jest.fn(),
  previewEntryRelocation: jest.fn(),
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): unknown => ({
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }),
}));

import { notifyEntryChange } from '@/features/schedule/api/notify-entry-change';
import { scheduleRouter } from '@/features/schedule/api/schedule-router';
import { convertMarkdownToLexical } from '@/utils/markdown-to-lexical';
import { getPayload, ValidationError } from 'payload';

const createCaller = createCallerFactory(scheduleRouter);
const notify = notifyEntryChange as jest.Mock;

const SAVED_AT = '2027-01-01T10:00:00.000Z';
const course = {
  id: 'bridge',
  organiser: ['lea'],
  location: 'forest',
  updatedAt: SAVED_AT,
  enable_enrolment: true,
};
const textIn = (texts: Record<string, string>): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(texts).map(([locale, text]) => [locale, convertMarkdownToLexical(text)]),
  );

const findByID = jest.fn();
const update = jest.fn();
const count = jest.fn();
const caller = (uuid = 'lea'): ReturnType<typeof createCaller> =>
  createCaller({
    user: { uuid, name: 'Lea' },
    locale: 'fr',
    prisma: {
      enrollment: {
        count,
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
      },
      chat: { findFirst: jest.fn() },
    },
  } as unknown as Context);

const save = (
  changes: Partial<Parameters<ReturnType<typeof createCaller>['updateCourseDetails']>[0]>,
  uuid?: string,
): Promise<unknown> =>
  caller(uuid).updateCourseDetails({ courseId: 'bridge', updatedAt: SAVED_AT, ...changes });

const readBlock = (block: object): void => {
  findByID.mockImplementation(({ locale }: { locale?: string }) =>
    Promise.resolve(locale === 'all' ? { ...course, ...block } : course),
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  (getPayload as unknown as jest.Mock).mockResolvedValue({ findByID, update });
  findByID.mockResolvedValue(course);
  update.mockResolvedValue({});
  count.mockResolvedValue(4);
  notify.mockResolvedValue(21);
});

describe('what an organiser edits', () => {
  it('is the translation the reader sees, and the German text where there is none', async () => {
    readBlock({
      title: { de: 'Seilbrücke', fr: 'Pont de corde' },
      description: textIn({ de: 'Wir bauen.', fr: 'On construit.' }),
      target_group: textIn({ de: 'Alle' }),
    });

    const status = await caller().getCourseStatus({ courseId: 'bridge' });
    expect(status?.editing).toEqual({
      updatedAt: SAVED_AT,
      locationId: 'forest',
      description: { markdown: 'On construit.', locale: 'fr', isEditable: true },
      targetGroup: { markdown: 'Alle', locale: 'de', isEditable: true },
    });
  });

  it('is the German text while the block has no title in the language of the reader', async () => {
    readBlock({
      title: { de: 'Seilbrücke' },
      description: textIn({ de: 'Wir bauen.', fr: 'On construit.' }),
    });

    const status = await caller().getCourseStatus({ courseId: 'bridge' });
    expect(status?.editing?.description).toMatchObject({ markdown: 'Wir bauen.', locale: 'de' });
  });

  it('is handed to nobody else', async () => {
    const status = await caller('mia').getCourseStatus({ courseId: 'bridge' });
    expect(status?.editing).toBeUndefined();
  });
});

describe('updateCourseDetails', () => {
  it('writes each text in its own language and leaves the rest alone', async () => {
    await save({
      description: { markdown: 'On construit un pont.', locale: 'fr' },
      maxParticipants: null,
    });

    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        locale: 'de',
        data: { participants_max: null, lastEditedByUser: 'lea' },
      }),
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        locale: 'fr',
        data: {
          description: convertMarkdownToLexical('On construit un pont.'),
          lastEditedByUser: 'lea',
        },
      }),
    );
  });

  it.each([
    ['somebody who does not organise the block', {}, 'mia', 'onlyOrganisersEdit'],
    [
      'an edit of a state that was replaced since',
      { updatedAt: '2026-12-31T10:00:00.000Z' },
      'lea',
      'entryChangedMeanwhile',
    ],
    ['a limit below the people enrolled', { maxParticipants: 3 }, 'lea', 'maxBelowEnrolled'],
  ])('refuses %s', async (_label, changes, uuid, reason) => {
    await expect(save(changes, uuid)).rejects.toMatchObject({ reason });
    expect(update).not.toHaveBeenCalled();
  });

  it('says so when the place is none a block can be at', async () => {
    update.mockRejectedValue(
      new ValidationError({ errors: [{ path: 'location', message: 'invalid' }] }),
    );
    await expect(save({ locationId: 'gone', notifyPeople: true })).rejects.toMatchObject({
      reason: 'placeNotAvailable',
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it('tells the people about a new place when the organiser wants it', async () => {
    await expect(save({ locationId: 'river', notifyPeople: true })).resolves.toEqual({
      notified: 21,
    });
    expect(notify).toHaveBeenCalledWith({ id: 'bridge', type: 'PROGRAM' }, 'relocated');
  });

  it.each([
    ['the organiser did not ask for it', { locationId: 'river' }],
    ['the place is the same', { locationId: 'forest', notifyPeople: true }],
  ])('tells nobody when %s', async (_label, changes) => {
    await expect(save(changes)).resolves.toEqual({ notified: undefined });
    expect(notify).not.toHaveBeenCalled();
  });

  it('keeps the saved place when the push fails, and says that it did', async () => {
    notify.mockRejectedValue(new Error('queue'));
    await expect(save({ locationId: 'river', notifyPeople: true })).resolves.toEqual({
      notified: 'failed',
    });
    expect(update).toHaveBeenCalledTimes(1);
  });
});
