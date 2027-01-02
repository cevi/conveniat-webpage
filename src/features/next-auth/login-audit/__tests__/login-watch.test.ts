import type { WatchedLogin } from '@/features/next-auth/login-audit/login-watch';
import { recordLogin } from '@/features/next-auth/login-audit/login-watch';
import type { Payload } from 'payload';

const FULL_ADMIN_GROUP = 541;
const WEB_CORE_GROUP = 105;
const MATERIAL_GROUP = 230;
/** a group a full admin gave a single collection */
const GIVEN_ENTRY_GROUP = 377;

const mockEnvironment = {
  APP_HOST_URL: 'https://conveniat27.example',
  PAYLOAD_SECRET: 'a-secret-for-tests',
  CEVIDB_GROUP_FULL_ADMIN: [FULL_ADMIN_GROUP],
  CEVIDB_GROUP_WEB_CORE_TEAM: [WEB_CORE_GROUP],
  CEVIDB_GROUP_TRANSLATION_TEAM: [],
  CEVIDB_GROUP_PROGRAM_TEAM: [],
  BILLING_ADMIN_GROUP_ID: [],
  CEVIDB_GROUP_MATERIAL_TEAM: [MATERIAL_GROUP],
  CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  CEVIDB_GROUP_REGION_MANAGERS: [],
  CEVIDB_GROUP_EMERGENCY_CENTER: [],
  CEVIDB_GROUP_SAFETY_TEAM: [],
  CEVIDB_GROUP_LVZ: [],
  CEVIDB_GROUP_HELPER_POOL: [],
  CEVIDB_GROUP_INTERNATIONAL_TEAM: [],
  CEVIDB_GROUP_LOGISTICS_TEAM: [],
};

jest.mock('@/config/environment-variables', () => ({
  get environmentVariables(): unknown {
    return mockEnvironment;
  },
}));
jest.mock('@payload-config', () => ({}), { virtual: true });
jest.mock('server-only', () => ({}));
jest.mock('@/features/payload-cms/payload-cms/access-rules/access-grants', () => ({
  getGroupIdsGivenRole: (): number[] => [],
  getGroupIdsGivenEntries: (): number[] => [GIVEN_ENTRY_GROUP],
}));

interface StoredEvent {
  id: string;
  targetId?: string | null;
  createdAt: Date;
  actorId: string | null;
  area: string;
  action: string;
  details: unknown;
}

const mockEvents: StoredEvent[] = [];
const mockAuditCreate = jest.fn((input: { data: Omit<StoredEvent, 'id' | 'createdAt'> }) => {
  const event = {
    ...input.data,
    id: `0190a1b2-c3d4-7e5f-8a9b-${String(mockEvents.length).padStart(12, '0')}`,
    createdAt: new Date(),
  };
  mockEvents.push(event);
  return Promise.resolve(event);
});
interface AuditQuery {
  where: { actorId: string; action: string | { in: string[] } };
}
const matching = ({ where }: AuditQuery): StoredEvent[] =>
  mockEvents
    .filter(
      (event) =>
        event.actorId === where.actorId &&
        (typeof where.action === 'string'
          ? event.action === where.action
          : where.action.in.includes(event.action)),
    )
    .toReversed();
const mockAuditFind = jest.fn((query: AuditQuery): Promise<StoredEvent[]> =>
  Promise.resolve(matching(query)),
);
const mockAddress = jest.fn<Promise<unknown>, [unknown]>(() => Promise.resolve({}));
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: {
      create: (input: never): unknown => mockAuditCreate(input),
      findMany: (query: never): unknown => mockAuditFind(query),
      findFirst: (query: AuditQuery): unknown => Promise.resolve(matching(query)[0] ?? null),
    },
    auditAddress: { createMany: (input: never): unknown => mockAddress(input) },
  },
}));

