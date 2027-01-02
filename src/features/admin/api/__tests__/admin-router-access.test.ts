import type { Context } from '@/trpc/init';
import { createCallerFactory } from '@/trpc/init';

jest.mock('@payload-config', () => ({}), { virtual: true });

jest.mock('payload', () => ({ getPayload: jest.fn() }));
jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
const mockAuditCreate = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    auditEvent: { create: (...parameters: unknown[]): unknown => mockAuditCreate(...parameters) },
  },
}));
jest.mock('@/lib/presigned-urls', () => ({
  createPresignedDownloadUrl: (key: string): Promise<string> => Promise.resolve(`signed:${key}`),
}));
const mockPublish = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
jest.mock('@/lib/db/chat-pubsub', () => ({
  chatPubSub: { publish: (...arguments_: unknown[]): unknown => mockPublish(...arguments_) },
}));
jest.mock('@/lib/db/redis', () => ({
  // every rate limit counter at its first call
  redis: { eval: (): Promise<number> => Promise.resolve(1) },
}));
jest.mock('@/lib/s3', () => ({ S3_BUCKET_NAME: 'bucket', s3ClientPublic: {} }));
const mockSendNotification = jest.fn<Promise<unknown>, unknown[]>(() => Promise.resolve({}));
jest.mock('@/lib/push/send-notification', () => ({
  sendNotification: (...arguments_: unknown[]): unknown => mockSendNotification(...arguments_),
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [541],
    CEVIDB_GROUP_WEB_CORE_TEAM: [542],
    CEVIDB_GROUP_TRANSLATION_TEAM: [543],
    CEVIDB_GROUP_PROGRAM_TEAM: [544],
    CEVIDB_GROUP_EMERGENCY_CENTER: [545],
    BILLING_ADMIN_GROUP_ID: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_LVZ: [546],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_SAFETY_TEAM: [547],
    CEVIDB_GROUP_INTERNATIONAL_TEAM: [],
    CEVIDB_GROUP_LOGISTICS_TEAM: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
  },
}));

// `superjson` ships untranspiled ESM and is only the wire transformer; a direct caller never
// serializes anything, so a stub keeps this suite out of the ESM transform allowlist.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

import { adminRouter } from '@/features/admin/api/admin-router';
import { getPayload } from 'payload';

const ALERT_CHAT_ID = '0190a5b2-0000-7000-8000-000000000002';
const PRIVATE_CHAT_ID = '0190a5b2-0000-7000-8000-000000000003';
const GROUP_CHAT_ID = '0190a5b2-0000-7000-8000-000000000004';
const FORUM_TOPIC_ID = '0190a5b2-0000-7000-8000-000000000005';

const CHAT_TYPES: Record<string, string> = {
  [ALERT_CHAT_ID]: 'EMERGENCY',
  [PRIVATE_CHAT_ID]: 'ONE_TO_ONE',
  [GROUP_CHAT_ID]: 'GROUP',
  [FORUM_TOPIC_ID]: 'FORUM',
};

