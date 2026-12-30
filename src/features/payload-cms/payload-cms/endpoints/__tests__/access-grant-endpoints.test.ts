jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    APP_HOST_URL: 'https://example.org',
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [105],
    CEVIDB_GROUP_TRANSLATION_TEAM: [],
    CEVIDB_GROUP_PROGRAM_TEAM: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_INTERNATIONAL_TEAM: [],
    CEVIDB_GROUP_LVZ: [],
    BILLING_ADMIN_GROUP_ID: [],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  },
}));
jest.mock('payload', () => ({ isolateObjectProperty: jest.fn() }));
const queueBackgroundEmail = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/utils/email-outbox', () => ({
  queueBackgroundEmail: (...parameters: unknown[]): unknown =>
    queueBackgroundEmail(...parameters) as unknown,
}));
const createAuditEvent = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: { create: (...input: unknown[]): unknown => createAuditEvent(...input) as unknown },
  },
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): object => ({ error: jest.fn() }),
}));
const findCeviDatabaseGroup = jest.fn();
jest.mock('@/features/payload-cms/payload-cms/utils/cevidb-group', () => ({
  findCeviDatabaseGroup: (...parameters: unknown[]): unknown =>
    findCeviDatabaseGroup(...parameters) as unknown,
}));

import {
  getAccessGrants,
  setAccessGrants,
} from '@/features/payload-cms/payload-cms/access-rules/access-grants';
import {
  giveAccessGrantsHandler,
  removeAccessGrantHandler,
} from '@/features/payload-cms/payload-cms/endpoints/access-grant-endpoints';
import type { PayloadRequest } from 'payload';

interface Stored {
  id: string;
  groupId: number;
  groupName: string;
  target: string;
  level?: string;
}

let stored: Stored[] = [];

const entity = (slug: string, isGrantable: boolean): object => ({
  slug,
  label: slug,
  labels: { plural: slug },
  admin: {},
  custom: { isGrantable },
});

const payload = {
  config: {
    collections: [entity('camp-map-annotations', true), entity('payload-mcp-api-keys', false)],
    globals: [],
  },
  db: { collections: {} as Record<string, unknown> },
  jobs: { queue: jest.fn() },
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  find: jest.fn(
    ({ collection, where }: { collection: string; where?: { id?: { equals: string } } }) =>
      Promise.resolve({
        docs:
          collection === 'users'
            ? [{ id: 'u2', email: 'admin@example.org' }]
            : stored.filter((grant) => where?.id === undefined || grant.id === where.id.equals),
      }),
  ),
  create: jest.fn(({ data }: { data: Omit<Stored, 'id'> }) => {
    stored.push({ id: String(stored.length + 1), ...data });
    return Promise.resolve({});
  }),
  update: jest.fn(({ id, data }: { id: string; data: Partial<Stored> }) => {
    stored = stored.map((grant) => (grant.id === id ? { ...grant, ...data } : grant));
    return Promise.resolve({});
  }),
  delete: jest.fn(({ where }: { where: { id: { equals: string } } }) => {
    const removed = stored.filter((grant) => grant.id === where.id.equals);
    stored = stored.filter((grant) => grant.id !== where.id.equals);
    return Promise.resolve({ docs: removed, errors: [] as object[] });
  }),
};

/** What a browser sends along from a page of this site. */
const OWN_PAGE: Record<string, string> = { origin: 'https://example.org' };

const requestFrom = (
  groupId: number,
  body?: unknown,
  id?: string,
  headers = OWN_PAGE,
): PayloadRequest =>
  ({
    payload,
    context: {},
    headers: new Headers(headers),
    i18n: { language: 'de' },
    user: { id: 'u1', collection: 'users', fullName: 'Admin', groups: [{ id: groupId }] },
    json: () => Promise.resolve(body),
    routeParams: { id },
  }) as unknown as PayloadRequest;

const mapRight = (level: string): object => ({
  groupId: 4087,
  rights: [{ entry: 'collections/camp-map-annotations', level }],
});

