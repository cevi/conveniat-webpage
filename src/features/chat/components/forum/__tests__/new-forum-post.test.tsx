/**
 * @jest-environment jsdom
 */
import { NewForumPost } from '@/features/chat/components/forum/new-forum-post';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const createPost = jest.fn<unknown, [unknown]>();
const replace = jest.fn();
let address: string;
let postsHere: unknown[];
let isOnline: boolean;

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/hooks/use-online-status', () => ({ useOnlineStatus: (): boolean => isOnline }));
jest.mock('@/components/header/hide-header-context', () => ({ SetHideHeader: (): null => null }));
jest.mock('@/components/footer/hide-footer-context', () => ({
  AppFooterController: (): null => null,
}));
jest.mock('@/features/chat/components/forum/forum-composer', () => ({
  ForumComposer: (): string => 'Neuer Beitrag',
}));
jest.mock('next/navigation', () => ({
  useRouter: (): object => ({ replace, back: jest.fn() }),
  useSearchParams: (): URLSearchParams => new URLSearchParams(address),
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const atToilet =
  'report=1&kind=PROBLEM&lng=8.301&lat=46.502&annotation=wc-nord&label=WC-Anlage+Nord';

const openPage = (parameters: string): void => {
  address = parameters;
  const topics = [{ id: 'topic', name: 'Platz & Infrastruktur', isAdmin: false }];
  const settings = { moderationRequired: false };
  const { trpc, queryClient, wrapper } = createTestTrpc({
    'forum.getForumTopicList': () => topics,
    'forum.getForumSettings': () => settings,
    'forum.getForumPostList': () => ({ items: postsHere }),
    'forum.getForumPostSuggestionList': () => postsHere,
    'forum.createForumPost': createPost,
  });
  queryClient.setQueryData(trpc.forum.getForumTopicList.queryKey({}), topics as never);
  queryClient.setQueryData(trpc.forum.getForumSettings.queryKey({}), settings as never);
  render(<NewForumPost />, { wrapper });
};

const problemField = (): HTMLElement => screen.getByRole('textbox', { name: 'Was ist los?' });
const sendButton = (): HTMLElement => screen.getByRole('button', { name: 'Melden' });
const write = (value: string): void => {
  fireEvent.change(problemField(), { target: { value } });
};

// jsdom keeps no navigation entries; going back reads them to tell whether it is the first page
beforeAll(() => {
  Object.defineProperty(performance, 'getEntriesByType', {
    value: (): PerformanceEntryList => [],
    configurable: true,
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  postsHere = [];
  isOnline = true;
  createPost.mockImplementation(() => ({ id: 'new-post', pending: false }));
});

describe('a new post', () => {
  it.each(['', 'private=1&annotation=wc-nord', 'report=1&private=1'])(
    'is written in the composer for "%s"',
    (parameters) => {
      openPage(parameters);
      expect(screen.getByText('Neuer Beitrag')).toBeInTheDocument();
    },
  );
});

describe('the form for a problem', () => {
  it('sends one sentence with the place, opens the post, and is empty for the next one', async () => {
    openPage(atToilet);
    expect(screen.getByRole('link', { name: /WC-Anlage Nord/ })).toBeInTheDocument();
    expect(sendButton()).toBeDisabled();

    write('Das Papier\nist leer');
    fireEvent.click(sendButton());

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/app/forum/new-post?reported=1'));
    expect(createPost).toHaveBeenCalledWith(
      expect.objectContaining({
        topicId: 'topic',
        kind: 'PROBLEM',
        title: 'Das Papier ist leer',
        location: expect.objectContaining({
          longitude: 8.301,
          latitude: 46.502,
          annotationId: 'wc-nord',
        }) as unknown,
      }),
    );
    await waitFor(() => expect(problemField()).toHaveValue(''));
  });

  it('shows what is already reported at the place, with "Ich auch"', async () => {
    postsHere = [
      { id: 'post-1', title: 'Licht defekt', status: 'OPEN', likeCount: 2, likedByMe: false },
    ];
    openPage(atToilet);

    expect(await screen.findByRole('link', { name: /Licht defekt/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ich auch/ })).toBeInTheDocument();
  });

  it('keeps what was written while the place is changed on the map', () => {
    openPage(atToilet);
    write('Das Papier ist leer');
    const place = screen.getByRole('link', { name: /WC-Anlage Nord/ });
    const href = new URL(place.getAttribute('href') ?? '', 'http://localhost');
    expect(href.searchParams.get('pickForum')).toBe('1');
    expect(href.searchParams.get('report')).toBe('1');

    place.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(place);
    document.body.replaceChildren();
    openPage('report=1&lng=8.302&lat=46.503');
    expect(problemField()).toHaveValue('Das Papier ist leer');
  });

  it('keeps what was written when sending fails', async () => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
    createPost.mockImplementation(() => {
      throw testTrpcError('INTERNAL_SERVER_ERROR');
    });
    openPage(atToilet);
    write('Das Papier ist leer');
    fireEvent.click(sendButton());

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(problemField()).toHaveValue('Das Papier ist leer');
    expect(replace).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it('cannot be sent without a connection', () => {
    isOnline = false;
    openPage(atToilet);
    write('Das Papier ist leer');

    expect(sendButton()).toBeDisabled();
    expect(screen.getByText('Zum Melden brauchst du Netz.')).toBeInTheDocument();
  });
});
