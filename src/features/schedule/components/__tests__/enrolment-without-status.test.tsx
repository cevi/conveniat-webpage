/**
 * @jest-environment jsdom
 */

import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import type { CourseStatusShared } from '@/features/schedule/api/get-course-statuses';
import { createTestTrpc } from '@/trpc/test-trpc';
import type { Locale } from '@/types/types';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

let mockLocale: Locale = 'de';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('next-auth/react', () => ({
  useSession: (): { status: string } => ({ status: 'authenticated' }),
}));
jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => mockLocale,
}));
jest.mock('@/hooks/use-online-status', () => {
  const { onlineManager: manager } =
    jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  return {
    useOnlineStatus: (): boolean =>
      useSyncExternalStore(
        (listener) => manager.subscribe(listener),
        () => manager.isOnline(),
      ),
  };
});
jest.mock('@/hooks/use-star', () => ({
  useStar: (): unknown => ({ isStarred: (): boolean => false, toggleStar: jest.fn() }),
}));
jest.mock('@/features/schedule/components/schedule-story-rows', () => ({
  ScheduleStoryRows: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/schedule-detail-actions', () => ({
  ScheduleDetailActions: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/schedule-mini-map', () => ({
  mapCenterOf: (): undefined => undefined,
  ScheduleMiniMap: (): React.ReactNode => <></>,
}));
jest.mock('@/features/payload-cms/components/content-blocks/lexical-rich-text-section', () => ({
  LexicalRichTextSection: (): React.ReactNode => <></>,
}));
jest.mock('@/components/ui/markdown-editor', () => ({
  MarkdownEditor: (): React.ReactNode => <></>,
}));

import { ScheduleDetailContent } from '@/features/schedule/components/schedule-detail-content';

const offlineTexts: Record<Locale, string> = {
  de: 'Du bist offline. Anmeldung nicht möglich.',
  en: 'You are offline. Enrollment unavailable.',
  fr: 'Vous êtes hors ligne. Inscription impossible.',
};

const workshop = {
  id: 'workshop-1',
  title: 'Workshop Feuermachen',
  timeslot: { date: '2100-07-27', time: '09:00 - 11:00' },
  enable_enrolment: true,
} as unknown as CampScheduleEntry;

const statusOf = (enrolledCount: number): CourseStatusShared => ({
  enrolledCount,
  maxParticipants: 12,
  enableEnrolment: true,
  hideList: false,
  chatId: undefined,
});

type Test = ReturnType<typeof createTestTrpc>;

/** A phone whose requests wait while it is offline, and are answered once it is not. */
const createPhone = (): Test =>
  createTestTrpc({
    'schedule.getCourseStatuses': () => ({ 'workshop-1': statusOf(3) }),
    'schedule.getMyEnrollments': () => [],
  });

const openPage = ({ wrapper }: Test, entry: CampScheduleEntry = workshop): void => {
  render(<ScheduleDetailContent entry={entry} locale={mockLocale} />, { wrapper });
};

/** What the offline download leaves on the phone: the statuses of many courses in one answer. */
const download = (
  { queryClient, trpc }: Test,
  enrolments: string[],
  enrolledCount = 3,
  others = ['workshop-2'],
  updatedAt = Date.now(),
): void => {
  const courseIds = ['workshop-1', ...others];
  queryClient.setQueryData(
    trpc.schedule.getCourseStatuses.queryKey({ courseIds }),
    Object.fromEntries(courseIds.map((id) => [id, statusOf(enrolledCount)])),
    { updatedAt },
  );
  queryClient.setQueryData(trpc.schedule.getMyEnrollments.queryKey(), enrolments);
};

describe('the enrolment on the page of a workshop never opened before', () => {
  beforeEach(() => {
    mockLocale = 'de';
  });
  afterEach(() => {
    act(() => onlineManager.setOnline(true));
  });

  it.each(['de', 'en', 'fr'] as const)('says offline why it cannot be used (%s)', (locale) => {
    mockLocale = locale;
    onlineManager.setOnline(false);
    openPage(createPhone());

    expect(screen.getByText(offlineTexts[locale])).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows offline what the download knows', () => {
    onlineManager.setOnline(false);
    const test = createPhone();
    download(test, ['workshop-1']);
    openPage(test);

    expect(screen.getByText('Angemeldet')).toBeInTheDocument();
    expect(screen.getByText('9 von 12 Plätzen frei')).toBeInTheDocument();
  });

  it('takes the newest of the cached answers', () => {
    onlineManager.setOnline(false);
    const test = createPhone();
    download(test, [], 4);
    // cached later, but an older answer
    download(test, [], 12, ['workshop-3'], Date.now() - 60_000);
    openPage(test);

    expect(screen.getByText('8 von 12 Plätzen frei')).toBeInTheDocument();
  });

  it('says that the user is enrolled when only that is known', () => {
    onlineManager.setOnline(false);
    const test = createPhone();
    test.queryClient.setQueryData(test.trpc.schedule.getMyEnrollments.queryKey(), ['workshop-1']);
    openPage(test);

    expect(screen.getByText('Angemeldet')).toBeInTheDocument();
    expect(screen.getByText(offlineTexts.de)).toBeInTheDocument();
  });

  it('offers the enrolment by itself once the connection is back', async () => {
    onlineManager.setOnline(false);
    openPage(createPhone());
    expect(screen.getByText(offlineTexts.de)).toBeInTheDocument();

    act(() => onlineManager.setOnline(true));

    expect(await screen.findByRole('button', { name: 'Einschreiben' })).toBeEnabled();
    expect(screen.queryByText(offlineTexts.de)).toBeNull();
  });

  it('says that the server failed, and tries again', async () => {
    let isDown = true;
    const answer = (data: unknown) => (): unknown => {
      if (isDown) throw new Error('503');
      return data;
    };
    openPage(
      createTestTrpc({
        'schedule.getCourseStatuses': answer({ 'workshop-1': statusOf(3) }),
        'schedule.getMyEnrollments': answer(['workshop-1']),
      }),
    );
    // no word about a problem while the answer is on its way
    expect(screen.queryByRole('status')).toBeNull();
    expect(
      await screen.findByText('Anmeldestatus konnte nicht geladen werden.'),
    ).toBeInTheDocument();

    isDown = false;
    fireEvent.click(await screen.findByRole('button', { name: 'Erneut versuchen' }));

    expect(await screen.findByText('Angemeldet')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('stays enrolled when leaving fails offline', async () => {
    onlineManager.setOnline(false);
    const test = createTestTrpc({
      'schedule.unenrollFromCourse': () => {
        throw new Error('Failed to fetch');
      },
      'schedule.getCourseStatuses': () => ({ 'workshop-1': statusOf(3) }),
      'schedule.getMyEnrollments': () => ['workshop-1'],
    });
    download(test, ['workshop-1']);
    openPage(test);

    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Angemeldet')).toBeInTheDocument();
    expect(screen.getByText('9 von 12 Plätzen frei')).toBeInTheDocument();
  });

  it('shows nothing for a block without enrolment', async () => {
    const test = createTestTrpc({
      'schedule.getCourseStatuses': () => ({
        'workshop-1': { ...statusOf(0), enableEnrolment: false },
      }),
      'schedule.getMyEnrollments': () => [],
    });
    onlineManager.setOnline(false);
    openPage(test, { ...workshop, enable_enrolment: false });
    expect(screen.queryByText('Anmeldung')).toBeNull();

    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(test.queryClient.isFetching()).toBe(0));
    expect(screen.queryByText('Anmeldung')).toBeNull();
  });
});