beforeEach(() => {
  stored = [];
  setAccessGrants([]);
  jest.clearAllMocks();
  payload.db.collections = {};
  createAuditEvent.mockResolvedValue({});
  findCeviDatabaseGroup.mockResolvedValue({ groupId: 4087, name: 'Infrastruktur', memberCount: 2 });
});

describe('giving a right', () => {
  it('is for full admins alone, the web core team included', async () => {
    const response = await giveAccessGrantsHandler(requestFrom(105, mapRight('manage')));
    expect(response.status).toBe(403);
    expect(stored).toEqual([]);
  });

  it('puts the right into force at once and tells the full admins', async () => {
    const response = await giveAccessGrantsHandler(requestFrom(541, mapRight('manage')));
    expect(response.status).toBe(200);
    expect(getAccessGrants()).toEqual([
      {
        kind: 'entry',
        groupId: 4087,
        entry: 'collections/camp-map-annotations',
        level: 'manage',
      },
    ]);
    expect(queueBackgroundEmail).toHaveBeenCalledWith(
      payload,
      expect.objectContaining({ to: ['admin@example.org'] }),
    );
  });

  it('changes the level of a right the group has instead of adding a second one', async () => {
    await giveAccessGrantsHandler(requestFrom(541, mapRight('manage')));
    await giveAccessGrantsHandler(requestFrom(541, mapRight('view')));
    expect(stored).toHaveLength(1);
    expect(stored[0]?.level).toBe('view');
  });

  it.each([
    [{ groupId: 4087, rights: [{ entry: 'collections/payload-mcp-api-keys', level: 'view' }] }],
    [{ groupId: 4087, rights: [{ entry: 'collections/unknown', level: 'view' }] }],
    [{ groupId: 4087, rights: [{ role: 'full-admin' }] }],
    [{ groupId: 4087, rights: [] }],
    [{ groupId: 4087, rights: [{ role: 'billing-team' }, { role: 'billing-team' }] }],
  ])('refuses %j', async (body) => {
    const response = await giveAccessGrantsHandler(requestFrom(541, body));
    expect(response.status).toBe(400);
    expect(stored).toEqual([]);
  });

  it('logs and mails the rights it stored before a write failed', async () => {
    payload.create.mockImplementationOnce(({ data }) => {
      stored.push({ id: '1', ...data });
      return Promise.resolve({});
    });
    payload.create.mockImplementationOnce(() => Promise.reject(new Error('database is gone')));
    const body = { groupId: 4087, rights: [{ role: 'billing-team' }, { role: 'program-team' }] };

    await expect(giveAccessGrantsHandler(requestFrom(541, body))).rejects.toThrow(
      'database is gone',
    );

    expect(stored).toHaveLength(1);
    expect(payload.logger.info).toHaveBeenCalledTimes(1);
    expect(payload.logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ 'access_grant.target': 'role/billing-team' }),
      expect.any(String),
    );
    expect(queueBackgroundEmail).toHaveBeenCalledTimes(1);
  });

  it('mails the change also when the users cannot be updated', async () => {
    payload.db.collections = {
      users: {
        collection: {
          updateMany: (): Promise<never> => Promise.reject(new Error('database is gone')),
        },
      },
    };
    await expect(giveAccessGrantsHandler(requestFrom(541, mapRight('manage')))).rejects.toThrow();
    expect(queueBackgroundEmail).toHaveBeenCalledTimes(1);
  });

  it('refuses a group Cevi.DB does not know', async () => {
    findCeviDatabaseGroup.mockResolvedValue(void 0);
    const response = await giveAccessGrantsHandler(requestFrom(541, mapRight('view')));
    expect(response.status).toBe(404);
    expect(stored).toEqual([]);
  });
});

