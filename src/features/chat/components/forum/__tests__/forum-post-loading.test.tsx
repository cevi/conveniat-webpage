/**
 * @jest-environment jsdom
 */
import type { ForumPostDetail } from '@/features/chat/api/forum/forum-queries';
import { ForumPostView } from '@/features/chat/components/forum/forum-post-view';
import type { ProcedureHandler, TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

const POST_ID = '5b0f3c1e-0000-4000-8000-000000000001';

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/components/offline-banner', () => ({ OfflineBanner: (): null => null }));
jest.mock('@/components/footer/hide-footer-context', () => ({
  AppFooterController: (): null => null,
}));
jest.mock('@/features/chat/hooks/use-chat-sse', () => ({ useChatSSE: (): object => ({}) }));
// the chat itself, which only shares its composer bar with the post
jest.mock('@/features/chat/components/chat-view/chat-client-component', () => ({
  ChatComposerBar: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
}));
jest.mock('@/features/chat/components/forum/forum-moderation-sheet', () => ({
  ForumModerationSheet: (): null => null,
}));
let pathname = '';
jest.mock('next/navigation', () => ({
  useRouter: (): object => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: (): URLSearchParams => new URLSearchParams(),
  usePathname: (): string => pathname,
}));

const post: ForumPostDetail = {
  id: POST_ID,
  topicId: 'topic',
  topicName: 'Programm und Ausflüge',
  title: 'Wanderung am Mittwoch',
  excerpt: '',
  status: 'OPEN',
  kind: 'QUESTION',
  createdAt: new Date(),
  author: { id: 'author', name: 'Lea' },
  byTopicAdmin: false,
  location: null,
  likeCount: 0,
  likedByMe: false,
  commentCount: 1,
  pinned: false,
  imageCount: 0,
  text: 'Wann beginnt die Wanderung?',
  images: [],
  answerCommentId: null,
  mergedInto: null,
  mergedPostCount: 0,
  subscribed: false,
  topicSubscribed: false,
  statusHistory: [],
  assignments: [],
  viewer: {
    capacity: null,
    canSetStatus: false,
    canModerate: false,
    canApprove: false,
    isAuthor: false,
  },
};

const topic = {
  id: 'topic',
  name: 'Programm und Ausflüge',
  type: 'FORUM',
  status: 'OPEN',
  archivedAt: null,
  capabilities: ['CAN_SEND_MESSAGES', 'THREADS', 'THREAD_REPLIES'],
  participants: [],
};

const comments = {
  items: [
    {
      id: 'comment',
      senderId: 'author',
      senderName: 'Lea',
      createdAt: new Date(),
      messagePayload: { text: 'Um neun Uhr' },
      type: 'TEXT_MSG',
      status: 'STORED',
      parentId: POST_ID,
      reactions: [],
    },
  ],
  nextCursor: undefined,
};

const never = async (): Promise<never> => new Promise<never>(() => {});
const fail = (): never => {
  throw testTrpcError('INTERNAL_SERVER_ERROR');
};

const openPost = (
  handlers: Record<string, ProcedureHandler> = {},
  prepare?: (testTrpc: TestTrpc) => void,
): void => {
  const testTrpc = createTestTrpc({
    'forum.getForumPost': () => post,
    'chat.chatDetails': () => topic,
    'chat.infiniteMessages': () => comments,
    'chat.user': () => 'viewer',
    'chat.contacts': () => [],
    'chat.getFeatureFlags': () => [],
    'chat.chats': () => [],
    'chat.hiddenChats': () => [],
    'chat.markChatAsRead': () => ({}),
    ...handlers,
  });
  // `useChatDetail` retries by itself; here a failure is final at once
  testTrpc.queryClient.setQueryDefaults([['chat', 'chatDetails']], { retryDelay: 0 });
  prepare?.(testTrpc);
  render(<ForumPostView />, { wrapper: testTrpc.wrapper });
};

const composer = (): HTMLElement | null => screen.queryByRole('textbox');
const closedNotice = (): HTMLElement | null => screen.queryByText(/geschlossen|archiviert/);
const failure = 'Die Nachrichten konnten nicht geladen werden';

beforeEach(() => {
  pathname = `/app/forum/${POST_ID}`;
  Element.prototype.scrollIntoView = jest.fn();
  globalThis.IntersectionObserver = class {
    observe(): void {}
    disconnect(): void {}
  } as unknown as typeof IntersectionObserver;
  globalThis.ResizeObserver = class {
    observe(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
});
afterEach(() => act(() => onlineManager.setOnline(true)));

describe('the comments of a post', () => {
  it('are neither closed nor counted while they load, and the post shows already', async () => {
    openPost({ 'chat.chatDetails': never, 'chat.infiniteMessages': never });

    expect(await screen.findByText('Wanderung am Mittwoch')).toBeInTheDocument();
    expect(closedNotice()).toBeNull();
    expect(screen.queryByText(/Antwort/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(composer()).toBeNull();
  });

  it('say that they could not be loaded, and load on a retry', async () => {
    let isFailing = true;
    const failingFirst = (answer: unknown) => (): unknown => (isFailing ? fail() : answer);
    openPost({
      'chat.chatDetails': failingFirst(topic),
      'chat.infiniteMessages': failingFirst(comments),
    });

    expect(await screen.findByText(failure)).toBeInTheDocument();
    expect(screen.getByText('Wanderung am Mittwoch')).toBeInTheDocument();
    expect(closedNotice()).toBeNull();
    expect(composer()).toBeNull();

    isFailing = false;
    fireEvent.click(screen.getByRole('button', { name: /versuchen/i }));

    expect(await screen.findByText('Um neun Uhr')).toBeInTheDocument();
    expect(composer()).toBeInTheDocument();
    expect(screen.queryByText(failure)).toBeNull();
  });

  it('can be answered in an open topic', async () => {
    openPost();

    expect(await screen.findByText('Um neun Uhr')).toBeInTheDocument();
    expect(composer()).toBeInTheDocument();
    expect(closedNotice()).toBeNull();
  });

  it.each([
    ['archived', { archivedAt: new Date(2026, 1, 1) }],
    ['closed', { status: 'CLOSED' }],
  ])('can only be read in an %s topic', async (_, chat) => {
    openPost({ 'chat.chatDetails': () => ({ ...topic, ...chat }) });

    expect(await screen.findByText(/Dieser Chat ist geschlossen/)).toBeInTheDocument();
    expect(await screen.findByText('Um neun Uhr')).toBeInTheDocument();
    expect(composer()).toBeNull();
  });
});

describe('the post itself', () => {
  it('shows neither an error nor a notice while it loads', () => {
    openPost({ 'forum.getForumPost': never });

    expect(screen.queryByRole('alert')).toBeNull();
    expect(closedNotice()).toBeNull();
    expect(screen.queryByText('Beitrag nicht gefunden')).toBeNull();
  });

  it('offers a retry when it could not be loaded', async () => {
    let isFailing = true;
    openPost({ 'forum.getForumPost': () => (isFailing ? fail() : post) });

    expect(await screen.findByText('Der Beitrag konnte nicht geladen werden')).toBeInTheDocument();

    isFailing = false;
    fireEvent.click(screen.getByRole('button', { name: /versuchen/i }));
    expect(await screen.findByText('Wanderung am Mittwoch')).toBeInTheDocument();
  });

  it('says that the phone is offline when it has no copy', async () => {
    onlineManager.setOnline(false);
    openPost();

    expect(await screen.findByText('Du bist offline')).toBeInTheDocument();
  });

  it.each(['gone', 'no-uuid'])('leads back to the forum when there is none (%s)', async (id) => {
    if (id === 'no-uuid') pathname = '/app/forum/no-uuid';
    openPost({
      'forum.getForumPost': () => {
        throw testTrpcError('NOT_FOUND', { reason: 'postGone' });
      },
    });

    expect(await screen.findByText('Beitrag nicht gefunden')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zum Forum' })).toBeInTheDocument();
  });
});

/** What an earlier visit left in the persisted cache, old enough to be asked for again. */
const withCopy = ({ trpc, queryClient }: TestTrpc): void => {
  const old = { updatedAt: Date.now() - 24 * 60 * 60 * 1000 };
  queryClient.setQueryData(trpc.forum.getForumPost.queryKey({ postId: POST_ID }), post, old);
  queryClient.setQueryData(
    trpc.chat.chatDetails.queryKey({ chatId: 'topic' }),
    topic as never,
    old,
  );
  queryClient.setQueryData(
    trpc.chat.infiniteMessages.infiniteQueryKey({
      chatId: 'topic',
      limit: 25,
      parentId: POST_ID,
    }),
    { pages: [comments], pageParams: [null] } as never,
    old,
  );
  queryClient.setQueryData(trpc.chat.user.queryKey({}), 'viewer', old);
};

const expectCopy = (): void => {
  expect(screen.getByText('Wanderung am Mittwoch')).toBeInTheDocument();
  expect(screen.getByText('Um neun Uhr')).toBeInTheDocument();
  expect(composer()).toBeInTheDocument();
  expect(screen.queryByText(/nicht geladen/)).toBeNull();
};

describe('a post the phone has a copy of', () => {
  it('keeps showing it offline', () => {
    onlineManager.setOnline(false);
    openPost({}, withCopy);

    expectCopy();
  });

  it('keeps showing it when the refresh fails', async () => {
    let failures = 0;
    const failCounted = (): never => {
      failures += 1;
      return fail();
    };
    let queryClient: TestTrpc['queryClient'] | undefined;
    openPost(
      {
        'forum.getForumPost': failCounted,
        'chat.chatDetails': failCounted,
        'chat.infiniteMessages': failCounted,
      },
      (testTrpc) => {
        withCopy(testTrpc);
        queryClient = testTrpc.queryClient;
      },
    );

    await waitFor(() => {
      expect(failures).toBeGreaterThanOrEqual(3);
      expect(queryClient?.isFetching()).toBe(0);
    });
    expectCopy();
  });
});