const mockChatFindMany = jest.fn();
const mockChatCount = jest.fn();
const mockMessageFindMany = jest.fn();
const mockMessageFindFirst = jest.fn();
const mockPhoneNumberFindUnique = jest.fn();
const mockMessageCreate = jest.fn();
const mockChatUpdate = jest.fn();
/** Closing and reopening, which change a chat only from the other status. */
const mockChatUpdateMany = jest.fn<Promise<{ count: number }>, unknown[]>();
interface Member {
  userId: string;
  hasDeleted: boolean;
  mutedAt: Date | null;
  user?: { name: string };
}
/** An answer the Einsatzzentrale sent before, and the images in use. */
let storedAnswer: { uuid: string; chatId: string; senderId: string; createdAt: Date } | null = null;
let usedImages: string[] = [];
let alertStatus = 'OPEN';
let failCommit = false;
/** The members of every chat. */
let members: Member[] = [];
const prisma = {
  $transaction: async <T>(callback: (tx: unknown) => Promise<T>): Promise<T> => {
    const result = await callback(prisma);
    if (failCommit) throw new Error('Transaction already closed');
    return result;
  },
  $executeRaw: (): Promise<number> => Promise.resolve(1),
  messageContent: {
    findFirst: ({ where }: { where: { payload: { equals: string } } }): Promise<unknown> =>
      Promise.resolve(usedImages.includes(where.payload.equals) ? { uuid: 'content-1' } : null),
  },
  chat: {
    findUniqueOrThrow: jest.fn(() =>
      Promise.resolve({
        type: 'EMERGENCY',
        name: '',
        status: alertStatus,
        archivedAt: null,
        chatMemberships: members.map(({ userId }) => ({ userId })),
      }),
    ),
    findMany: mockChatFindMany,
    count: mockChatCount,
    update: mockChatUpdate,
    updateMany: mockChatUpdateMany,
    findUnique: jest.fn(({ where }: { where: { uuid: string } }) => {
      const type = CHAT_TYPES[where.uuid];
      return Promise.resolve(
        type === undefined
          ? null
          : { type, name: '', capabilities: [], chatMemberships: members.map((m) => ({ ...m })) },
      );
    }),
  },
  chatMembership: {
    findMany: (): Promise<unknown[]> => Promise.resolve(members.map(({ userId }) => ({ userId }))),
    createMany: ({ data }: { data: { userId: string } }): Promise<{ count: number }> => {
      if (members.some(({ userId }) => userId === data.userId))
        return Promise.resolve({ count: 0 });
      members.push({ userId: data.userId, hasDeleted: false, mutedAt: null });
      return Promise.resolve({ count: 1 });
    },
    updateManyAndReturn: ({
      where,
    }: {
      where: { OR?: ({ userId: string } | { mutedAt: null })[] };
    }): Promise<{ userId: string }[]> => {
      const returned = members.filter(
        (m) =>
          m.hasDeleted &&
          (where.OR === undefined ||
            where.OR.some((condition) =>
              'userId' in condition ? condition.userId === m.userId : m.mutedAt === null,
            )),
      );
      for (const member of returned) member.hasDeleted = false;
      return Promise.resolve(returned.map(({ userId }) => ({ userId })));
    },
  },
  messageEvent: { createMany: jest.fn().mockResolvedValue({}) },
  user: {
    upsert: (): Promise<unknown> => Promise.resolve({ locale: 'fr' }),
    findUnique: jest
      .fn()
      .mockResolvedValue({ hofIds: ['hof-1'], avpHofIds: ['hof-1'], funktionIds: ['funktion-1'] }),
  },
  emergencyPhoneNumber: { findUnique: mockPhoneNumberFindUnique },
  message: {
    findFirst: mockMessageFindFirst,
    findUnique: ({ where }: { where: { uuid: string } }): Promise<unknown> =>
      Promise.resolve(
        storedAnswer?.uuid === where.uuid ? { ...storedAnswer, contentVersions: [] } : null,
      ),
    findMany: mockMessageFindMany,
    create: mockMessageCreate,
    groupBy: jest.fn().mockResolvedValue([]),
  },
};

const createCaller = createCallerFactory(adminRouter);

const callerAs = (user: unknown): ReturnType<typeof createCaller> =>
  createCaller({ user, prisma, locale: 'de' } as unknown as Context);

/** No session at all. */
const signedOut = undefined as unknown;

/** A camp participant: signed in through Cevi.DB, in no admin group. */
const participant = { uuid: 'participant-1', group_ids: [] };

/** The translation team reaches the admin panel, but not the chat management. */
const translationTeam = { uuid: 'translator-1', group_ids: [543] };

const webCoreTeam = { uuid: 'web-1', group_ids: [542] };

/** The Einsatzzentrale, which handles the alerts. */
const emergencyCenter = { uuid: 'emergency-1', name: 'Dora Dienst', group_ids: [545] };

/** The two teams that read the alerts and leave them to the Einsatzzentrale. */
const lvz = { uuid: 'lvz-1', group_ids: [546] };
const safetyTeam = { uuid: 'safety-1', group_ids: [547] };

const fullAdmin = { uuid: 'admin-1', name: 'Carla Admin', group_ids: [541] };

const listedChat = (uuid: string, type: string, member: string): object => ({
  uuid,
  type,
  name: '',
  chatMemberships: [{ userId: member, user: { name: member, uuid: member } }],
});

const storedMessage = (more: object): object => ({
  uuid: 'message-1',
  createdAt: new Date(0),
  deletedAt: null,
  contentVersions: [{ payload: { text: 'Hoi' } }],
  sender: { uuid: 'participant-1', name: 'Anna Muster' },
  ...more,
});

