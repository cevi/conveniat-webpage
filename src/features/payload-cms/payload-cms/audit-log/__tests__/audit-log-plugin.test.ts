jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [],
    CEVIDB_GROUP_TRANSLATION_TEAM: [],
    CEVIDB_GROUP_PROGRAM_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_INTERNATIONAL_TEAM: [],
    CEVIDB_GROUP_LOGISTICS_TEAM: [],
    CEVIDB_GROUP_LVZ: [],
    BILLING_ADMIN_GROUP_ID: [540],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  },
}));
const create = jest.fn();
const createMany = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: {
      create: (...input: unknown[]): unknown => create(...input) as unknown,
      createMany: (...input: unknown[]): unknown => createMany(...input) as unknown,
    },
    auditAddress: { createMany: (): Promise<{ count: number }> => Promise.resolve({ count: 1 }) },
  },
}));
const setInRedis = jest.fn();
const countInRedis = jest.fn();
jest.mock('@/lib/db/redis', () => ({
  redis: {
    set: (...input: unknown[]): unknown => setInRedis(...input) as unknown,
    incr: (...input: unknown[]): unknown => countInRedis(...input) as unknown,
    expire: (): Promise<number> => Promise.resolve(1),
  },
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): object => ({ error: jest.fn(), info: jest.fn() }),
}));

import { auditLogPlugin } from '@/features/payload-cms/payload-cms/audit-log/audit-log-plugin';
import { flushAuditEvents } from '@/features/payload-cms/payload-cms/audit-log/record-audit-event';
import type { CollectionConfig, Config, GlobalConfig, PayloadRequest } from 'payload';

type Hook = (input: object) => Promise<unknown>;

const collection = (config: Partial<CollectionConfig> & { slug: string }): CollectionConfig => ({
  fields: [],
  ...config,
});

const page = collection({
  slug: 'generic-page',
  admin: { useAsTitle: 'title' },
  versions: { drafts: { autosave: { interval: 300 } } },
});
const places = collection({
  slug: 'camp-map-annotations',
  admin: { useAsTitle: 'title' },
  versions: { maxPerDoc: 100 },
});
const participants = collection({ slug: 'bill-participants', admin: { useAsTitle: 'fullName' } });
const pdfs = collection({ slug: 'bill-pdfs', upload: { mimeTypes: ['application/pdf'] } });
const users = collection({ slug: 'users', admin: { useAsTitle: 'fullName' } });
const exports = collection({ slug: 'exports', upload: { mimeTypes: ['text/csv'] } });
const settings = { slug: 'bill-settings', fields: [] } as GlobalConfig;
const featureFlags = { slug: 'app-feature-flags', fields: [] } as GlobalConfig;
const footer = {
  slug: 'footer',
  fields: [],
  versions: { drafts: { autosave: true } },
} as GlobalConfig;

const requestOf = (groupId?: number, more: object = {}): PayloadRequest =>
  ({
    user:
      groupId === undefined
        ? undefined
        : { id: 'u1', fullName: 'Lea Muster', nickname: 'Funke', groups: [{ id: groupId }] },
    payloadAPI: 'REST',
    query: {},
    context: {},
    headers: new Headers(),
    ...more,
  }) as unknown as PayloadRequest;

const editor = requestOf(541);

/** The request the admin panel sends on its own while an editor types. */
const autosaveOf = (more: object = {}): PayloadRequest =>
  requestOf(541, {
    query: { autosave: 'true', draft: 'true' },
    routeParams: { id: 'p1' },
    ...more,
  });

const runAll = async (hooks: unknown[] | undefined, input: object): Promise<void> => {
  for (const hook of hooks ?? []) await (hook as Hook)(input);
};

const save = (config: CollectionConfig, input: object): Promise<void> =>
  runAll(config.hooks?.afterChange, {
    collection: config,
    operation: 'update',
    overrideAccess: false,
    req: editor,
    ...input,
  });

const operate = (config: CollectionConfig, input: object): Promise<void> =>
  runAll(config.hooks?.afterOperation, {
    args: {},
    collection: config,
    overrideAccess: false,
    req: editor,
    ...input,
  });

const switchFlags = (saved: object, previous: object): Promise<void> =>
  runAll(featureFlags.hooks?.afterChange, {
    data: saved,
    doc: saved,
    previousDoc: previous,
    global: featureFlags,
    overrideAccess: false,
    req: editor,
  });

