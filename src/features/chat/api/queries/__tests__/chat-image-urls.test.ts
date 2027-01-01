import type { Context } from '@/trpc/init';
import { createCallerFactory, createTRPCRouter } from '@/trpc/init';

const ADMIN_GROUP_ID = 4242;
const WEB_CORE_TEAM_GROUP_ID = 4243;
const LVZ_GROUP_ID = 4244;

jest.mock('@/utils/auth', () => ({ auth: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: {
    CEVIDB_GROUP_FULL_ADMIN: [4242],
    CEVIDB_GROUP_WEB_CORE_TEAM: [4243],
    CEVIDB_GROUP_TRANSLATION_TEAM: [],
    CEVIDB_GROUP_PROGRAM_TEAM: [],
    CEVIDB_GROUP_EMERGENCY_CENTER: [],
    CEVIDB_GROUP_LVZ: [4244],
    CEVIDB_GROUP_SAFETY_TEAM: [],
    CEVIDB_GROUP_HELPER_POOL: [],
    CEVIDB_GROUP_REGION_MANAGERS: [],
    CEVIDB_GROUP_MATERIAL_TEAM: [],
    CEVIDB_GROUP_HOF_DASHBOARD_REVIEWERS: [],
  },
}));
jest.mock('@/utils/get-locale-from-cookies', () => ({
  getLocaleFromCookies: jest.fn().mockResolvedValue('de'),
}));
jest.mock('@/utils/server-logger', () => ({
  createLogger: (): { warn: () => void; debug: () => void } => ({
    warn: jest.fn(),
    debug: jest.fn(),
  }),
}));
jest.mock('@/lib/read-feature-flags', () => ({
  readFeatureFlag: jest.fn().mockResolvedValue(true),
}));
// Only the wire transformer; a direct caller never serializes anything.
jest.mock('superjson', () => ({
  __esModule: true,
  default: {
    serialize: (value: unknown): { json: unknown } => ({ json: value }),
    deserialize: (value: { json: unknown }): unknown => value.json,
  },
}));

// A real client with made-up credentials: signing is local, so the URLs can be read back.
jest.mock('@/lib/s3', () => {
  const { S3Client } =
    jest.requireActual<typeof import('@aws-sdk/client-s3')>('@aws-sdk/client-s3');
  return {
    S3_BUCKET_NAME: 'test-bucket',
    s3ClientPublic: new S3Client({
      credentials: { accessKeyId: 'test-key', secretAccessKey: 'test-secret' },
      region: 'us-east-1',
      forcePathStyle: true,
      endpoint: 'http://storage.example.test',
      requestChecksumCalculation: 'WHEN_REQUIRED',
    }),
  };
});

const CHAT_ID = '0190a5b2-0000-7000-8000-000000000001';
const OTHER_CHAT_ID = '0190a5b2-0000-7000-8000-000000000002';
const ALERT_CHAT_ID = '0190a5b2-0000-7000-8000-000000000003';

let chatCapabilities: string[];

/** Keys of images whose message its sender deleted. */
const deletedImageKeys = new Set<string>();
/** Keys in the list of photos of a forum post that was deleted. */
const deletedPostImageKeys = new Set<string>();
/** keys of images whose forum post was moved into `CHAT_ID`, carried by one of its messages */
const movedImageKeys = new Set<string>();
/** keys of photos of a forum post a moderator hid, which ordinary readers do not see */
const hiddenPostImageKeys = new Set<string>();
const HIDDEN_POST_ID = 'hidden-post';

jest.mock('@/features/chat/api/forum/forum-visibility', () => ({
  isForumMessageHiddenFrom: (
    _prisma: unknown,
    _user: unknown,
    messageId: string,
  ): Promise<boolean> => Promise.resolve(messageId === HIDDEN_POST_ID),
}));