describe('taking a right away', () => {
  it('ends it at once and tells the full admins, and is for full admins alone', async () => {
    await giveAccessGrantsHandler(requestFrom(541, mapRight('manage')));
    const id = stored[0]?.id;
    const refused = await removeAccessGrantHandler(requestFrom(105, undefined, id));
    expect(refused.status).toBe(403);
    expect(getAccessGrants()).toHaveLength(1);

    await removeAccessGrantHandler(requestFrom(541, undefined, id));
    expect(getAccessGrants()).toEqual([]);
    expect(queueBackgroundEmail).toHaveBeenCalledTimes(2);
  });

  it('fails when the right could not be deleted', async () => {
    await giveAccessGrantsHandler(requestFrom(541, mapRight('view')));
    payload.delete.mockResolvedValueOnce({ docs: [], errors: [{ id: '1', message: 'locked' }] });
    await expect(removeAccessGrantHandler(requestFrom(541, undefined, '1'))).rejects.toThrow(
      'Could not take an access right away',
    );
    expect(entries().at(-1)).toMatchObject({ action: 'right-removed', outcome: 'failed' });
  });
});

describe('a request of another site', () => {
  it.each([[{ origin: 'https://other.example.org' }], [{ origin: 'null' }], [{}]])(
    'changes nothing with %j, also with the login of a full admin',
    async (headers: Record<string, string>) => {
      const give = await giveAccessGrantsHandler(
        requestFrom(541, mapRight('manage'), undefined, headers),
      );
      const remove = await removeAccessGrantHandler(requestFrom(541, undefined, '1', headers));
      expect([give.status, remove.status]).toEqual([403, 403]);
      expect(payload.create.mock.calls).toEqual([]);
      expect(payload.delete.mock.calls).toEqual([]);
    },
  );
});

describe('the chats of a group', () => {
  const chatSync = { task: 'syncNewUserAnnouncementChats', input: { userId: 'u2' } };

  it('are synced for its people when it gets a role, and when it loses it', async () => {
    const body = { groupId: 4087, rights: [{ role: 'program-team' }] };
    await giveAccessGrantsHandler(requestFrom(541, body));
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { 'groups.id': { equals: 4087 } } }),
    );
    expect(payload.jobs.queue.mock.calls).toEqual([[chatSync]]);

    await removeAccessGrantHandler(requestFrom(541, undefined, stored[0]?.id));
    expect(payload.jobs.queue.mock.calls).toEqual([[chatSync], [chatSync]]);
  });

  it('stay as they are for a right on an entry, which no chat is for', async () => {
    await giveAccessGrantsHandler(requestFrom(541, mapRight('manage')));
    expect(payload.jobs.queue).not.toHaveBeenCalled();
  });
});

const entries = (): Record<string, unknown>[] =>
  createAuditEvent.mock.calls.map(([{ data }]: [{ data: Record<string, unknown> }]) => data);

describe('the audit log of the rights', () => {
  const right = 'collections/camp-map-annotations';

  it('holds what a group got, what changed and what it lost', async () => {
    await giveAccessGrantsHandler(requestFrom(541, mapRight('view')));
    await giveAccessGrantsHandler(requestFrom(541, mapRight('manage')));
    await removeAccessGrantHandler(requestFrom(541, undefined, '1'));
    expect(
      entries().map(({ action, targetId, details }) => ({ action, targetId, details })),
    ).toEqual([
      { action: 'right-given', targetId: '4087', details: { right, to: 'view' } },
      { action: 'right-given', targetId: '4087', details: { right, from: 'view', to: 'manage' } },
      { action: 'right-removed', targetId: '4087', details: { right, from: 'manage' } },
    ]);
  });

  it('is written first: no entry, no change', async () => {
    createAuditEvent.mockRejectedValue(new Error('no database'));
    await expect(giveAccessGrantsHandler(requestFrom(541, mapRight('manage')))).rejects.toThrow();
    expect(stored).toEqual([]);
  });

  it('says when an announced change failed', async () => {
    payload.create.mockRejectedValueOnce(new Error('no MongoDB'));
    await expect(giveAccessGrantsHandler(requestFrom(541, mapRight('manage')))).rejects.toThrow();
    expect(entries().map((entry) => entry['outcome'])).toEqual(['done', 'failed']);
  });
});