/** What the audit log was given, written at once or waiting, without the id and the time. */
const entries = async (): Promise<Record<string, unknown>[]> => {
  await flushAuditEvents();
  return [
    ...create.mock.calls.map(([{ data }]: [{ data: Record<string, unknown> }]) => data),
    ...createMany.mock.calls.flatMap(([{ data }]: [{ data: Record<string, unknown>[] }]) => data),
  ].map((entry) =>
    Object.fromEntries(Object.entries(entry).filter(([key]) => !['id', 'createdAt'].includes(key))),
  );
};

/** The first entry, see `entries`. */
const first = async (): Promise<Record<string, unknown> | undefined> => {
  const all = await entries();
  return all[0];
};

beforeAll(async () => {
  await auditLogPlugin({
    collections: [page, places, participants, pdfs, users, exports],
    globals: [settings, footer, featureFlags],
  } as unknown as Config);
});

beforeEach(() => {
  jest.clearAllMocks();
  create.mockResolvedValue({});
  createMany.mockResolvedValue({ count: 1 });
  setInRedis.mockResolvedValue('OK');
  countInRedis.mockResolvedValue(1);
});

describe('saving in the admin panel', () => {
  const stored = { id: 'p1', title: 'Packliste', blocks: [{ a: 1, b: null }], hint: undefined };

  it('names who changed which fields, and never a value', async () => {
    await save(page, {
      data: { title: 'Neue Packliste', blocks: [{ b: '', a: 1 }], hint: '' },
      doc: { ...stored, title: 'Neue Packliste' },
      previousDoc: stored,
    });
    expect(await entries()).toEqual([
      {
        actorId: 'u1',
        actorName: 'Lea Muster v/o Funke',
        actorRoles: ['full-admin'],
        channel: 'admin',
        area: 'content',
        action: 'updated',
        outcome: 'done',
        entity: 'collections/generic-page',
        targetId: 'p1',
        targetName: 'Neue Packliste',
        details: { fields: ['title'] },
      },
    ]);
  });

  it('keeps the name of a person out of an entry about their bill', async () => {
    const bill = { id: 'b1', fullName: 'Kim Beispiel', note: 'x' };
    await save(participants, {
      data: { note: 'x' },
      doc: bill,
      previousDoc: { ...bill, note: '' },
    });
    expect(await first()).toMatchObject({ area: 'billing', targetId: 'b1' });
    expect(JSON.stringify(await entries())).not.toContain('Kim');
  });

  it.each([
    ['our own code', { overrideAccess: true }],
    ['the billing code', { req: requestOf(541, { context: { internal: true } }) }],
    ['a participant', { req: requestOf(1) }],
    ['a visitor', { req: requestOf() }],
  ])('leaves out %s', async (_who, input) => {
    await save(page, { data: { title: 'B' }, doc: stored, previousDoc: stored, ...input });
    expect(create).not.toHaveBeenCalled();
  });

  describe('with `autosave` in the address', () => {
    const draft = { data: { title: 'B', _status: 'draft' }, doc: stored, previousDoc: stored };

    it('leaves out the drafts the admin panel stores on its own', async () => {
      await save(page, { ...draft, req: autosaveOf() });
      await runAll(footer.hooks?.afterChange, {
        global: footer,
        data: { claim: 'x', _status: 'draft' },
        previousDoc: { claim: 'y', _status: 'draft' },
        overrideAccess: false,
        req: autosaveOf({ routeParams: { global: 'footer' } }),
      });
      expect(create).not.toHaveBeenCalled();
    });

    it.each<[string, CollectionConfig, object]>([
      ['an MCP client', page, { req: autosaveOf({ payloadAPI: 'MCP' }) }],
      ['a collection without drafts', places, {}],
      ['a publishing', page, { data: { title: 'B', _status: 'published' } }],
      ['an unpublishing', page, { req: autosaveOf({ query: { autosave: 'true' } }) }],
      ['a change of many documents', page, { req: autosaveOf({ routeParams: {} }) }],
      ['a new document', page, { operation: 'create' }],
      ['the trash', page, { data: { ...draft.data, deletedAt: '2027-07-24T10:00:00.000Z' } }],
      ['an older version', page, { req: autosaveOf({ context: { isRestoringVersion: true } }) }],
    ])('still records %s', async (_what, config, input) => {
      await save(config, { ...draft, req: autosaveOf(), ...input });
      expect(create).toHaveBeenCalledTimes(1);
    });
  });

  it('leaves out a save that changed nothing', async () => {
    await save(page, { data: { ...stored }, doc: stored, previousDoc: { ...stored } });
    expect(create).not.toHaveBeenCalled();
  });

  it('names the publishing of a page whose edits were stored as drafts before', async () => {
    const draft = { ...stored, _status: 'draft' };
    const published = { ...stored, _status: 'published', _locale: 'de' };
    await save(page, { data: published, doc: published, previousDoc: draft });
    expect(await first()).toMatchObject({ action: 'published', details: { fields: [] } });
  });

  it('says that an MCP key was used', async () => {
    await save(page, {
      operation: 'create',
      data: stored,
      doc: stored,
      previousDoc: {},
      req: requestOf(541, { payloadAPI: 'MCP' }),
    });
    expect(await first()).toMatchObject({ action: 'created', channel: 'mcp' });
  });

  describe('a place on the camp map', () => {
    const place = { id: 'm1', title: 'Hauptbühne', color: '1e88e5' };
    // what `rememberKeyAccessSettings` leaves for the tools that write through the local API
    const byKey = requestOf(541, {
      payloadAPI: 'local',
      context: { mcpKeyAccessSettings: { id: 'key-1' } },
    });

    it('is named, together with the key that changed it', async () => {
      await save(places, {
        data: { color: 'f64955' },
        doc: { ...place, color: 'f64955' },
        previousDoc: place,
        req: byKey,
      });
      expect(await first()).toMatchObject({
        action: 'updated',
        channel: 'mcp',
        targetName: 'Hauptbühne',
        details: { fields: ['color'], mcpKey: 'key-1' },
      });
    });

    it('says that it went to the trash and came back', async () => {
      const trashed = { ...place, deletedAt: '2027-07-24T10:00:00.000Z' };
      await save(places, { data: trashed, doc: trashed, previousDoc: place, req: byKey });
      const restored = { ...place, deletedAt: null };
      await save(places, { data: restored, doc: restored, previousDoc: trashed });
      const all = await entries();
      expect(all.map(({ action, channel }) => [action, channel])).toStrictEqual([
        ['trashed', 'mcp'],
        ['untrashed', 'admin'],
      ]);
    });

    it('says that an older version was restored', async () => {
      await save(places, {
        data: place,
        doc: place,
        previousDoc: { ...place, title: { de: 'Hauptbühne' } },
        req: requestOf(541, { context: { isRestoringVersion: true } }),
      });
      expect(await first()).toMatchObject({ action: 'version-restored', details: {} });
    });
  });

  it('lets the save go through when the log is not available', async () => {
    create.mockRejectedValue(new Error('no database'));
    await expect(
      save(page, { data: { title: 'B' }, doc: stored, previousDoc: stored }),
    ).resolves.toBeUndefined();
  });

  it('records a global', async () => {
    await runAll(settings.hooks?.afterChange, {
      global: settings,
      data: { iban: 'CH00' },
      previousDoc: { iban: 'CH11' },
      overrideAccess: false,
      req: editor,
    });
    expect(await first()).toMatchObject({
      area: 'billing',
      entity: 'globals/bill-settings',
      details: { fields: ['iban'] },
    });
  });
});

