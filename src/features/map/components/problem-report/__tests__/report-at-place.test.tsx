/**
 * @jest-environment jsdom
 */
import { Toaster } from '@/components/ui/toast';
import { AnnotationDetailsDrawer } from '@/features/map/components/map-annotations/annotation-details-drawer';
import type { CampMapAnnotationPoint, PlaceProblem } from '@/features/map/types/types';
import { ANNOTATION_DRAWER_ATTRIBUTE } from '@/features/map/utils/annotation-focus';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { handleLogin } from '@/utils/login-handler';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useSession } from 'next-auth/react';
import type React from 'react';

let forumEnabled: boolean;
// whether a topic of the user takes private conversations with its Kernteam
let allowsPrivateConversations: boolean;
let openPosts: unknown[];
let isOnline: boolean;
const createPost = jest.fn<unknown, [unknown]>();

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
// ESM only, and this test has no map
jest.mock('maplibre-gl', () => ({}));
jest.mock('next-auth/react', () => ({ useSession: jest.fn() }));
jest.mock('@/utils/login-handler', () => ({ handleLogin: jest.fn(() => true) }));
jest.mock('@/hooks/use-online-status', () => ({ useOnlineStatus: (): boolean => isOnline }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/hooks/use-star', () => ({
  useStar: (): object => ({ isStarred: (): boolean => false, toggleStar: jest.fn() }),
}));
jest.mock('@/features/map/components/map-annotations/sections/description-section', () => ({
  AnnotationDescriptionSection: (): null => null,
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

const problems: PlaceProblem[] = [
  {
    id: 'paper',
    label: 'Kein Papier',
    icon: 'empty',
    allLabels: ['Kein Papier', 'No paper', 'Plus de papier'],
  },
  { id: 'dirty', label: 'Verschmutzt', icon: 'dirty', allLabels: ['Verschmutzt', 'Dirty'] },
];

const toilet = {
  id: 'wc-nord',
  title: 'WC-Anlage Nord',
  openingHours: [],
  images: [],
  geometry: { coordinates: [8.301, 46.502] },
  problems,
} as unknown as CampMapAnnotationPoint;
const toiletWithoutProblems = { ...toilet, problems: undefined } as CampMapAnnotationPoint;

const reportOf = (title: string): object => ({
  id: 'post-1',
  title,
  status: 'IN_PROGRESS',
  likeCount: 37,
  likedByMe: false,
});

/** opens the place, with everything it asks the server for already loaded */
const openAs = (
  status: 'authenticated' | 'unauthenticated',
  annotation: CampMapAnnotationPoint = toilet,
): { closeDrawer: jest.Mock; showPlace: (place: CampMapAnnotationPoint) => void } => {
  jest.mocked(useSession).mockReturnValue({ status } as ReturnType<typeof useSession>);
  const dashboard = { featureFlags: { forumEnabled } };
  const topics = [
    { id: 'topic', name: 'Platz & Infrastruktur', isAdmin: false, allowsPrivateConversations },
  ];
  const settings = { moderationRequired: false };
  const postsHere = { items: openPosts };
  const { trpc, queryClient, wrapper } = createTestTrpc({
    'appContent.getDashboardConfig': () => dashboard,
    'forum.getForumTopicList': () => topics,
    'forum.getForumSettings': () => settings,
    'forum.getForumPostList': () => postsHere,
    'forum.createForumPost': createPost,
    'schedule.getScheduleEntries': () => [],
    'schedule.getMyQuartiere': () => [],
  });
  queryClient.setQueryData(
    trpc.appContent.getDashboardConfig.queryKey({ locale: 'de' }),
    dashboard as never,
  );
  queryClient.setQueryData(trpc.forum.getForumTopicList.queryKey({}), topics as never);
  queryClient.setQueryData(trpc.forum.getForumSettings.queryKey({}), settings as never);
  queryClient.setQueryData(
    trpc.forum.getForumPostList.queryKey({ annotationId: 'wc-nord', status: 'active', limit: 20 }),
    postsHere as never,
  );
  const closeDrawer = jest.fn();
  const drawerOf = (place: CampMapAnnotationPoint): React.ReactElement => (
    <>
      <AnnotationDetailsDrawer closeDrawer={closeDrawer} annotation={place} locale="de" />
      <Toaster locale="de" />
    </>
  );
  const { rerender } = render(drawerOf(annotation), { wrapper });
  return { closeDrawer, showPlace: (other) => rerender(drawerOf(other)) };
};

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const hrefOf = (name: string | RegExp): URL =>
  new URL(screen.getByRole('link', { name }).getAttribute('href') ?? '', 'http://localhost');

/** how far the sheet is pulled up */
const sheetHeight = (): string | undefined =>
  document.querySelector<HTMLElement>(`[${ANNOTATION_DRAWER_ATTRIBUTE}]`)?.style.height;

/** from the open place to the last step of a report about `problem` */
const chooseProblem = (problem: RegExp): void => {
  fireEvent.click(button(/Problem melden/));
  fireEvent.click(button(problem));
};

beforeEach(() => {
  jest.clearAllMocks();
  forumEnabled = true;
  allowsPrivateConversations = true;
  openPosts = [];
  isOnline = true;
  createPost.mockImplementation(() => ({ id: 'new-post', pending: false }));
});

describe('"Problem melden" at a place', () => {
  it('sends a guest to the login instead of sending a report', () => {
    openAs('unauthenticated');

    fireEvent.click(button(/Problem melden.*Cevi\.DB/));

    expect(handleLogin).toHaveBeenCalled();
    expect(button(/Verbinde…/)).toBeDisabled();
  });

  it('opens the form with the place filled in where the place has no usual problems', () => {
    openAs('authenticated', toiletWithoutProblems);

    const href = hrefOf(/Problem melden/);
    expect(href.pathname).toBe('/app/forum/new');
    expect(Object.fromEntries(href.searchParams)).toEqual(
      expect.objectContaining({
        annotation: 'wc-nord',
        label: 'WC-Anlage Nord',
        kind: 'PROBLEM',
        report: '1',
      }),
    );
  });

  it('says how many reports are open, and lists them', () => {
    openPosts = [reportOf('Kein Wasser bei der WC-Anlage Nord')];
    openAs('authenticated');

    expect(button(/Problem melden.*1/)).toBeInTheDocument();
    expect(screen.getByText('Kein Wasser bei der WC-Anlage Nord')).toBeInTheDocument();
    expect(button(/Ich auch/)).toBeInTheDocument();
  });

  it('opens the composer, switched to private, to write a Kernteam', () => {
    openAs('authenticated');

    const href = hrefOf('Kernteam privat schreiben');
    expect(href.pathname).toBe('/app/forum/new');
    expect(href.searchParams.get('private')).toBe('1');
    expect(href.searchParams.get('report')).toBeNull();
    expect(href.searchParams.get('annotation')).toBe('wc-nord');
  });

  it('offers no private conversation while none of the user’s topics takes one', () => {
    allowsPrivateConversations = false;
    openAs('authenticated');

    expect(button(/Problem melden/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Kernteam privat schreiben' })).toBeNull();
  });

  it.each([
    ['while the forum is off, since every report goes there', toilet, false],
    ['at a place that takes none', { ...toilet, enableSupportChat: false }, true],
  ])('offers no report %s', (_, annotation, enabled) => {
    forumEnabled = enabled;
    openAs('authenticated', annotation);

    expect(screen.queryByText(/Problem melden/)).toBeNull();
  });

  it('says that a report needs a connection', () => {
    isOnline = false;
    openAs('authenticated');

    expect(button(/Zum Melden brauchst du Netz/)).toBeDisabled();
  });
});

describe('reporting one of the usual problems', () => {
  it('sends the tapped problem with the place, and says who has it', async () => {
    const { closeDrawer } = openAs('authenticated');
    chooseProblem(/Kein Papier/);
    fireEvent.change(screen.getByRole('textbox', { name: /Was genau/ }), {
      target: { value: 'Die zweite Kabine von links' },
    });
    fireEvent.click(button('Melden'));

    const sent = await screen.findByRole('dialog', { name: 'Gemeldet' });
    expect(sent).toHaveTextContent(
      '«Kein Papier» bei WC-Anlage Nord ist beim Kernteam von «Platz & Infrastruktur».',
    );
    expect(createPost).toHaveBeenCalledTimes(1);
    expect(createPost).toHaveBeenCalledWith(
      expect.objectContaining({
        topicId: 'topic',
        kind: 'PROBLEM',
        title: 'Kein Papier',
        text: 'Die zweite Kabine von links',
        location: { longitude: 8.301, latitude: 46.502, annotationId: 'wc-nord' },
      }),
    );
    expect(hrefOf('Ansehen').pathname).toBe('/app/forum/new-post');
    fireEvent.click(within(sent).getByRole('button', { name: 'Fertig' }));
    expect(closeDrawer).toHaveBeenCalledTimes(1);
  });

  it('says that a report waits for its approval', async () => {
    createPost.mockImplementation(() => ({ id: 'new-post', pending: true }));
    openAs('authenticated');
    chooseProblem(/Verschmutzt/);
    fireEvent.click(button('Melden'));

    expect(await screen.findByText(/wartet auf die Freigabe/)).toBeInTheDocument();
  });

  it('keeps what was written when sending fails, and sends the same post again', async () => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
    createPost.mockImplementationOnce(() => {
      throw testTrpcError('INTERNAL_SERVER_ERROR');
    });
    openAs('authenticated');
    chooseProblem(/Kein Papier/);
    const details = screen.getByRole('textbox', { name: /Was genau/ });
    fireEvent.change(details, { target: { value: 'Beide Kabinen' } });
    fireEvent.click(button('Melden'));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(details).toHaveValue('Beide Kabinen');
    fireEvent.click(button('Melden'));
    await screen.findByRole('dialog', { name: 'Gemeldet' });

    const [first, second] = createPost.mock.calls.map(([input]) => input as { postId: string });
    expect(second?.postId).toBe(first?.postId);
    logged.mockRestore();
  });

  describe('and going on to another place before it arrived', () => {
    const showers = { ...toilet, id: 'duschen', title: 'Duschen' };

    /** sends a report, starts the next one, and lets the first one end */
    const reportTwice = async (end: 'arrives' | 'fails'): Promise<void> => {
      const answer = Promise.withResolvers<unknown>();
      createPost.mockReturnValueOnce(answer.promise);
      const { showPlace } = openAs('authenticated');
      chooseProblem(/Kein Papier/);
      fireEvent.click(button('Melden'));
      await waitFor(() => expect(createPost).toHaveBeenCalledTimes(1));
      showPlace(showers);
      chooseProblem(/Verschmutzt/);
      fireEvent.change(screen.getByRole('textbox', { name: /Was genau/ }), {
        target: { value: 'Der ganze Boden' },
      });
      if (end === 'arrives') answer.resolve({ id: 'new-post', pending: false });
      else answer.reject(testTrpcError('INTERNAL_SERVER_ERROR'));
    };

    it('keeps what is being written there, and says that the first one arrived', async () => {
      await reportTwice('arrives');

      expect(await screen.findByText('Gemeldet')).toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Verschmutzt' })).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: /Was genau/ })).toHaveValue('Der ganze Boden');
    });

    it('says that the first one failed', async () => {
      const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
      await reportTwice('fails');

      expect(await screen.findByRole('alert')).toHaveTextContent('Kein Papier');
      expect(screen.getByRole('textbox', { name: /Was genau/ })).toHaveValue('Der ganze Boden');
      logged.mockRestore();
    });
  });

  it('marks a problem that is reported, whatever language it was reported in', () => {
    openPosts = [reportOf('No paper')];
    openAs('authenticated');
    fireEvent.click(button(/Problem melden/));

    expect(button(/Kein Papier/)).toHaveTextContent('schon gemeldet');
    expect(button(/Verschmutzt/)).not.toHaveTextContent('schon gemeldet');

    fireEvent.click(button(/Kein Papier/));
    expect(screen.getByRole('link', { name: /No paper/ })).toHaveAttribute(
      'href',
      '/app/forum/post-1',
    );
    expect(button(/Ich auch/)).toBeInTheDocument();
  });

  it('starts another place, and the same one later, on its details', () => {
    const { showPlace } = openAs('authenticated');
    const atPeek = sheetHeight();
    fireEvent.click(button(/Problem melden/));
    expect(sheetHeight()).not.toBe(atPeek);

    showPlace({ ...toilet, id: 'duschen', title: 'Duschen' });
    expect(screen.getByRole('dialog', { name: 'Duschen' })).toBeInTheDocument();
    expect(sheetHeight()).toBe(atPeek);

    showPlace(toilet);
    expect(screen.getByRole('dialog', { name: 'WC-Anlage Nord' })).toBeInTheDocument();
  });

  it('leads to the form for anything else, and back to the place', async () => {
    openAs('authenticated');
    fireEvent.click(button(/Problem melden/));

    expect(hrefOf('Etwas anderes').searchParams.get('report')).toBe('1');
    expect(hrefOf('Etwas anderes').searchParams.get('annotation')).toBe('wc-nord');

    fireEvent.click(button(/Kein Papier/));
    fireEvent.click(button('Zurück'));
    expect(screen.getByRole('dialog', { name: 'Was ist los?' })).toBeInTheDocument();
    fireEvent.click(button('Zurück'));
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'WC-Anlage Nord' })).toBeInTheDocument(),
    );
    // the back button is gone, so the focus is on what led here
    expect(button(/Problem melden/)).toHaveFocus();
  });
});