const forbidden = { code: 'FORBIDDEN' };

describe('reading the emergency alerts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChatFindMany.mockResolvedValue([]);
    mockMessageFindMany.mockResolvedValue([]);
  });

  it('is refused to anyone signed out', async () => {
    await expect(callerAs(signedOut).listAlertChats()).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(mockChatFindMany).not.toHaveBeenCalled();
  });

  it.each([
    ['a participant', participant],
    ['the translation team', translationTeam],
    ['the web core team', webCoreTeam],
    ['a full admin outside the teams on duty', fullAdmin],
  ])('is refused to %s', async (_, user) => {
    await expect(callerAs(user).listAlertChats()).rejects.toMatchObject(forbidden);
    await expect(callerAs(user).getChatMessages({ chatId: ALERT_CHAT_ID })).rejects.toMatchObject(
      forbidden,
    );
    expect(mockChatFindMany).not.toHaveBeenCalled();
    expect(mockMessageFindMany).not.toHaveBeenCalled();
  });

  it.each([
    ['the Einsatzzentrale', emergencyCenter],
    ['the LVZ', lvz],
    ['the Ressort Sicherheit', safetyTeam],
  ])('is open to %s, and shows no other chat', async (_, user) => {
    const caller = callerAs(user);
    await expect(caller.listAlertChats({ includeId: PRIVATE_CHAT_ID })).resolves.toEqual([]);
    const [{ where }] = mockChatFindMany.mock.calls[0] as [{ where: { OR: unknown[] } }];
    expect(where.OR).toEqual([
      { AND: [{ type: 'EMERGENCY' }] },
      { uuid: PRIVATE_CHAT_ID, type: 'EMERGENCY' },
    ]);

    await expect(caller.getChatMessages({ chatId: ALERT_CHAT_ID })).resolves.toMatchObject({
      messages: [],
    });
    for (const chatId of [PRIVATE_CHAT_ID, GROUP_CHAT_ID]) {
      await expect(caller.getChatMessages({ chatId })).rejects.toMatchObject(forbidden);
    }
  });

  it('says when a message was edited, so what depends on its text is read again', async () => {
    const editedAt = new Date('2027-07-27T10:05:00Z');
    mockMessageFindMany.mockResolvedValue([
      {
        uuid: 'message-1',
        type: 'TEXT_MSG',
        senderId: 'lea',
        createdAt: new Date('2027-07-27T10:00:00Z'),
        editedAt,
        deletedAt: null,
        contentVersions: [{ payload: { text: 'Zwei Kinder sind gestürzt.' } }],
        messageEvents: [],
      },
    ]);

    await expect(
      callerAs(emergencyCenter).getChatMessages({ chatId: ALERT_CHAT_ID }),
    ).resolves.toMatchObject({ messages: [{ id: 'message-1', editedAt }] });
  });

  it('still answers a page that was opened before the last release', async () => {
    await expect(
      callerAs(emergencyCenter).listSupportChats({ type: 'EMERGENCY' } as object),
    ).resolves.toEqual([]);
  });
});

