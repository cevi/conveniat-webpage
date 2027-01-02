/**
 * @jest-environment jsdom
 */
import { Toaster } from '@/components/ui/toast';
import { NewForumPost } from '@/features/chat/components/forum/new-forum-post';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';
import { Activity } from 'react';

const createPost = jest.fn<unknown, [unknown]>();
const replace = jest.fn();
let address: string;
let pathname: string;
let postsHere: unknown[];
let isOnline: boolean;

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/hooks/use-online-status', () => ({ useOnlineStatus: (): boolean => isOnline }));
jest.mock('@/components/header/hide-header-context', () => ({ SetHideHeader: (): null => null }));
jest.mock('@/components/footer/hide-footer-context', () => ({
  AppFooterController: (): null => null,
}));
// the composer as far as this page is concerned: it can be written in and sent
jest.mock('@/features/chat/components/forum/forum-composer', () => ({
  ForumComposer: ({ onStartOver }: { onStartOver: () => void }): React.ReactNode => (
    <>
      <input aria-label="Neuer Beitrag" />
      <button type="button" onClick={onStartOver}>
        Veröffentlichen
      </button>
    </>
  ),
}));
jest.mock('next/navigation', () => ({
  useRouter: (): object => ({ replace, back: jest.fn() }),
  useSearchParams: (): URLSearchParams => new URLSearchParams(address),
  usePathname: (): string => pathname,
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const atToilet =
  'report=1&kind=PROBLEM&lng=8.301&lat=46.502&annotation=wc-nord&label=WC-Anlage+Nord';

interface Page {
  /** another page is open, and Next.js keeps this one hidden */
  leave: () => void;
  /** the page is open again, at this address */
  open: (parameters: string) => void;
}

const openPage = (parameters: string): Page => {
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
  // Next.js keeps a page that was left, hidden
  const pageIn = (mode: 'visible' | 'hidden'): React.ReactElement => (
    <>
      <Activity mode={mode}>
        <NewForumPost />
      </Activity>
      <Toaster locale="de" />
    </>
  );
  const { rerender } = render(pageIn('visible'), { wrapper });
  return {
    leave: (): void => {
      // the address of the map, which a hidden page reads as well
      pathname = '/app/map';
      address = 'pickForum=1&lng=8.4&lat=46.6';
      rerender(pageIn('hidden'));
    },
    open: (next): void => {
      pathname = '/app/forum/new';
      address = next;
      rerender(pageIn('visible'));
    },
  };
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
  localStorage.clear();
  postsHere = [];
  isOnline = true;
  pathname = '/app/forum/new';
  createPost.mockImplementation(() => ({ id: 'new-post', pending: false }));
});

describe('a new post', () => {
  it.each(['', 'private=1&annotation=wc-nord', 'report=1&private=1'])(
    'is written in the composer for "%s"',
    (parameters) => {
      openPage(parameters);
      expect(screen.getByRole('textbox', { name: 'Neuer Beitrag' })).toBeInTheDocument();
    },
  );
});

describe('a page that was left and is opened again', () => {
  const atShowers = 'report=1&kind=PROBLEM&lng=8.302&lat=46.503&annotation=duschen&label=Duschen';
  const picked = 'report=1&kind=PROBLEM&lng=8.303&lat=46.504&picked=1';

  it('starts empty for another place', () => {
    const page = openPage(atToilet);
    write('Das Papier ist leer');
    page.leave();
    page.open(atShowers);

    expect(screen.getByRole('link', { name: /Duschen/ })).toBeInTheDocument();
    expect(problemField()).toHaveValue('');
  });

  it('keeps what was written for the same place, and for the spot picked on the map', () => {
    const page = openPage(atToilet);
    write('Das Papier ist leer');
    page.leave();
    page.open(atToilet);
    expect(problemField()).toHaveValue('Das Papier ist leer');

    page.leave();
    page.open(picked);
    expect(problemField()).toHaveValue('Das Papier ist leer');
    expect(screen.getByRole('link', { name: /Gewählter Ort/ })).toBeInTheDocument();

    // back from there, over the address it was opened with
    page.open(atToilet);
    expect(problemField()).toHaveValue('Das Papier ist leer');
  });

  it('keeps the next report when the one before arrives late', async () => {
    const answer = Promise.withResolvers<unknown>();
    createPost.mockReturnValueOnce(answer.promise);
    const page = openPage(atToilet);
    write('Das Papier ist leer');
    fireEvent.click(sendButton());
    await waitFor(() => expect(createPost).toHaveBeenCalledTimes(1));
    page.leave();
    page.open(atShowers);
    write('Kein warmes Wasser');
    answer.resolve({ id: 'new-post', pending: false });

    expect(await screen.findByText('Gemeldet')).toBeInTheDocument();
    expect(problemField()).toHaveValue('Kein warmes Wasser');
    expect(replace).not.toHaveBeenCalled();
  });

  it('gives a new post its own composer after one was sent', () => {
    openPage('private=1');
    const composer = screen.getByRole('textbox', { name: 'Neuer Beitrag' });
    fireEvent.change(composer, { target: { value: 'Eine Frage' } });
    fireEvent.click(screen.getByRole('button', { name: 'Veröffentlichen' }));
    expect(screen.getByRole('textbox', { name: 'Neuer Beitrag' })).toHaveValue('');
  });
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
    // Next.js has dropped the page meanwhile
    cleanup();
    openPage('report=1&lng=8.302&lat=46.503&picked=1');
    expect(problemField()).toHaveValue('Das Papier ist leer');

    // a report somewhere else is another one
    cleanup();
    openPage('report=1&lng=8.4&lat=46.6&annotation=duschen&label=Duschen');
    expect(problemField()).toHaveValue('');
  });

  it('brings a report back after a reload, until it is discarded', () => {
    openPage(atToilet);
    write('Das Papier ist leer');
    cleanup();
    openPage(atToilet);
    expect(problemField()).toHaveValue('Das Papier ist leer');

    fireEvent.click(screen.getByRole('button', { name: 'Entwurf verwerfen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Entwurf verwerfen' }));
    expect(problemField()).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Entwurf verwerfen' })).toBeNull();

    cleanup();
    openPage(atToilet);
    expect(problemField()).toHaveValue('');
  });

  it('keeps the report of one place while another one is written and sent', async () => {
    openPage(atToilet);
    write('Das Papier ist leer');
    cleanup();
    openPage('report=1&lng=8.4&lat=46.6&annotation=duschen&label=Duschen');
    write('Kein warmes Wasser');
    fireEvent.click(sendButton());
    await waitFor(() => expect(problemField()).toHaveValue(''));
    cleanup();
    openPage(atToilet);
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

  it('leaves whoever went on meanwhile where they are, and says that it arrived', async () => {
    const answer = Promise.withResolvers<unknown>();
    createPost.mockReturnValue(answer.promise);
    const { leave } = openPage(atToilet);
    write('Das Papier ist leer');
    fireEvent.click(sendButton());
    await waitFor(() => expect(createPost).toHaveBeenCalledTimes(1));
    leave();
    answer.resolve({ id: 'new-post', pending: false });

    expect(await screen.findByText('Gemeldet')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows a picked photo until it is removed, and keeps nothing of it', () => {
    const release = jest.fn();
    URL.createObjectURL = (): string => 'blob:photo';
    URL.revokeObjectURL = release;
    const { leave } = openPage(atToilet);
    const photo = new File([new Uint8Array(10)], 'papier.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Galerie'), { target: { files: [photo, photo] } });
    expect(document.querySelectorAll('img[src="blob:photo"]')).toHaveLength(2);

    fireEvent.click(screen.getAllByRole('button', { name: 'Foto entfernen' })[0] as HTMLElement);
    expect(document.querySelectorAll('img[src="blob:photo"]')).toHaveLength(1);
    expect(release).toHaveBeenCalledTimes(1);
    leave();
    expect(release).toHaveBeenCalledTimes(2);
  });

  it('cannot be sent without a connection', () => {
    isOnline = false;
    openPage(atToilet);
    write('Das Papier ist leer');

    expect(sendButton()).toBeDisabled();
    expect(screen.getByText('Zum Melden brauchst du Netz.')).toBeInTheDocument();
  });
});