describe('switching a feature flag', () => {
  it('records each flag with who switched it, and whether on or off', async () => {
    await switchFlags(
      { forumEnabled: false, voiceCallsEnabled: true },
      { forumEnabled: true, voiceCallsEnabled: false },
    );
    expect(await entries()).toMatchObject([
      { action: 'switched-off', targetId: 'forumEnabled', actorName: 'Lea Muster v/o Funke' },
      { action: 'switched-on', targetId: 'voiceCallsEnabled' },
    ]);
  });

  it('records a flag nobody saved before, whose default was on', async () => {
    await switchFlags({ forumEnabled: false }, {});
    expect(await entries()).toMatchObject([{ action: 'switched-off', targetId: 'forumEnabled' }]);
  });

  it('says of a flag that hides something what the page says', async () => {
    await switchFlags({ hideHofAndQuartier: true }, { hideHofAndQuartier: false });
    expect(await entries()).toMatchObject([
      { action: 'switched-off', targetId: 'hideHofAndQuartier' },
    ]);
  });

  it('leaves out a save that switched nothing', async () => {
    await switchFlags({ forumEnabled: true }, {});
    expect(await entries()).toEqual([]);
  });

  it('does not wait for a log that never answers', async () => {
    jest.useFakeTimers();
    try {
      create.mockReturnValue(new Promise(() => {}));
      const saved = switchFlags({ forumEnabled: false }, {});
      await jest.advanceTimersByTimeAsync(2000);
      await expect(saved).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it('lets the switch go through when the log is not available', async () => {
    create.mockRejectedValue(new Error('down'));
    await expect(switchFlags({ forumEnabled: false }, {})).resolves.toBeUndefined();
  });
});

describe('deleting', () => {
  it('records one entry for a bulk deletion', async () => {
    await operate(page, { operation: 'delete', result: { docs: [{ id: 'a' }, { id: 'b' }] } });
    expect(await entries()).toHaveLength(1);
    expect(await first()).toMatchObject({
      action: 'deleted',
      details: { count: 2, ids: ['a', 'b'] },
    });
  });

  it('keeps the title of what is gone', async () => {
    await operate(page, { operation: 'deleteByID', result: { id: 'a', title: 'Packliste' } });
    expect(await first()).toMatchObject({ targetId: 'a', targetName: 'Packliste' });
  });
});

const openBill = (input: object = {}): Promise<void> =>
  operate(participants, { operation: 'findByID', result: { id: 'b1' }, ...input });

const listUsers = (input: object = {}): Promise<void> =>
  operate(users, {
    operation: 'find',
    args: { where: { fullName: { like: 'Kim' } }, page: 2, limit: 50, sort: 'fullName' },
    result: { docs: [{ id: 'u2' }, { id: 'u3' }], totalDocs: 4000 },
    ...input,
  });

describe('reading', () => {
  it('records an opened bill', async () => {
    await openBill();
    expect(await first()).toMatchObject({
      area: 'billing',
      action: 'opened',
      targetId: 'b1',
    });
  });

  it('records an opened document once an hour, and always when Redis is down', async () => {
    setInRedis.mockResolvedValue(null);
    await openBill();
    expect(await entries()).toEqual([]);
    setInRedis.mockRejectedValue(new Error('no Redis'));
    await openBill();
    expect(await entries()).toHaveLength(1);
  });

  it('records every list of people with how many it showed, of how many, and their ids', async () => {
    await listUsers();
    await listUsers();
    const [one, other] = await entries();
    expect(one).toEqual(other);
    expect(one).toMatchObject({
      action: 'listed',
      entity: 'collections/users',
      details: {
        count: 2,
        total: 4000,
        ids: ['u2', 'u3'],
        page: 2,
        limit: 50,
        sort: 'fullName',
        fields: ['fullName'],
        filter: { fullName: { like: expect.stringMatching(/^#[\da-f]{16}$/) as string } },
      },
    });
  });

  it('keeps what was searched for out of the log, and out of Redis', async () => {
    await operate(participants, {
      operation: 'find',
      args: { where: { and: [{ or: [{ fullName: { like: 'Kim' } }] }, { status: {} }] } },
      result: { docs: [{ id: 'b1' }, { id: 'b2' }] },
    });
    const all = await entries();
    expect(all[0]).toMatchObject({
      action: 'listed',
      details: { count: 2, ids: ['b1', 'b2'], fields: ['fullName', 'status'] },
    });
    expect(JSON.stringify([all, setInRedis.mock.calls])).not.toContain('Kim');
  });

  it('names at most 1000 of the people of a list, and counts them all', async () => {
    const documents = Array.from({ length: 1500 }, (_, index) => ({ id: `u${index}` }));
    await operate(users, { operation: 'find', result: { docs: documents, totalDocs: 1500 } });
    const [entry] = await entries();
    const details = entry?.['details'] as { count: number; ids: string[] };
    expect(details.count).toBe(1500);
    expect(details.ids).toHaveLength(1000);
  });

  it('records a read by somebody who cannot open the admin panel', async () => {
    await listUsers({ req: requestOf(4242) });
    expect(await first()).toMatchObject({ actorId: 'u1', action: 'listed' });
  });

  it('records the pages of an export as exported', async () => {
    await listUsers({ req: requestOf(541, { pathname: '/api/exports/download' }) });
    expect(await first()).toMatchObject({ action: 'exported', entity: 'collections/users' });
  });

  it('says where the request came from', async () => {
    const headers = new Headers({ 'x-forwarded-for': '203.0.113.7', 'user-agent': 'Firefox' });
    await listUsers({ req: requestOf(541, { headers }) });
    expect(await first()).toMatchObject({
      details: { origin: { network: '203.0.113.0/24', userAgent: 'Firefox' } },
    });
  });

  it('leaves out somebody opening their own account', async () => {
    await operate(users, { operation: 'findByID', result: { id: 'u1' } });
    expect(await entries()).toEqual([]);
  });

  it.each([
    ['our own code', { overrideAccess: true }],
    [
      'a page loaded ahead',
      { req: requestOf(541, { headers: new Headers({ 'next-router-prefetch': '1' }) }) },
    ],
    ['a document read along with another', { args: { currentDepth: 1 } }],
    [
      'a request over MCP, which is an entry of its own',
      { req: requestOf(541, { payloadAPI: 'MCP' }) },
    ],
  ])('leaves out %s', async (_what, input) => {
    await openBill(input);
    expect(await entries()).toEqual([]);
  });

  it('does not record that content was read', async () => {
    await operate(page, { operation: 'findByID', result: { id: 'p1' } });
    expect(await entries()).toEqual([]);
  });

  it('lets the read go through when the log is not available', async () => {
    createMany.mockRejectedValue(new Error('no database'));
    await expect(listUsers()).resolves.toBeUndefined();
    await expect(entries()).resolves.toBeDefined();
  });

  it('sends a bill PDF only once it is recorded', async () => {
    const { handlers } = pdfs.upload as { handlers: ((...input: unknown[]) => Promise<unknown>)[] };
    const open = (): Promise<unknown> | undefined => handlers[0]?.(editor, { doc: { id: 'f1' } });
    await expect(open()).resolves.toBeUndefined();
    expect(await first()).toMatchObject({ action: 'opened', targetId: 'f1' });
    create.mockRejectedValue(new Error('no database'));
    await expect(open()).resolves.toMatchObject({ status: 503 });
  });

  it('sends any other file of a person whether or not its entry is written', async () => {
    const { handlers } = exports.upload as {
      handlers: ((...input: unknown[]) => Promise<unknown>)[];
    };
    createMany.mockRejectedValue(new Error('no database'));
    await expect(handlers[0]?.(editor, { doc: { id: 'x1' } })).resolves.toBeUndefined();
    expect(await first()).toMatchObject({
      action: 'opened',
      entity: 'collections/exports',
      targetId: 'x1',
    });
  });
});

const refuse = (status: number): Promise<void> =>
  runAll(users.hooks?.afterError, {
    collection: users,
    error: Object.assign(new Error('Forbidden'), { status }),
    req: requestOf(4242, { method: 'GET', routeParams: { id: 'u9' } }),
  });

describe('refusing', () => {
  it('records whom the rules refused what', async () => {
    await refuse(403);
    expect(await entries()).toEqual([
      expect.objectContaining({
        actorId: 'u1',
        action: 'opened',
        outcome: 'denied',
        entity: 'collections/users',
        targetId: 'u9',
        details: { error: 'FORBIDDEN', attempts: 1 },
      }),
    ]);
  });

  it('writes the first, the tenth and the hundredth refusal within the hour, not the others', async () => {
    for (const count of [1, 2, 9, 10, 11, 100]) {
      countInRedis.mockResolvedValueOnce(count);
      await refuse(401);
    }
    const all = await entries();
    const attempts = all.map((entry) => (entry['details'] as { attempts: number }).attempts);
    expect(attempts).toEqual([1, 10, 100]);
  });

  it('leaves out errors that are no refusal', async () => {
    await refuse(500);
    await refuse(404);
    expect(await entries()).toEqual([]);
  });

  it('is not attached to content', () => {
    expect(page.hooks?.afterError ?? []).toEqual([]);
  });
});
