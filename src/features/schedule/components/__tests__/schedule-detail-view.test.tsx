/**
 * @jest-environment jsdom
 */

import { ScheduleEntriesProvider } from '@/context/schedule-entries-context';
import { ScheduleDetailView } from '@/features/schedule/components/schedule-detail-view';
import { scheduleEntriesCollection } from '@/lib/tanstack-db';
import type { ProcedureHandler, TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'https://app.example' },
}));
const replace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: (): { replace: jest.Mock; back: jest.Mock } => ({ replace, back: jest.fn() }),
  usePathname: (): string => '/app/schedule',
  useSearchParams: (): URLSearchParams => new URLSearchParams(),
}));
jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));
// before the camp, when the app still marks what is provisional
jest.mock('@/hooks/use-now', () => ({
  useNow: (): Date => new Date('2027-05-20T12:00:00Z'),
}));
jest.mock('@/hooks/use-online-status', () => ({
  recheckNetwork: jest.fn(),
  useOnlineStatus: (): boolean => true,
}));

// the app shell and the parts of the page that have data of their own
jest.mock('@/components/header/hide-header-context', () => ({
  SetHideHeader: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/schedule-edit-header-actions', () => ({
  ScheduleEditHeaderActions: (): React.ReactNode => <></>,
}));
jest.mock('@/features/schedule/components/schedule-detail-content', () => ({
  ScheduleDetailContent: ({
    entry,
    slotEntry,
    isOff,
    isProvisional,
  }: {
    entry: { title: string; quartiere: { name: string }[] };
    slotEntry?: { title: string };
    isOff: boolean;
    isProvisional: boolean;
  }): React.ReactNode => (
    <>
      <h1>{entry.title}</h1>
      <p>In der Liste: {slotEntry?.title}</p>
      {isOff && <p>Abgesagt</p>}
      {isProvisional && <p>Provisorisch</p>}
      <p>{entry.quartiere.map(({ name }) => name).join(', ')}</p>
    </>
  ),
}));

const blockAt = (id: string, title: string, quartierId?: string): Record<string, unknown> => ({
  id,
  title,
  description: null,
  timeslot: { date: '2027-07-26T12:00:00.000Z', time: '10:00 - 11:00' },
  quartiere: quartierId === undefined ? [] : [{ id: quartierId, name: quartierId }],
});
const blocks = [blockAt('open', 'Ballspiele'), blockAt('other', 'Tagesschluss')];

const DELETED = 'Diesen Block gibt es nicht mehr';

/** Opens a block the phone holds both offline copies of, restored from an earlier visit. */
const openStoredBlock = async (
  getById: ProcedureHandler,
  {
    stored = blocks,
    getScheduleEntries = (): unknown => stored,
    myQuartiere = [],
  }: {
    stored?: Record<string, unknown>[];
    getScheduleEntries?: ProcedureHandler;
    myQuartiere?: { id: string; name: string }[];
  } = {},
): Promise<TestTrpc> => {
  await scheduleEntriesCollection.preload();
  const known = [...scheduleEntriesCollection.state.keys()];
  if (known.length > 0) scheduleEntriesCollection.delete(known);
  scheduleEntriesCollection.insert(stored as never);

  const testTrpc = createTestTrpc({
    'schedule.getById': getById,
    'schedule.getScheduleEntries': getScheduleEntries,
    'schedule.getMyQuartiere': () => myQuartiere,
    'schedule.getCourseStatus': () => null,
    'schedule.getLeaderNotes': () => null,
    'schedule.getLeaderAccess': () => false,
  });
  const { queryClient, trpc, wrapper: Trpc } = testTrpc;
  queryClient.setQueryData(trpc.schedule.getScheduleEntries.queryKey(), stored as never, {
    updatedAt: Date.now() - 20 * 60 * 1000,
  });
  queryClient.setQueryData(trpc.schedule.getMyQuartiere.queryKey(), myQuartiere as never);
  render(
    <Trpc>
      <ScheduleEntriesProvider>
        <ScheduleDetailView id="open" />
      </ScheduleEntriesProvider>
    </Trpc>,
  );
  return testTrpc;
};