/** One chat with one member; the capability lookup reads the chat through the shared client. */
const prisma = {
  chat: {
    findUnique: jest.fn(({ where }: { where: { uuid: string } }) =>
      Promise.resolve({
        capabilities: chatCapabilities,
        type: where.uuid === ALERT_CHAT_ID ? 'EMERGENCY' : 'ONE_TO_ONE',
      }),
    ),
  },
  messageContent: {
    // the messages that carry a key, with whether they were deleted
    findMany: jest.fn(
      ({
        where,
      }: {
        where: { OR: { payload: { equals?: string; array_contains?: string[] } }[] };
      }) => {
        const url = where.OR[0]?.payload.equals ?? '';
        const inImages = where.OR[1]?.payload.array_contains?.[0] ?? '';
        if (deletedImageKeys.has(url) || deletedPostImageKeys.has(inImages)) {
          return Promise.resolve([{ message: { uuid: 'deleted-message', deletedAt: new Date() } }]);
        }
        if (hiddenPostImageKeys.has(url)) {
          return Promise.resolve([{ message: { uuid: HIDDEN_POST_ID, deletedAt: null } }]);
        }
        return Promise.resolve([{ message: { uuid: 'some-message', deletedAt: null } }]);
      },
    ),
    findFirst: jest.fn(
      ({
        where,
      }: {
        where: {
          OR: { payload: { equals?: string; array_contains?: string[] } }[];
          message: { deletedAt?: unknown };
        };
      }) => {
        const url = where.OR[0]?.payload.equals ?? '';
        const inImages = where.OR[1]?.payload.array_contains?.[0] ?? '';
        // the signer asks whether a deleted message carried the key
        if (where.message.deletedAt !== undefined) {
          return Promise.resolve(
            deletedImageKeys.has(url) || deletedPostImageKeys.has(inImages)
              ? { uuid: 'content-1' }
              : null,
          );
        }
        // or whether a message of the chat carries a moved post's key
        return Promise.resolve(movedImageKeys.has(url) ? { uuid: 'content-2' } : null);
      },
    ),
  },
  chatMembership: {
    findUnique: jest.fn(
      ({ where }: { where: { userId_chatId: { userId: string; chatId: string } } }) => {
        const { userId, chatId } = where.userId_chatId;
        const isMember = userId === 'member-1' && chatId === CHAT_ID;
        return Promise.resolve(isMember ? { userId } : null);
      },
    ),
  },
};
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  get default(): unknown {
    return prisma;
  },
}));

import { getUploadUrl } from '@/features/chat/api/mutations/get-upload-url';
import { getDownloadUrl } from '@/features/chat/api/queries/get-download-url';

const member = { uuid: 'member-1', group_ids: [], name: 'Anna Muster', email: 'a@example.test' };
const outsider = { uuid: 'outsider-1', group_ids: [], name: 'Max Muster', email: 'm@example.test' };
const admin = {
  uuid: 'admin-1',
  group_ids: [ADMIN_GROUP_ID],
  name: 'Erika Beispiel',
  email: 'e@example.test',
};

const webCoreTeam = {
  uuid: 'web-1',
  group_ids: [WEB_CORE_TEAM_GROUP_ID],
  name: 'Lea Beispiel',
  email: 'l@example.test',
};

const lvz = { ...webCoreTeam, uuid: 'lvz-1', group_ids: [LVZ_GROUP_ID] };

const createCaller = createCallerFactory(createTRPCRouter({ getUploadUrl, getDownloadUrl }));

const callerAs = (user: unknown): ReturnType<typeof createCaller> =>
  createCaller({ user, prisma, locale: 'de' } as unknown as Context);

const ownImage = `chat-images/${CHAT_ID}/1700000000000-abc123.jpg`;

const pngUpload = { chatId: CHAT_ID, contentType: 'image/png', contentLength: 2048 } as const;

beforeEach(() => {
  chatCapabilities = ['PICTURE_UPLOAD'];
  deletedImageKeys.clear();
  hiddenPostImageKeys.clear();
});