const mockCounters = new Map<string, number>();
let mockRedisFails = false;
jest.mock('@/lib/db/redis', () => ({
  redis: {
    multi: (): unknown => {
      const keys: string[] = [];
      const chain = {
        incr: (key: string): unknown => {
          keys.push(key);
          return chain;
        },
        expire: (): unknown => chain,
        exec: (): Promise<[null, number][]> => {
          if (mockRedisFails) return Promise.reject(new Error('Redis is away'));
          return Promise.resolve(
            keys.flatMap((key) => {
              const count = (mockCounters.get(key) ?? 0) + 1;
              mockCounters.set(key, count);
              return [
                [null, count],
                [null, 1],
              ];
            }),
          );
        },
      };
      return chain;
    },
  },
}));

/** The people with a device that takes pushes. */
const mockWithDevice = new Set<string>();
const mockPush = jest.fn((push: { recipientUserIds: string[] }) =>
  Promise.resolve({
    deliveries: 1,
    people: push.recipientUserIds.filter((id) => mockWithDevice.has(id)).length,
  }),
);
const mockBlocked = new Set<string>();
jest.mock('@/lib/push/find-blocked-user-ids', () => ({
  findBlockedUserIds: (): unknown => Promise.resolve(mockBlocked),
}));
jest.mock('@/lib/push/push-queue', () => ({
  enqueuePushNotification: (push: never): unknown => mockPush(push),
}));

const mockMail = jest.fn<Promise<{ success: boolean; outgoingEmailId: string }>, unknown[]>(() =>
  Promise.resolve({ success: true, outgoingEmailId: 'mail' }),
);
jest.mock('@/features/payload-cms/payload-cms/utils/send-tracked-email', () => ({
  sendTrackedEmail: (...input: unknown[]): unknown => mockMail(...input),
}));

const FULL_ADMINS = ['admin-1', 'admin-2'];
let mockStoredMail: { html?: string; text?: string } = {};
const mockUpdate = jest.fn<Promise<unknown>, unknown[]>(() => Promise.resolve({}));

const payload = {
  find: jest.fn(({ where }: { where: { id: { not_equals: string } } }) =>
    Promise.resolve({
      docs: FULL_ADMINS.filter((id) => id !== where.id.not_equals).map((id) => ({ id })),
    }),
  ),
  findByID: jest.fn(({ collection, id }: { collection: string; id: string }) =>
    Promise.resolve(
      collection === 'outgoing-emails' ? mockStoredMail : { id, email: `${id}@example.ch` },
    ),
  ),
  update: (...input: unknown[]): unknown => mockUpdate(...input),
} as unknown as Payload;

const FIREFOX_WINDOWS = { browser: 'Firefox', os: 'Windows', country: 'CH', ip: '195.176.1.1' };
/** what the audit log keeps of it: the network, not the address */
const STORED_FIREFOX_WINDOWS = {
  browser: 'Firefox',
  os: 'Windows',
  country: 'CH',
  network: '195.176.1.0/24',
};

/** 14:00 in Zurich, a weekday afternoon. */
const AFTERNOON = new Date('2026-12-30T13:00:00Z');

const loginOf = (overrides: Partial<WatchedLogin> = {}): WatchedLogin => ({
  userId: 'editor-1',
  userName: 'Pia Muster',
  roles: ['web-core-team'],
  groupIds: [WEB_CORE_GROUP],
  isAdminPanelLogin: true,
  sessionId: 'session-1',
  origin: FIREFOX_WINDOWS,
  at: AFTERNOON,
  locale: 'de',
  ...overrides,
});

const loginEvents = (): StoredEvent[] => mockEvents.filter((event) => event.action === 'login');

const pushedTo = (): string[] => mockPush.mock.calls.flatMap(([push]) => push.recipientUserIds);

const mailedTo = (): unknown[] =>
  mockMail.mock.calls.map(([, options]) => (options as { to: string }).to);

beforeEach(() => {
  mockEvents.length = 0;
  mockCounters.clear();
  mockWithDevice.clear();
  mockBlocked.clear();
  mockRedisFails = false;
  jest.clearAllMocks();
});