const listedIds = ({ queryClient, trpc }: TestTrpc): string[] | undefined =>
  queryClient.getQueryData(trpc.schedule.getScheduleEntries.queryKey())?.map((entry) => entry.id);

const expectStoredBlock = (testTrpc: TestTrpc): void => {
  expect(screen.getByRole('heading', { name: 'Ballspiele' })).toBeInTheDocument();
  expect(screen.queryByText(DELETED)).toBeNull();
  expect(listedIds(testTrpc)).toEqual(['open', 'other']);
  expect(scheduleEntriesCollection.has('open')).toBe(true);
};

const fail = (): never => {
  throw testTrpcError('INTERNAL_SERVER_ERROR');
};
const never = (): Promise<never> => new Promise(() => {});

describe('ScheduleDetailView', () => {
  beforeAll(() => {
    // jsdom has no navigation timing
    performance.getEntriesByType = (): PerformanceEntryList => [];
  });
  afterEach(() => {
    act(() => onlineManager.setOnline(true));
    replace.mockClear();
  });

  describe('for a block the server no longer has', () => {
    it('says so in place of the stored block, with the way to the programme', async () => {
      await openStoredBlock(() => null);

      expect(await screen.findByText(DELETED)).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Ballspiele' })).toBeNull();
      act(() => screen.getByRole('button', { name: 'Zum Programm' }).click());
      expect(replace).toHaveBeenCalledWith('/app/schedule');
    });

    it('drops it from both offline copies, also when the list still brings it', async () => {
      // the first list after an edit is the one from before it
      const testTrpc = await openStoredBlock(() => null, { getScheduleEntries: () => blocks });

      await screen.findByText(DELETED);
      await waitFor(() => expect(listedIds(testTrpc)).toEqual(['other']));
      expect([...scheduleEntriesCollection.state.keys()]).toEqual(['other']);
    });

    it('says so after the connection came back, too', async () => {
      act(() => onlineManager.setOnline(false));
      await openStoredBlock(() => null);
      expect(screen.getByRole('heading', { name: 'Ballspiele' })).toBeInTheDocument();

      act(() => onlineManager.setOnline(true));

      expect(await screen.findByText(DELETED)).toBeInTheDocument();
    });

    it('does not move on to the slot of another Quartier', async () => {
      const slots = [
        blockAt('open', 'Ballspiele', 'einhorn'),
        blockAt('own', 'Ballspiele', 'phoenix'),
      ];
      const testTrpc = await openStoredBlock(
        (input) => ((input as { id: string }).id === 'own' ? null : slots[0]),
        { stored: slots, myQuartiere: [{ id: 'phoenix', name: 'phoenix' }] },
      );

      await screen.findByText(DELETED);
      await waitFor(() => expect(listedIds(testTrpc)).toEqual(['open']));
      expect(screen.getByText(DELETED)).toBeInTheDocument();
    });

    it('waits for the answer about the own slot when the list drops it first', async () => {
      const slots = [
        blockAt('open', 'Ballspiele', 'einhorn'),
        blockAt('own', 'Ballspiele', 'phoenix'),
      ];
      let answerOwn: (() => void) | undefined;
      const testTrpc = await openStoredBlock(
        (input) =>
          (input as { id: string }).id === 'own'
            ? new Promise((resolve) => {
                answerOwn = (): void => resolve(null);
              })
            : slots[0],
        {
          stored: slots,
          getScheduleEntries: () => [slots[0]],
          myQuartiere: [{ id: 'phoenix', name: 'phoenix' }],
        },
      );
      await waitFor(() => expect(listedIds(testTrpc)).toEqual(['open']));
      expect(screen.queryByText('einhorn')).toBeNull();

      act(() => answerOwn?.());

      expect(await screen.findByText(DELETED)).toBeInTheDocument();
    });
  });

  it('stays on the own slot when the slot the link names is deleted', async () => {
    const slots = [
      blockAt('open', 'Ballspiele', 'einhorn'),
      blockAt('own', 'Ballspiele', 'phoenix'),
    ];
    const testTrpc = await openStoredBlock(
      (input) => ((input as { id: string }).id === 'own' ? slots[1] : null),
      {
        stored: slots,
        getScheduleEntries: () => [slots[1]],
        myQuartiere: [{ id: 'phoenix', name: 'phoenix' }],
      },
    );
    await waitFor(() => expect(listedIds(testTrpc)).toEqual(['own']));

    expect(screen.getByText('phoenix')).toBeInTheDocument();
    expect(screen.queryByText(DELETED)).toBeNull();
  });

  describe('when the list and the block disagree about a cancellation', () => {
    const before = { ...blocks[0], updatedAt: '2027-07-25T07:00:00.000Z' };
    const cancelled = {
      ...blocks[0],
      cancelledAt: '2027-07-25T08:00:00.000Z',
      updatedAt: '2027-07-25T08:00:00.000Z',
    };
    const reinstated = { ...blocks[0], updatedAt: '2027-07-25T09:00:00.000Z' };

    it('believes the block when it was saved after the list', async () => {
      await openStoredBlock(() => cancelled, { stored: [before], getScheduleEntries: never });

      expect(await screen.findByText('Abgesagt')).toBeInTheDocument();
    });

    it('takes the mark away when the newer block takes place again', async () => {
      await openStoredBlock(() => reinstated, { stored: [cancelled], getScheduleEntries: never });
      expect(screen.getByText('Abgesagt')).toBeInTheDocument();

      await waitFor(() => expect(screen.queryByText('Abgesagt')).toBeNull());
    });

    it('keeps the mark when an older list arrives after the block', async () => {
      const { queryClient, trpc } = await openStoredBlock(() => cancelled, {
        stored: [before],
        getScheduleEntries: never,
      });
      await screen.findByText('Abgesagt');

      act(() => {
        queryClient.setQueryData(trpc.schedule.getScheduleEntries.queryKey(), [
          { ...before, title: 'Ballspiele, alte Liste' },
          blocks[1],
        ] as never);
      });

      expect(await screen.findByText('In der Liste: Ballspiele, alte Liste')).toBeInTheDocument();
      expect(screen.getByText('Abgesagt')).toBeInTheDocument();
    });

    it('believes the list when the stored block is older, as offline', async () => {
      act(() => onlineManager.setOnline(false));
      const { queryClient, trpc } = await openStoredBlock(never, { stored: [cancelled] });

      act(() => {
        queryClient.setQueryData(trpc.schedule.getById.queryKey({ id: 'open' }), {
          ...before,
          title: 'Ballspiele von gestern',
        } as never);
      });

      // the page shows the stored block, and still the cancellation it does not know of
      expect(
        await screen.findByRole('heading', { name: 'Ballspiele von gestern' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Abgesagt')).toBeInTheDocument();
    });
  });

  it('says that a block is provisional until the newer copy is confirmed', async () => {
    const provisional = {
      ...blocks[0],
      confirmationStatus: 'provisional',
      updatedAt: '2027-05-10T07:00:00.000Z',
    };
    const confirmed = {
      ...blocks[0],
      confirmationStatus: 'confirmed',
      updatedAt: '2027-05-12T07:00:00.000Z',
    };
    await openStoredBlock(() => confirmed, { stored: [provisional], getScheduleEntries: never });
    expect(screen.getByText('Provisorisch')).toBeInTheDocument();

    await waitFor(() => expect(screen.queryByText('Provisorisch')).toBeNull());
  });

  describe('without an answer', () => {
    it('keeps the stored block when the server fails', async () => {
      const testTrpc = await openStoredBlock(fail, { getScheduleEntries: fail });
      const { queryClient, trpc } = testTrpc;
      await waitFor(() =>
        expect(
          queryClient.getQueryState(trpc.schedule.getById.queryKey({ id: 'open' }))?.status,
        ).toBe('error'),
      );

      expectStoredBlock(testTrpc);
    });

    it('keeps the stored block while the answer is on its way', async () => {
      const testTrpc = await openStoredBlock(never, { getScheduleEntries: never });
      await waitFor(() =>
        expect(testTrpc.calls.map(({ path }) => path)).toContain('schedule.getById'),
      );

      expectStoredBlock(testTrpc);
    });

    it('keeps the stored block offline', async () => {
      act(() => onlineManager.setOnline(false));
      const testTrpc = await openStoredBlock(() => null);

      expectStoredBlock(testTrpc);
    });
  });
});