describe('chat image downloads', () => {
  it('signs a link to an image of the chat for a member', async () => {
    const { url } = await callerAs(member).getDownloadUrl({ chatId: CHAT_ID, key: ownImage });

    const signed = new URL(url);
    expect(signed.pathname).toBe(`/test-bucket/${ownImage}`);
    expect(signed.searchParams.get('X-Amz-Signature')).toBeTruthy();
  });

  it('answers not found to someone who only knows the chat id', async () => {
    await expect(
      callerAs(outsider).getDownloadUrl({ chatId: CHAT_ID, key: ownImage }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('answers not found to an admin for a private chat they are not in', async () => {
    await expect(
      callerAs(admin).getDownloadUrl({ chatId: CHAT_ID, key: ownImage }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('lets whoever only reads the alerts see their images, and not the web core team', async () => {
    const image = {
      chatId: ALERT_CHAT_ID,
      key: `chat-images/${ALERT_CHAT_ID}/1700000000000-abc123.jpg`,
    };
    await expect(callerAs(lvz).getDownloadUrl(image)).resolves.toHaveProperty('url');
    await expect(callerAs(webCoreTeam).getDownloadUrl(image)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('answers not found to a reader of the alerts for a private chat they are not in', async () => {
    await expect(
      callerAs(lvz).getDownloadUrl({ chatId: CHAT_ID, key: ownImage }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it.each([
    ['an image of another chat', `chat-images/${OTHER_CHAT_ID}/1700000000000-abc123.jpg`],
    ['an export', 'exports/participants.csv'],
    ['a form upload', 'form-submission-upload.pdf'],
    ['a path out of the prefix', `chat-images/${CHAT_ID}/../../exports/participants.csv`],
    ['a nested path', `chat-images/${CHAT_ID}/../${OTHER_CHAT_ID}/x.jpg`],
    ['the bare prefix', `chat-images/${CHAT_ID}/`],
  ])('refuses a member %s', async (_, key) => {
    await expect(callerAs(member).getDownloadUrl({ chatId: CHAT_ID, key })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('signs an image of a forum post moved into the chat, which one of its messages carries', async () => {
    const movedImage = `chat-images/${OTHER_CHAT_ID}/1700000000000-moved.jpg`;
    movedImageKeys.add(movedImage);

    await expect(
      callerAs(member).getDownloadUrl({ chatId: CHAT_ID, key: movedImage }),
    ).resolves.toHaveProperty('url');
    movedImageKeys.delete(movedImage);
  });

  it('no longer signs an image whose message was deleted', async () => {
    deletedImageKeys.add(ownImage);

    await expect(
      callerAs(member).getDownloadUrl({ chatId: CHAT_ID, key: ownImage }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('no longer signs a photo of a deleted forum post', async () => {
    deletedPostImageKeys.add(ownImage);

    await expect(
      callerAs(member).getDownloadUrl({ chatId: CHAT_ID, key: ownImage }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    deletedPostImageKeys.delete(ownImage);
  });

  it('does not sign a photo of a hidden forum post for a reader who no longer sees the post', async () => {
    hiddenPostImageKeys.add(ownImage);

    await expect(
      callerAs(member).getDownloadUrl({ chatId: CHAT_ID, key: ownImage }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses whoever reads the alerts a key outside the chat as well', async () => {
    await expect(
      callerAs(lvz).getDownloadUrl({ chatId: ALERT_CHAT_ID, key: 'exports/participants.csv' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('keeps the alerts from a full admin outside the teams on duty', async () => {
    const image = {
      chatId: ALERT_CHAT_ID,
      key: `chat-images/${ALERT_CHAT_ID}/1700000000000-abc123.jpg`,
    };
    await expect(callerAs(admin).getDownloadUrl(image)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

describe('chat image uploads', () => {
  it('signs an upload into the chat, bound to the declared type and size', async () => {
    const { url, key } = await callerAs(member).getUploadUrl(pngUpload);

    expect(key).toMatch(new RegExp(String.raw`^chat-images/${CHAT_ID}/[^/]+\.png$`));
    const signed = new URL(url);
    expect(signed.pathname).toBe(`/test-bucket/${key}`);
    // The storage recomputes the signature over these headers, so a different body size or
    // content type is refused with SignatureDoesNotMatch.
    expect(signed.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toEqual(
      expect.arrayContaining(['content-length', 'content-type']),
    );
  });

  it('takes the extension from the content type', async () => {
    const { key } = await callerAs(member).getUploadUrl({
      ...pngUpload,
      contentType: 'image/jpeg',
    });

    expect(key.endsWith('.jpg')).toBe(true);
  });

  it('answers not found to someone who only knows the chat id', async () => {
    await expect(callerAs(outsider).getUploadUrl(pngUpload)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('refuses a member when the chat has picture upload turned off', async () => {
    chatCapabilities = [];

    await expect(callerAs(member).getUploadUrl(pngUpload)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it.each(['image/svg+xml', 'text/html', 'application/pdf', ''])(
    'refuses the content type %j',
    async (contentType) => {
      await expect(
        callerAs(member).getUploadUrl({ ...pngUpload, contentType } as unknown as typeof pngUpload),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    },
  );

  it.each([0, 20 * 1024 * 1024 + 1])('refuses a size of %d bytes', async (contentLength) => {
    await expect(
      callerAs(member).getUploadUrl({ ...pngUpload, contentLength }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('refuses a request without a size, as sent by a client from before the limit', async () => {
    await expect(
      callerAs(member).getUploadUrl({
        chatId: CHAT_ID,
        fileName: 'photo.png',
        contentType: 'image/png',
      } as unknown as typeof pngUpload),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
