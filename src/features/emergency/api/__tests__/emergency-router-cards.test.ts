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

const getTitles = async (cards: { title: string; order: number }[]): Promise<string[]> => {
  (getPayload as jest.Mock).mockResolvedValue({
    find: jest.fn().mockResolvedValue({ docs: cards }),
  });
  const caller = createCallerFactory(emergencyRouter)({ locale: 'de' } as unknown as Context);
  const result = await caller.getEmergencyCards();
  return result.map((card) => card.title);
};

describe('getEmergencyCards', () => {
  it('puts the smaller order first, and leaves cards of the same order newest first', async () => {
    const newestFirst = [
      { title: 'Neu', order: 100 },
      { title: 'Zweite', order: 20 },
      { title: 'Älter', order: 100 },
      { title: 'Erste', order: 10 },
    ];

    expect(await getTitles(newestFirst)).toEqual(['Erste', 'Zweite', 'Neu', 'Älter']);
  });
});