describe('recordLogin', () => {
  it('records the first login of somebody watched without telling anybody', async () => {
    await recordLogin(payload, loginOf());

    expect(loginEvents()).toHaveLength(1);
    expect(loginEvents()[0]?.details).toEqual({
      login: { ...STORED_FIREFOX_WINDOWS, isNew: false },
    });
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockMail).not.toHaveBeenCalled();
  });

  it('stays silent for repeated logins from the same browser in the same country', async () => {
    await recordLogin(payload, loginOf());
    for (let day = 1; day <= 5; day += 1) {
      await recordLogin(
        payload,
        loginOf({
          sessionId: `session-${day}`,
          origin: { ...FIREFOX_WINDOWS, ip: `81.62.0.${day}` },
          at: new Date(AFTERNOON.getTime() + day * 24 * 60 * 60 * 1000),
        }),
      );
    }

    expect(loginEvents()).toHaveLength(6);
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockMail).not.toHaveBeenCalled();
  });

  it('tells the person by push of a new browser, and not the full admins by day in Switzerland', async () => {
    mockWithDevice.add('editor-1');
    await recordLogin(payload, loginOf());
    await recordLogin(
      payload,
      loginOf({ sessionId: 'session-2', origin: { ...FIREFOX_WINDOWS, browser: 'Chrome' } }),
    );

    expect(loginEvents()[1]?.details).toMatchObject({ login: { isNew: true } });
    expect(pushedTo()).toEqual(['editor-1']);
    expect(mockPush.mock.calls[0]?.[0]).toMatchObject({
      kind: 'SYSTEM',
      offSwitch: 'none',
      title: 'Neue Anmeldung bei conveniat27.example',
      body: '30.12. um 14:00 · Schweiz · Chrome auf Windows. Warst du das nicht? Tippe hier.',
      url: expect.stringMatching(/^\/login\/report\?t=/) as unknown,
    });
    expect(mockMail).not.toHaveBeenCalled();
  });

  it('counts a login without a country as the same place as an earlier one with a country', async () => {
    await recordLogin(payload, loginOf());
    await recordLogin(
      payload,
      loginOf({ sessionId: 'session-2', origin: { browser: 'Firefox', os: 'Windows' } }),
    );

    expect(loginEvents()[1]?.details).toMatchObject({ login: { isNew: false } });
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockMail).not.toHaveBeenCalled();
  });

  it('tells somebody whose last login is older than 90 days, even from the same browser', async () => {
    await recordLogin(payload, loginOf());
    for (const event of mockEvents) {
      event.createdAt = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000);
    }
    await recordLogin(payload, loginOf({ sessionId: 'session-2' }));

    expect(loginEvents()[1]?.details).toMatchObject({ login: { isNew: true } });
    expect(mailedTo()).toEqual(['editor-1@example.ch']);
  });

  it('mails the person when none of their devices takes pushes', async () => {
    await recordLogin(payload, loginOf());
    await recordLogin(
      payload,
      loginOf({ sessionId: 'session-2', origin: { ...FIREFOX_WINDOWS, os: 'Linux' } }),
    );

    expect(mailedTo()).toEqual(['editor-1@example.ch']);
    const [, mail] = mockMail.mock.calls[0] ?? [];
    expect((mail as { text: string }).text).toContain(
      'https://conveniat27.example/login/report?t=',
    );
  });

  it('shows the IP address in the mail, keeps it apart, and the network and user agent in the audit log', async () => {
    const userAgent = 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0';
    await recordLogin(payload, loginOf());
    await recordLogin(
      payload,
      loginOf({
        sessionId: 'session-2',
        origin: { ...FIREFOX_WINDOWS, os: 'Linux', ip: '85.214.132.117', userAgent },
      }),
    );

    const [, mail] = mockMail.mock.calls[0] ?? [];
    expect((mail as { text: string }).text).toContain('IP-Adresse: 85.214.132.117');
    expect(mockAuditCreate).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        details: {
          login: expect.objectContaining({ userAgent, network: '85.214.132.0/24' }) as unknown,
        },
      }) as unknown,
    });
    expect(JSON.stringify(mockAuditCreate.mock.calls)).not.toContain('85.214.132.117');
    expect(mockAddress).toHaveBeenLastCalledWith({
      data: [{ auditEventId: expect.any(String) as unknown, ip: '85.214.132.117' }],
    });
  });

  it('keeps only the network in the stored copy of the mail', async () => {
    mockStoredMail = {
      text: 'IP-Adresse: 85.214.132.117',
      html: '<p>IP-Adresse: 85.214.132.117</p>',
    };
    await recordLogin(payload, loginOf());
    await recordLogin(
      payload,
      loginOf({
        sessionId: 'session-2',
        origin: { ...FIREFOX_WINDOWS, ip: '85.214.132.117', os: 'Linux' },
      }),
    );

    expect(mockUpdate).toHaveBeenCalledWith({
      collection: 'outgoing-emails',
      id: 'mail',
      data: {
        text: 'IP-Adresse: 85.214.132.0/24',
        html: '<p>IP-Adresse: 85.214.132.0/24</p>',
      },
    });
  });

  it('tells the person and the full admins of a login from abroad', async () => {
    mockWithDevice.add('editor-1').add('admin-1');
    await recordLogin(payload, loginOf());
    await recordLogin(
      payload,
      loginOf({ sessionId: 'session-2', origin: { ...FIREFOX_WINDOWS, country: 'DE' } }),
    );

    expect(pushedTo()).toEqual(['editor-1', 'admin-1', 'admin-2']);
    expect(mockPush.mock.calls[1]?.[0]).toMatchObject({
      title: 'Anmeldung aus dem Ausland',
      url: '/admin/audit-log?target=session-2',
    });
    // admin-2 has no device that takes pushes
    expect(mailedTo()).toEqual(['admin-2@example.ch']);
  });

  it('tells a blocked full admin nothing, neither by push nor by mail', async () => {
    mockWithDevice.add('editor-1').add('admin-1');
    mockBlocked.add('admin-2');
    await recordLogin(payload, loginOf());
    await recordLogin(
      payload,
      loginOf({ sessionId: 'session-2', origin: { ...FIREFOX_WINDOWS, country: 'DE' } }),
    );

    expect(pushedTo()).toEqual(['editor-1', 'admin-1']);
    expect(mailedTo()).toEqual([]);
  });

  it('tells the full admins of a login at night from a new device', async () => {
    await recordLogin(payload, loginOf());
    await recordLogin(
      payload,
      loginOf({
        sessionId: 'session-2',
        origin: { ...FIREFOX_WINDOWS, browser: 'Safari', os: 'iOS' },
        at: new Date('2026-12-30T22:30:00Z'), // 23:30 in Zurich
      }),
    );

    expect(pushedTo()).toEqual(['editor-1', 'admin-1', 'admin-2']);
    expect(mockPush.mock.calls[1]?.[0]).toMatchObject({ title: 'Anmeldung in der Nacht' });
  });

  it('leaves a full admin who logs in out of the copy for the full admins', async () => {
    await recordLogin(payload, loginOf({ userId: 'admin-1', roles: ['full-admin'] }));
    await recordLogin(
      payload,
      loginOf({
        userId: 'admin-1',
        roles: ['full-admin'],
        sessionId: 'session-2',
        origin: { ...FIREFOX_WINDOWS, country: 'FR' },
      }),
    );

    expect(pushedTo()).toEqual(['admin-1', 'admin-2']);
  });

  it.each([
    ['the material team', MATERIAL_GROUP],
    ['a group given a single collection', GIVEN_ENTRY_GROUP],
  ])('watches %s, who may open the admin panel too', async (_name, groupId) => {
    mockWithDevice.add('editor-1');
    await recordLogin(payload, loginOf({ roles: [], groupIds: [groupId] }));
    await recordLogin(
      payload,
      loginOf({
        roles: [],
        groupIds: [groupId],
        sessionId: 'session-2',
        origin: { ...FIREFOX_WINDOWS, browser: 'Chrome' },
      }),
    );

    expect(pushedTo()).toEqual(['editor-1']);
  });

  it('records the logins of an admin in the app and never tells anybody', async () => {
    mockWithDevice.add('editor-1');
    await recordLogin(payload, loginOf({ isAdminPanelLogin: false }));
    await recordLogin(
      payload,
      loginOf({
        isAdminPanelLogin: false,
        sessionId: 'session-2',
        origin: { ...FIREFOX_WINDOWS, country: 'DE' },
      }),
    );

    expect(loginEvents()).toHaveLength(2);
    expect(loginEvents()[1]?.details).toEqual({
      login: { ...STORED_FIREFOX_WINDOWS, country: 'DE' },
    });
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockMail).not.toHaveBeenCalled();
  });

  it('does not count the device of a reported login as seen', async () => {
    await recordLogin(payload, loginOf());
    const intruder = { ...FIREFOX_WINDOWS, browser: 'Chrome', country: 'DE' };
    await recordLogin(payload, loginOf({ sessionId: 'stolen', origin: intruder }));
    mockEvents.push({
      id: 'report',
      createdAt: new Date(),
      actorId: 'editor-1',
      targetId: 'stolen',
      area: 'login',
      action: 'login-reported',
      details: {},
    });
    mockMail.mockClear();
    await recordLogin(payload, loginOf({ sessionId: 'stolen-again', origin: intruder }));

    expect(loginEvents()[2]?.details).toMatchObject({ login: { isNew: true } });
    expect(mailedTo()).toContain('editor-1@example.ch');
  });

  it('counts only watched logins as seen, not logins in the app', async () => {
    await recordLogin(payload, loginOf());
    await recordLogin(
      payload,
      loginOf({
        isAdminPanelLogin: false,
        sessionId: 'session-2',
        origin: { ...FIREFOX_WINDOWS, browser: 'Chrome' },
      }),
    );
    await recordLogin(
      payload,
      loginOf({ sessionId: 'session-3', origin: { ...FIREFOX_WINDOWS, browser: 'Chrome' } }),
    );

    expect(loginEvents()[2]?.details).toMatchObject({ login: { isNew: true } });
    expect(mailedTo()).toEqual(['editor-1@example.ch']);
  });

  it('records the logins of somebody who may not open the admin panel and never tells anybody', async () => {
    await recordLogin(payload, loginOf({ roles: [], groupIds: [] }));
    await recordLogin(
      payload,
      loginOf({
        roles: [],
        groupIds: [],
        sessionId: 'session-2',
        origin: { ...FIREFOX_WINDOWS, country: 'DE' },
      }),
    );

    expect(loginEvents()).toHaveLength(2);
    expect(loginEvents()[1]?.details).toEqual({
      login: { ...STORED_FIREFOX_WINDOWS, country: 'DE' },
    });
    expect(mockAuditFind).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('tells a person at most three times a day', async () => {
    mockWithDevice.add('editor-1');
    await recordLogin(payload, loginOf());
    for (const [index, browser] of ['Chrome', 'Edge', 'Opera', 'Safari', 'other'].entries()) {
      await recordLogin(
        payload,
        loginOf({ sessionId: `session-${index}`, origin: { ...FIREFOX_WINDOWS, browser } }),
      );
    }

    expect(
      loginEvents().filter((event) => JSON.stringify(event.details).includes('"isNew":true')),
    ).toHaveLength(5);
    expect(pushedTo()).toEqual(['editor-1', 'editor-1', 'editor-1']);
  });

  it('sends nothing when Redis cannot count the notifications', async () => {
    await recordLogin(payload, loginOf());
    mockRedisFails = true;
    await recordLogin(
      payload,
      loginOf({ sessionId: 'session-2', origin: { ...FIREFOX_WINDOWS, country: 'DE' } }),
    );

    expect(loginEvents()).toHaveLength(2);
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockMail).not.toHaveBeenCalled();
  });

  it('never throws, whatever fails', async () => {
    mockAuditFind.mockRejectedValueOnce(new Error('Postgres is away'));
    await expect(recordLogin(payload, loginOf())).resolves.toBeUndefined();

    await recordLogin(payload, loginOf());
    mockPush.mockRejectedValueOnce(new Error('push service is away'));
    await expect(
      recordLogin(
        payload,
        loginOf({ sessionId: 'session-2', origin: { ...FIREFOX_WINDOWS, browser: 'Chrome' } }),
      ),
    ).resolves.toBeUndefined();
  });
});