describe('who raised an alert', () => {
  const reporter = {
    name: 'Anna Muster v/o Mungo',
    hof: 'AVP, Cevi Uster',
    hoefe: [
      {
        id: 'hof-1',
        name: 'Cevi Uster',
        label: 'AVP, Cevi Uster',
        avps: [
          { userId: 'avp-1', fullName: 'Anna Keller', nickname: 'Fuchs', isInChat: true },
          { userId: 'avp-2', fullName: 'Beat Huber', nickname: null, isInChat: false },
        ],
      },
    ],
    funktion: 'Lagerleitung',
  };
  const avpOfHof = { avpHoefe: ['hof-1'], groups: [] };
  const directories: Record<string, unknown[]> = {
    users: [
      { id: 'avp-1', fullName: 'Anna Keller', nickname: 'Fuchs', ...avpOfHof },
      { id: 'avp-2', fullName: 'Beat Huber', ...avpOfHof },
      // whoever raised the alert is no one to add
      { id: 'participant-1', fullName: 'Anna Muster', nickname: 'Mungo', ...avpOfHof },
    ],
    hoefe: [{ id: 'hof-1', name: 'Cevi Uster' }],
    funktionen: [{ id: 'funktion-1', label: { de: 'Lagerleitung' }, groupName: '', order: 1 }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getPayload).mockResolvedValue({
      find: ({ collection }: { collection: string }) =>
        Promise.resolve({ docs: directories[collection] ?? [] }),
      findByID: () => Promise.resolve({ groupId: '990001' }),
    } as never);
    members = [{ userId: 'avp-1', hasDeleted: false, mutedAt: null }];
    mockPhoneNumberFindUnique.mockResolvedValue({ phoneNumber: '+41795550123' });
    mockMessageFindFirst.mockResolvedValue({
      contentVersions: [
        {
          payload: {
            system_msg_type: 'emergency_alert',
            userUuid: 'participant-1',
            userName: 'Anna Muster',
            userNickname: 'Mungo',
          },
        },
      ],
    });
  });
  afterEach(() => {
    members = [];
  });

  it.each([['the Einsatzzentrale', emergencyCenter]])(
    'comes with the number to call back on for %s',
    async (_, user) => {
      await expect(callerAs(user).getAlertReporter({ chatId: ALERT_CHAT_ID })).resolves.toEqual({
        ...reporter,
        phoneNumber: '+41795550123',
      });
      expect(mockPhoneNumberFindUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userUuid: 'participant-1' } }),
      );
    },
  );

  it.each([
    ['the LVZ', lvz],
    ['the Ressort Sicherheit', safetyTeam],
  ])('leaves the number out for %s, and does not even read it', async (_, user) => {
    await expect(callerAs(user).getAlertReporter({ chatId: ALERT_CHAT_ID })).resolves.toEqual(
      reporter,
    );
    expect(mockPhoneNumberFindUnique).not.toHaveBeenCalled();
  });

  it('is refused to everybody else, and for any other chat', async () => {
    for (const user of [participant, webCoreTeam, fullAdmin]) {
      await expect(
        callerAs(user).getAlertReporter({ chatId: ALERT_CHAT_ID }),
      ).rejects.toMatchObject(forbidden);
    }
    await expect(
      callerAs(emergencyCenter).getAlertReporter({ chatId: PRIVATE_CHAT_ID }),
    ).rejects.toMatchObject(forbidden);
    expect(mockPhoneNumberFindUnique).not.toHaveBeenCalled();
  });

  it('still has the number when the Höfe cannot be read', async () => {
    jest.mocked(getPayload).mockRejectedValue(new Error('no connection'));
    await expect(
      callerAs(emergencyCenter).getAlertReporter({ chatId: ALERT_CHAT_ID }),
    ).resolves.toEqual({
      ...reporter,
      hof: '',
      hoefe: [],
      funktion: '',
      phoneNumber: '+41795550123',
    });
  });
});

/** Everything that leaves a trace in the chat. */
const everyWrite = (user: unknown, chatId: string): Promise<unknown>[] => {
  const caller = callerAs(user);
  return [
    caller.postAdminMessage({ chatId, content: 'Hoi' }),
    caller.markChatAsRead({ chatId }),
    caller.closeChat({ chatId }),
    caller.reopenChat({ chatId }),
    caller.toggleChatCapability({ chatId, capability: 'THREADS', isEnabled: true }),
    caller.addMemberToChat({ chatId, userId: 'participant-1' }),
    caller.getAdminUploadUrl({ chatId, contentType: 'image/png', contentLength: 2048 }),
  ];
};

