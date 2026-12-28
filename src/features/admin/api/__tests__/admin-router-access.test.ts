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
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    BILLING_ADMIN_GROUP_ID: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_FORUM_ZENTRALE: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_SAFETY_TEAM: [],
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

const SUPPORT_CHAT_ID = '0190a5b2-0000-7000-8000-000000000001';
const ALERT_CHAT_ID = '0190a5b2-0000-7000-8000-000000000002';
const PRIVATE_CHAT_ID = '0190a5b2-0000-7000-8000-000000000003';
const GROUP_CHAT_ID = '0190a5b2-0000-7000-8000-000000000004';
const FORUM_TOPIC_ID = '0190a5b2-0000-7000-8000-000000000005';

const CHAT_TYPES: Record<string, string> = {
  [SUPPORT_CHAT_ID]: 'SUPPORT_GROUP',
  [ALERT_CHAT_ID]: 'EMERGENCY',
  [PRIVATE_CHAT_ID]: 'ONE_TO_ONE',
  [GROUP_CHAT_ID]: 'GROUP',
  [FORUM_TOPIC_ID]: 'FORUM',
};

const mockChatFindMany = jest.fn();
const mockChatCount = jest.fn();
const mockMessageFindMany = jest.fn();
const mockMessageCreate = jest.fn();
const mockChatUpdate = jest.fn();
interface Member {
  userId: string;
  hasDeleted: boolean;
  mutedAt: Date | null;
  user?: { name: string };
}
/** The members of every chat. */
let members: Member[] = [];
const prisma = {
  chat: {
    findMany: mockChatFindMany,
    count: mockChatCount,
    update: mockChatUpdate,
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
  message: {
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

describe('admin.listSupportChats access', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChatFindMany.mockResolvedValue([]);
  });

  it('refuses the chat list to anyone signed out', async () => {
    await expect(callerAs(signedOut).listSupportChats()).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(mockChatFindMany).not.toHaveBeenCalled();
  });

  it('refuses the chat list to a participant, whatever chat type they ask for', async () => {
    await expect(
      callerAs(participant).listSupportChats({ type: 'ONE_TO_ONE' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockChatFindMany).not.toHaveBeenCalled();
  });

  it('refuses the chat list to the translation team', async () => {
    await expect(callerAs(translationTeam).listSupportChats()).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(mockChatFindMany).not.toHaveBeenCalled();
  });

  it('shows the chat list to the web core team', async () => {
    await expect(callerAs(webCoreTeam).listSupportChats()).resolves.toEqual([]);
    expect(mockChatFindMany).toHaveBeenCalledTimes(1);
  });
});

describe('the support desk of the web core team', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChatFindMany.mockResolvedValue([]);
    mockChatCount.mockResolvedValue(0);
    mockMessageFindMany.mockResolvedValue([]);
  });

  it('lists the emergency alerts', async () => {
    await expect(callerAs(webCoreTeam).listSupportChats({ type: 'EMERGENCY' })).resolves.toEqual(
      [],
    );
  });

  it.each(['ONE_TO_ONE', 'GROUP', 'COURSE_GROUP', 'ANNOUNCEMENT'] as const)(
    'refuses to list the %s chats with their messages',
    async (type) => {
      await expect(callerAs(webCoreTeam).listSupportChats({ type })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      expect(mockChatFindMany).not.toHaveBeenCalled();
    },
  );

  it('does not pull a private chat into the support list by its id', async () => {
    await callerAs(webCoreTeam).listSupportChats({ includeId: PRIVATE_CHAT_ID });

    const [{ where }] = mockChatFindMany.mock.calls[0] as [{ where: { OR: unknown[] } }];
    expect(where.OR[1]).toEqual({ uuid: PRIVATE_CHAT_ID, type: 'SUPPORT_GROUP' });
  });

  it.each([
    ['a support chat', SUPPORT_CHAT_ID],
    ['an emergency alert', ALERT_CHAT_ID],
  ])('reads the messages of %s', async (_, chatId) => {
    await expect(callerAs(webCoreTeam).getChatMessages({ chatId })).resolves.toMatchObject({
      messages: [],
    });
  });

  it.each([
    ['a private chat', PRIVATE_CHAT_ID],
    ['a group chat', GROUP_CHAT_ID],
  ])('refuses the messages of %s', async (_, chatId) => {
    await expect(callerAs(webCoreTeam).getChatMessages({ chatId })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(mockMessageFindMany).not.toHaveBeenCalled();
  });

  it('reopens an emergency chat that was archived, so its members can write again', async () => {
    mockMessageCreate.mockResolvedValue({ uuid: 'message-1', createdAt: new Date(0) });
    mockChatUpdate.mockResolvedValue({});

    await callerAs(webCoreTeam).reopenChat({ chatId: ALERT_CHAT_ID });

    expect(mockChatUpdate).toHaveBeenCalledWith({
      where: { uuid: ALERT_CHAT_ID },
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- jest matcher is any
      data: expect.objectContaining({ status: 'OPEN', archivedAt: null }),
    });
  });

  it('refuses to write into, close or join a private chat', async () => {
    const caller = callerAs(webCoreTeam);
    const forbidden = { code: 'FORBIDDEN' };

    await expect(
      caller.postAdminMessage({ chatId: PRIVATE_CHAT_ID, content: 'Hoi' }),
    ).rejects.toMatchObject(forbidden);
    await expect(caller.closeChat({ chatId: PRIVATE_CHAT_ID })).rejects.toMatchObject(forbidden);
    await expect(caller.markChatAsRead({ chatId: PRIVATE_CHAT_ID })).rejects.toMatchObject(
      forbidden,
    );
    await expect(
      caller.addMemberToChat({ chatId: PRIVATE_CHAT_ID, userId: 'web-1' }),
    ).rejects.toMatchObject(forbidden);
    await expect(
      caller.getAdminUploadUrl({
        chatId: PRIVATE_CHAT_ID,
        contentType: 'image/png',
        contentLength: 2048,
      }),
    ).rejects.toMatchObject(forbidden);

    expect(mockMessageCreate).not.toHaveBeenCalled();
    expect(mockChatUpdate).not.toHaveBeenCalled();
  });

  it('refuses the list of every chat and its members', async () => {
    await expect(callerAs(webCoreTeam).getChatList()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockChatFindMany).not.toHaveBeenCalled();
  });
});

describe('the chat oversight of the full admins', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChatFindMany.mockResolvedValue([]);
    mockChatCount.mockResolvedValue(0);
    mockMessageFindMany.mockResolvedValue([]);
  });

  it('offers to open a private chat of others, not an own one or a support chat', async () => {
    mockChatFindMany.mockResolvedValue([
      listedChat('a', 'ONE_TO_ONE', 'participant-1'),
      listedChat('b', 'ONE_TO_ONE', 'admin-1'),
      listedChat('c', 'SUPPORT_GROUP', 'participant-1'),
    ]);

    const { chats } = await callerAs(fullAdmin).getChatList();

    expect(chats.map(({ id, canBeOpened }) => [id, canBeOpened])).toEqual([
      ['a', true],
      ['b', false],
      ['c', false],
    ]);
  });

  it('reads, writes and joins no private chat past the audit log', async () => {
    const caller = callerAs(fullAdmin);
    const forbidden = { code: 'FORBIDDEN' };
    const chatId = PRIVATE_CHAT_ID;

    await expect(caller.getChatMessages({ chatId })).rejects.toMatchObject(forbidden);
    await expect(caller.listSupportChats({ type: 'ONE_TO_ONE' })).rejects.toMatchObject(forbidden);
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
    mockChatUpdate.mockResolvedValue({});

    await callerAs(fullAdmin).closeChat({ chatId: PRIVATE_CHAT_ID });
    await callerAs(fullAdmin).reopenChat({ chatId: PRIVATE_CHAT_ID });

    expect(mockChatUpdate).toHaveBeenCalledTimes(2);
  });

  it('lists every chat and its members', async () => {
    await expect(callerAs(fullAdmin).getChatList()).resolves.toMatchObject({ chats: [], total: 0 });
  });

  it('answers not found for a chat that does not exist', async () => {
    await expect(
      callerAs(fullAdmin).getChatMessages({ chatId: '0190a5b2-0000-7000-8000-00000000ffff' }),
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
    members = [
      { userId: 'visible', hasDeleted: false, mutedAt: null },
      { userId: 'hidden', hasDeleted: true, mutedAt: null },
      { userId: 'hidden-and-muted', hasDeleted: true, mutedAt: new Date(0) },
    ];
  });
  afterEach(() => {
    members = [];
  });

  it.each([
    ['an emergency chat', ALERT_CHAT_ID],
    ['a support chat', SUPPORT_CHAT_ID],
  ])('all get %s back with a message, and its push', async (_, chatId) => {
    await callerAs(webCoreTeam).postAdminMessage({ chatId, content: 'Wir kommen' });

    expect(whoStillHides()).toEqual([]);
    expect(pushedTo()).toEqual(['visible', 'hidden', 'hidden-and-muted']);
    expect(mockSendNotification.mock.calls[0]?.[4]).toMatchObject({ ignoreMute: true });
  });

  it('all get a chat back that is reopened, and open clients drop its archive', async () => {
    await callerAs(webCoreTeam).reopenChat({ chatId: ALERT_CHAT_ID });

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
