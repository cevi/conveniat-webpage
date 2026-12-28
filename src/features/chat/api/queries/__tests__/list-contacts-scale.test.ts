import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [],
    CEVIDB_GROUP_WEB_CORE_TEAM: [],
    CEVIDB_GROUP_TRANSLATION_TEAM: [],
    CEVIDB_GROUP_PROGRAM_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
// Only the wire transformer; a direct caller never serializes anything.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));
// The contact list stays open to everyone, so the filter is "everyone but me and the hidden".
jest.mock('@/lib/read-feature-flags', () => ({
  readFeatureFlag: (name: string): Promise<boolean> =>
    Promise.resolve(name !== 'hideHofAndQuartier'),
  readFeatureFlags: (): Promise<Record<string, boolean>> =>
    Promise.resolve({
      restrictContactList: false,
      contactListIncludesHof: true,
      contactListIncludesFunktionen: true,
      contactListIncludesAvp: true,
    }),
}));

const cmsUserId = (index: number): string => `user-${String(index).padStart(4, '0')}`;

/** 1500 Payload users, answered like the local API: 10 per page unless told otherwise. */
const cmsUsers = Array.from({ length: 1500 }, (_, index) => ({
  id: cmsUserId(index),
  fullName: `Vorname${index} Nachname${index}`,
  nickname: index % 2 === 0 ? `Ceviname${index}` : undefined,
}));

jest.mock('payload', () => ({
  getPayload: jest.fn().mockResolvedValue({
    find: ({
      collection,
      where,
      limit = 10,
      pagination = true,
    }: {
      collection: string;
      where?: { id?: { in?: string[] } };
      limit?: number;
      pagination?: boolean;
    }): Promise<{ docs: unknown[] }> => {
      if (collection !== 'users') return Promise.resolve({ docs: [] });
      const ids = where?.id?.in;
      const matching = ids === undefined ? cmsUsers : cmsUsers.filter((u) => ids.includes(u.id));
      return Promise.resolve({ docs: pagination ? matching.slice(0, limit) : matching });
    },
  }),
}));

import { listContacts } from '@/features/chat/api/queries/list-contacts';

const caller = { uuid: cmsUserId(0), group_ids: [], name: 'Anna', email: 'a@example.test' };
/** past the first 1000 users Payload hands out */
const partnerId = cmsUserId(1200);

const prisma = {
  user: {
    findUnique: jest.fn().mockResolvedValue({ uuid: caller.uuid, hofIds: [], testAccount: false }),
    findMany: jest.fn().mockResolvedValue([
      {
        uuid: partnerId,
        name: `cevidb-${partnerId}`,
        description: undefined,
        hofIds: [],
        avpHofIds: [],
        funktionIds: [],
        profilePictureVersion: undefined,
      },
    ]),
  },
};

const createCaller = createCallerFactory(createTRPCRouter({ listContacts }));

describe('the contact list at camp scale', () => {
  it('names a contact beyond the first 1000 users after the CMS, not after Postgres', async () => {
    const contacts = await createCaller({
      user: caller,
      prisma,
      locale: 'de',
    } as unknown as Context).listContacts({});

    expect(contacts).toEqual([
      expect.objectContaining({
        userId: partnerId,
        name: 'Vorname1200 Nachname1200 v/o Ceviname1200',
        nickname: 'Ceviname1200',
      }),
    ]);
  });

  it('names a contact beyond the first 1000 users without a Ceviname plainly', async () => {
    const oddId = cmsUserId(1201);
    (prisma.user.findMany).mockResolvedValue([
      {
        uuid: oddId,
        name: `cevidb-${oddId}`,
        description: undefined,
        hofIds: [],
        avpHofIds: [],
        funktionIds: [],
        profilePictureVersion: undefined,
      },
    ]);

    const contacts = await createCaller({
      user: caller,
      prisma,
      locale: 'de',
    } as unknown as Context).listContacts({});

    expect(contacts[0]).toMatchObject({
      name: 'Vorname1201 Nachname1201',
      nickname: undefined,
    });
  });
});