describe('handling an emergency alert', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChatUpdateMany.mockResolvedValue({ count: 1 });
    mockMessageCreate.mockResolvedValue({ uuid: 'message-1', createdAt: new Date(0) });
    mockChatUpdate.mockResolvedValue({});
  });

  it.each([
    ['the LVZ', lvz],
    ['the Ressort Sicherheit', safetyTeam],
    ['the web core team', webCoreTeam],
    ['a participant', participant],
  ])('is refused to %s, a read mark included', async (_, user) => {
    for (const write of everyWrite(user, ALERT_CHAT_ID)) {
      await expect(write).rejects.toMatchObject(forbidden);
    }
    await expect(callerAs(user).searchUsers({ search: 'Anna' })).rejects.toMatchObject(forbidden);
    await expect(callerAs(user).getHofList()).rejects.toMatchObject(forbidden);
    expect(mockMessageCreate).not.toHaveBeenCalled();
    expect(mockChatUpdate).not.toHaveBeenCalled();
    expect(mockChatUpdateMany).not.toHaveBeenCalled();
  });

  it('lets the Einsatzzentrale close an alert', async () => {
    await callerAs(emergencyCenter).closeChat({ chatId: ALERT_CHAT_ID });

    expect(mockChatUpdateMany).toHaveBeenCalledWith(
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- jest matcher is any
      expect.objectContaining({ data: expect.objectContaining({ status: 'CLOSED' }) }),
    );
    expect(mockMessageCreate).toHaveBeenCalledTimes(1);
  });

  it.each(['closeChat', 'reopenChat'] as const)(
    'says nothing in the chat when somebody else was first, on %s',
    async (change) => {
      mockChatUpdateMany.mockResolvedValue({ count: 0 });
      await callerAs(emergencyCenter)[change]({ chatId: ALERT_CHAT_ID });

      expect(mockMessageCreate).not.toHaveBeenCalled();
      expect(mockPublish).not.toHaveBeenCalled();
    },
  );

  it('announces nothing when a change is rolled back', async () => {
    jest.mocked(getPayload).mockResolvedValue({
      findByID: () => Promise.resolve({ fullName: 'Beat Beispiel' }),
    } as never);
    const dora = callerAs(emergencyCenter);
    failCommit = true;
    try {
      for (const change of [
        dora.closeChat({ chatId: ALERT_CHAT_ID }),
        dora.reopenChat({ chatId: ALERT_CHAT_ID }),
        dora.addMemberToChat({ chatId: ALERT_CHAT_ID, userId: 'participant-2' }),
      ]) {
        await expect(change).rejects.toBeDefined();
      }
    } finally {
      failCommit = false;
      members = [];
    }

    expect(mockPublish).not.toHaveBeenCalled();
    expect(mockSendNotification).not.toHaveBeenCalled();
  });

  it('says that somebody joined only when they did, and brings a hidden alert back', async () => {
    jest.mocked(getPayload).mockResolvedValue({
      findByID: () => Promise.resolve({ fullName: 'Beat Beispiel' }),
    } as never);
    const add = { chatId: ALERT_CHAT_ID, userId: 'participant-2' };
    await callerAs(emergencyCenter).addMemberToChat(add);
    expect(mockMessageCreate).toHaveBeenCalledTimes(1);

    members = members.map((member) => ({ ...member, hasDeleted: true }));
    await callerAs(emergencyCenter).addMemberToChat(add);

    expect(mockMessageCreate).toHaveBeenCalledTimes(1);
    expect(members).toEqual([{ userId: 'participant-2', hasDeleted: false, mutedAt: null }]);
    members = [];
  });

  it('pushes to whoever is added, once, in their language and without the siren', async () => {
    jest.mocked(getPayload).mockResolvedValue({
      findByID: () => Promise.resolve({ fullName: 'Beat Beispiel' }),
    } as never);
    const add = { chatId: ALERT_CHAT_ID, userId: 'participant-2' };
    try {
      await callerAs(emergencyCenter).addMemberToChat(add);
      await callerAs(emergencyCenter).addMemberToChat(add);
      await callerAs(emergencyCenter).addMemberToChat({ ...add, userId: emergencyCenter.uuid });
    } finally {
      members = [];
    }

    expect(mockSendNotification.mock.calls).toEqual([
      [
        'La centrale d’intervention t’a ajouté·e à une alerte.',
        ['participant-2'],
        ALERT_CHAT_ID,
        undefined,
        { kind: 'EMERGENCY', offSwitch: 'none', title: 'Alerte' },
      ],
    ]);
  });

  it('reopens an alert that was archived, so its members can write again', async () => {
    await callerAs(emergencyCenter).reopenChat({ chatId: ALERT_CHAT_ID });

    expect(mockChatUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- jest matcher is any
        data: expect.objectContaining({ status: 'OPEN', archivedAt: null }),
      }),
    );
  });

  it.each([
    ['a private chat', PRIVATE_CHAT_ID],
    ['a group', GROUP_CHAT_ID],
  ])('gives the Einsatzzentrale no right over %s', async (_, chatId) => {
    for (const write of everyWrite(emergencyCenter, chatId)) {
      await expect(write).rejects.toMatchObject(forbidden);
    }
    expect(mockMessageCreate).not.toHaveBeenCalled();
    expect(mockChatUpdate).not.toHaveBeenCalled();
    expect(mockChatUpdateMany).not.toHaveBeenCalled();
  });

  it('adds nobody to a closed alert, and says to reopen it', async () => {
    jest.mocked(getPayload).mockResolvedValue({
      findByID: () => Promise.resolve({ fullName: 'Beat Beispiel' }),
    } as never);
    alertStatus = 'CLOSED';
    try {
      await expect(
        callerAs(emergencyCenter).addMemberToChat({
          chatId: ALERT_CHAT_ID,
          userId: 'participant-2',
        }),
      ).rejects.toMatchObject({ reason: 'alertClosedForNewMembers' });
    } finally {
      alertStatus = 'OPEN';
    }
    expect(members).toEqual([]);
  });

  it('gives the Einsatzzentrale no list of every chat and its members', async () => {
    await expect(callerAs(emergencyCenter).getChatList()).rejects.toMatchObject(forbidden);
  });
});

