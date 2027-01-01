import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/features/payload-cms/api/cached-globals', () => ({
  getAlertSettingsCached: jest.fn(),
}));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
// the rate limiter imports the client, whose connection would keep Jest from exiting
jest.mock('@/lib/db/redis', () => ({ redis: {} }));
jest.mock('@/lib/db/chat-pubsub', () => ({ chatPubSub: { publish: jest.fn() } }));
jest.mock('@/lib/push/send-notification', () => ({ sendNotification: jest.fn() }));
jest.mock('@/features/chat/api/utils/piket-service', () => ({ getActivePiketMembers: jest.fn() }));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
// `superjson` ships untranspiled ESM and is only the wire transformer, which a direct caller skips
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { emergencyRouter } from '@/features/emergency/api/emergency-router';
import { getPayload } from 'payload';

interface StoredCard {
  id: string;
  title: string;
  order: number;
  createdAt: string;
}

const card = (title: string, order: number, day = 1, id = title): StoredCard => ({
  id,
  title,
  order,
  createdAt: `2026-12-0${day}T00:00:00.000Z`,
});

/** The titles in the order of the page, from what is published in each language. */
const getTitles = async (
  locale: 'de' | 'en',
  published: { de: StoredCard[]; en?: StoredCard[] },
): Promise<string[]> => {
  (getPayload as jest.Mock).mockResolvedValue({
    find: jest.fn((query: { locale: 'de' | 'en' }) =>
      Promise.resolve({ docs: published[query.locale] ?? [] }),
    ),
  });
  const caller = createCallerFactory(emergencyRouter)({ locale } as unknown as Context);
  const result = await caller.getEmergencyCards();
  return result.map(({ title }) => title);
};

describe('getEmergencyCards', () => {
  it('puts the smaller order first, and cards of the same order newest first', async () => {
    const de = [card('Älter', 100, 1), card('Zweite', 20), card('Neu', 100, 2), card('Erste', 10)];

    expect(await getTitles('de', { de })).toEqual(['Erste', 'Zweite', 'Neu', 'Älter']);
  });

  it('shows a card in German, in its place, when it is not published in the language', async () => {
    const de = [card('Feuer', 10, 1, 'fire'), card('Sturm', 20), card('Arzt', 30, 1, 'doctor')];
    const en = [card('Fire', 10, 1, 'fire'), card('Doctor', 30, 1, 'doctor')];

    expect(await getTitles('en', { de, en })).toEqual(['Fire', 'Sturm', 'Doctor']);
  });

  it('keeps a card that is published in the language alone', async () => {
    const en = [card('Embassies', 40)];

    expect(await getTitles('en', { de: [card('Sturm', 20)], en })).toEqual(['Sturm', 'Embassies']);
  });
});
