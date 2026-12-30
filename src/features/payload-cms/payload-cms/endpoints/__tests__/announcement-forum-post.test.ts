const mockFindPosts = jest.fn();
const mockFindOutsider = jest.fn();
jest.mock('@/lib/db/prisma', () => ({
  __esModule: true,
  default: {
    forumPost: { findMany: (...parameters: unknown[]): unknown => mockFindPosts(...parameters) },
    chatMembership: {
      findFirst: (...parameters: unknown[]): unknown => mockFindOutsider(...parameters),
    },
  },
}));

import { announcementForumPostEndpoints } from '@/features/payload-cms/payload-cms/endpoints/announcement-forum-post';
import type { PayloadRequest } from 'payload';

const POST_ID = '3f0c1c1e-8a55-4c39-9d53-0f0a4b8f2f11';
const row = {
  messageId: POST_ID,
  chatId: 'topic',
  title: 'Findet der Ritterkampf bei Regen statt?',
  kind: 'QUESTION',
  status: 'DONE',
  answerMessageId: 'answer',
  chat: { name: 'Programm' },
  message: { _count: { replies: 1 } },
};

const ask = async (
  path: string,
  search: string,
  isEditor = true,
): Promise<{ status: number; body: unknown }> => {
  const endpoint = announcementForumPostEndpoints(() => isEditor).find(
    (candidate) => candidate.path === path,
  );
  const response = await endpoint?.handler({
    user: { id: 'editor' },
    searchParams: new URLSearchParams(search),
    payload: { findByID: jest.fn().mockResolvedValue({ chatUuid: 'channel-chat' }) },
  } as unknown as PayloadRequest);
  return { status: response?.status ?? 0, body: await response?.json() };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFindPosts.mockResolvedValue([row]);
  mockFindOutsider.mockResolvedValue(null);
});

describe('the forum post of an announcement', () => {
  it.each([['/forum-posts'], ['/forum-post']])(
    'tells nobody but the editors about posts, %s',
    async (path) => {
      const { status } = await ask(path, `id=${POST_ID}`, false);
      expect(status).toBe(401);
      expect(mockFindPosts).not.toHaveBeenCalled();
    },
  );

  it('says when someone in the channel is not in the topic', async () => {
    const seenByAll = await ask('/forum-post', `id=${POST_ID}&channel=c1`);
    expect(seenByAll.body).toEqual({
      post: {
        id: POST_ID,
        title: row.title,
        topicName: 'Programm',
        kind: 'QUESTION',
        status: 'DONE',
        answered: true,
        commentCount: 1,
      },
      isHiddenFromSome: false,
    });

    mockFindOutsider.mockResolvedValue({ userId: 'guest' });
    const hiddenFromSome = await ask('/forum-post', `id=${POST_ID}&channel=c1`);
    expect(hiddenFromSome.body).toMatchObject({ isHiddenFromSome: true });
  });

  it('answers a post the editor does not see like one that does not exist', async () => {
    mockFindPosts.mockResolvedValue([]);
    const nothing = { post: null, isHiddenFromSome: false };
    const unseen = await ask('/forum-post', `id=${POST_ID}&channel=c1`);
    expect(unseen.body).toEqual(nothing);
    const noId = await ask('/forum-post', 'id=abc');
    expect(noId.body).toEqual(nothing);
  });
});