/** What the stored message says. */
const storedPayload = (): unknown =>
  (
    mockMessageCreate.mock.calls[0] as [
      { data: { contentVersions: { create: { payload: unknown }[] } } },
    ]
  )[0].data.contentVersions.create[0]?.payload;

describe('answering an emergency alert', () => {
  const ANSWER_ID = '0190a5b2-0000-4000-8000-0000000000aa';
  const IMAGE = `chat-images/${ALERT_CHAT_ID}/1719830400000-k3j9x2.jpg`;
  const answer = { chatId: ALERT_CHAT_ID, content: 'Wir kommen', uuid: ANSWER_ID };
  const dora = callerAs(emergencyCenter);

  beforeEach(() => {
    jest.clearAllMocks();
    mockMessageCreate.mockResolvedValue({
      uuid: ANSWER_ID,
      createdAt: new Date(0),
      senderId: 'emergency-1',
    });
    mockChatUpdate.mockResolvedValue({});
    members = [{ userId: 'participant-1', hasDeleted: false, mutedAt: null }];
  });
  afterEach(() => {
    storedAnswer = null;
    usedImages = [];
    alertStatus = 'OPEN';
    failCommit = false;
    members = [];
  });

  it('stores the text like a member’s, then pushes and publishes it', async () => {
    await expect(dora.postAdminMessage(answer)).resolves.toMatchObject({ uuid: ANSWER_ID });

    expect(storedPayload()).toEqual({ text: 'Wir kommen' });
    expect(pushedTo()).toEqual(['participant-1']);
    expect(mockPublish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'new_message', senderId: 'emergency-1' }),
    );
  });

  it('announces nothing when the answer is rolled back', async () => {
    failCommit = true;
    await expect(dora.postAdminMessage(answer)).rejects.toBeDefined();

    expect(mockSendNotification).not.toHaveBeenCalled();
    expect(mockPublish).not.toHaveBeenCalled();
  });

  it('answers a resend with the stored message, also once the alert is closed', async () => {
    storedAnswer = {
      uuid: ANSWER_ID,
      chatId: ALERT_CHAT_ID,
      senderId: 'emergency-1',
      createdAt: new Date(5),
    };
    alertStatus = 'CLOSED';
    await expect(dora.postAdminMessage(answer)).resolves.toEqual({
      uuid: ANSWER_ID,
      createdAt: new Date(5),
      senderId: 'emergency-1',
    });

    expect(mockMessageCreate).not.toHaveBeenCalled();
    expect(mockSendNotification).not.toHaveBeenCalled();
  });

  it('is refused once the alert is closed, and says to reopen it', async () => {
    alertStatus = 'CLOSED';
    await expect(dora.postAdminMessage(answer)).rejects.toMatchObject({ reason: 'alertClosed' });
    expect(mockMessageCreate).not.toHaveBeenCalled();
  });

  it('takes an image uploaded to this alert', async () => {
    await dora.postAdminMessage({ ...answer, type: 'IMAGE_MSG', content: IMAGE });
    expect(storedPayload()).toEqual({ url: IMAGE });
  });

  it.each([
    ['a system message', { type: 'SYSTEM_MSG' }],
    ['an alert response, with its number to call', { type: 'ALERT_RESPONSE' }],
    ['a text longer than a message', { content: 'a'.repeat(2001) }],
    ['an image from elsewhere', { type: 'IMAGE_MSG', content: 'https://example.test/pixel.gif' }],
  ])('refuses %s', async (_, forged) => {
    await expect(
      dora.postAdminMessage({ ...answer, ...(forged as { type: 'TEXT_MSG' }) }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(mockMessageCreate).not.toHaveBeenCalled();
  });

  it('refuses an image another message shows', async () => {
    usedImages = [IMAGE];
    await expect(
      dora.postAdminMessage({ ...answer, type: 'IMAGE_MSG', content: IMAGE }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});

describe('the chat oversight of the full admins', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChatFindMany.mockResolvedValue([]);
    mockChatCount.mockResolvedValue(0);
    mockMessageFindMany.mockResolvedValue([]);
  });

  it('offers to open a private chat of others, not an own one', async () => {
    mockChatFindMany.mockResolvedValue([
      listedChat('a', 'ONE_TO_ONE', 'participant-1'),
      listedChat('b', 'ONE_TO_ONE', 'admin-1'),
      listedChat('c', 'GROUP', 'participant-1'),
    ]);

    const { chats } = await callerAs(fullAdmin).getChatList();

    expect(chats.map(({ id, canBeOpened }) => [id, canBeOpened])).toEqual([
      ['a', true],
      ['b', false],
      ['c', true],
    ]);
  });

  it('reads, writes and joins no private chat past the audit log', async () => {
    const caller = callerAs(fullAdmin);
    const chatId = PRIVATE_CHAT_ID;

    await expect(caller.getChatMessages({ chatId })).rejects.toMatchObject(forbidden);
    await expect(caller.markChatAsRead({ chatId })).rejects.toMatchObject(forbidden);
    await expect(caller.postAdminMessage({ chatId, content: 'Hoi' })).rejects.toMatchObject(
      forbidden,
    );
    await expect(caller.addMemberToChat({ chatId, userId: 'admin-1' })).rejects.toMatchObject(
      forbidden,
    );
    expect(mockMessageFindMany).not.toHaveBeenCalled();
    expect(mockMessageCreate).not.toHaveBeenCalled();
  });

  it('still closes and reopens a private chat', async () => {
    mockMessageCreate.mockResolvedValue({ uuid: 'message-1', createdAt: new Date(0) });
    mockChatUpdateMany.mockClear();
    mockChatUpdateMany.mockResolvedValue({ count: 1 });

    await callerAs(fullAdmin).closeChat({ chatId: PRIVATE_CHAT_ID });
    await callerAs(fullAdmin).reopenChat({ chatId: PRIVATE_CHAT_ID });

    expect(mockChatUpdateMany).toHaveBeenCalledTimes(2);
  });

  it('lists every chat and its members', async () => {
    await expect(callerAs(fullAdmin).getChatList()).resolves.toMatchObject({ chats: [], total: 0 });
  });

  it('answers not found for an alert that does not exist', async () => {
    await expect(
      callerAs(emergencyCenter).getChatMessages({
        chatId: '0190a5b2-0000-7000-8000-00000000ffff',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

const whoStillHides = (): string[] => members.filter((m) => m.hasDeleted).map((m) => m.userId);
const pushedTo = (): unknown => mockSendNotification.mock.calls[0]?.[1];

describe('members who hid a chat the admin panel writes in', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMessageCreate.mockResolvedValue({ uuid: 'message-1', createdAt: new Date(0) });
    mockChatUpdate.mockResolvedValue({});
    mockChatUpdateMany.mockResolvedValue({ count: 1 });
    members = [
      { userId: 'visible', hasDeleted: false, mutedAt: null },
      { userId: 'hidden', hasDeleted: true, mutedAt: null },
      { userId: 'hidden-and-muted', hasDeleted: true, mutedAt: new Date(0) },
    ];
  });
  afterEach(() => {
    members = [];
  });

  it('all get an alert back with an answer, and its push', async () => {
    await callerAs(emergencyCenter).postAdminMessage({
      chatId: ALERT_CHAT_ID,
      content: 'Wir kommen',
    });

    expect(whoStillHides()).toEqual([]);
    expect(pushedTo()).toEqual(['visible', 'hidden', 'hidden-and-muted']);
    expect(mockSendNotification.mock.calls[0]?.[4]).toMatchObject({ ignoreMute: true });
  });

  it('all get a chat back that is reopened, and open clients drop its archive', async () => {
    await callerAs(emergencyCenter).reopenChat({ chatId: ALERT_CHAT_ID });

    expect(whoStillHides()).toEqual([]);
    expect(mockPublish).toHaveBeenCalledWith(
      'hidden-and-muted',
      expect.objectContaining({ type: 'new_chat', chatId: ALERT_CHAT_ID }),
    );
    expect(mockPublish).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'chat_updated',
        chat: { status: 'OPEN', capabilities: [], archivedAt: null },
      }),
    );
  });
});

describe('opening a private chat', () => {
  const request = { chatId: PRIVATE_CHAT_ID, reason: 'report', note: 'Beleidigung' } as const;
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuditCreate.mockResolvedValue({});
    mockMessageFindMany.mockResolvedValue([storedMessage({})]);
    members = ['Anna Muster', 'Beat Beispiel'].map((name, index) => ({
      userId: `participant-${index + 1}`,
      hasDeleted: false,
      mutedAt: null,
      user: { name },
    }));
  });
  afterEach(() => {
    members = [];
  });

  it('answers with the messages once the entry says who opened it and why', async () => {
    mockAuditCreate.mockImplementation(() => {
      expect(mockMessageFindMany).not.toHaveBeenCalled();
      return Promise.resolve({});
    });

    await expect(callerAs(fullAdmin).openPrivateChat(request)).resolves.toMatchObject({
      messages: [{ text: 'Hoi', sender: { name: 'Anna Muster' }, imageUrls: [] }],
    });
    expect(mockAuditCreate).toHaveBeenCalledTimes(1);
    expect(mockAuditCreate).toHaveBeenCalledWith({
      data: {
        actorId: 'admin-1',
        actorName: 'Carla Admin',
        actorRoles: ['full-admin'],
        channel: 'admin',
        area: 'chat',
        action: 'private-chat-opened',
        outcome: 'done',
        entity: 'chats',
        targetId: PRIVATE_CHAT_ID,
        targetName: 'Anna Muster, Beat Beispiel',
        details: { reason: 'report', note: 'Beleidigung' },
      },
    });
  });

  it('writes an entry every time', async () => {
    await callerAs(fullAdmin).openPrivateChat(request);
    await callerAs(fullAdmin).openPrivateChat(request);
    expect(mockAuditCreate).toHaveBeenCalledTimes(2);
  });

  it('reads nothing when the entry cannot be written', async () => {
    mockAuditCreate.mockRejectedValue(new Error('connection lost'));
    await expect(callerAs(fullAdmin).openPrivateChat(request)).rejects.toBeDefined();
    expect(mockMessageFindMany).not.toHaveBeenCalled();
  });

  it('wants a reason in words', async () => {
    await expect(
      callerAs(fullAdmin).openPrivateChat({ ...request, note: '   ' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(mockMessageFindMany).not.toHaveBeenCalled();
  });

  it.each([
    ['the web core team', webCoreTeam],
    ['a participant', participant],
  ])('is refused to %s', async (_, user) => {
    await expect(callerAs(user).openPrivateChat(request)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(mockAuditCreate).not.toHaveBeenCalled();
    expect(mockMessageFindMany).not.toHaveBeenCalled();
  });

  it('is not the way to a chat that is not private', async () => {
    await expect(
      callerAs(fullAdmin).openPrivateChat({ ...request, chatId: FORUM_TOPIC_ID }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockAuditCreate).not.toHaveBeenCalled();
  });

  it('signs the images of this chat alone, and shows nothing of a deleted message', async () => {
    const image = `chat-images/${PRIVATE_CHAT_ID}/a.jpg`;
    mockMessageFindMany.mockResolvedValue([
      storedMessage({ contentVersions: [{ payload: { url: image } }] }),
      storedMessage({ contentVersions: [{ payload: { url: 'bill-pdfs/1.pdf' } }] }),
      storedMessage({ contentVersions: [{ payload: { url: image } }], deletedAt: new Date(1) }),
    ]);

    const { messages } = await callerAs(fullAdmin).openPrivateChat(request);

    expect(messages.map(({ imageUrls }) => imageUrls)).toEqual([[`signed:${image}`], [], []]);
    expect(messages[2]?.text).toMatchObject({ de: 'Nachricht gelöscht' });
  });
});
