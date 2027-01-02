/**
 * @jest-environment jsdom
 */

import { OfflineBanner, OfflineNoteProvider, SetOfflineNote } from '@/components/offline-banner';
import { useProgrammeAgeText } from '@/features/schedule/hooks/use-programme-age-text';
import type { TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import { act, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
let isOnline = false;
jest.mock('@/hooks/use-online-status', () => ({ useOnlineStatus: (): boolean => isOnline }));

const now = new Date('2027-07-29T14:00:00.000Z');
const at = (iso: string): number => Date.parse(iso);
const block = {
  id: 'block-1',
  title: 'Geländespiel',
  timeslot: { date: '2027-07-29T12:00:00.000Z', time: '09:00 - 10:30' },
};

const Page: React.FC<{ blockId?: string }> = ({ blockId }) => (
  <SetOfflineNote note={useProgrammeAgeText('de', blockId)} />
);

const show = async ({ wrapper: Wrapper }: TestTrpc, blockId?: string): Promise<void> => {
  render(
    <Wrapper>
      <OfflineNoteProvider>
        <OfflineBanner locale="de" />
        <Page {...(blockId === undefined ? {} : { blockId })} />
      </OfflineNoteProvider>
    </Wrapper>,
  );
  await act(async () => {
    await Promise.resolve();
  });
};

const cacheList = ({ trpc, queryClient }: TestTrpc, updatedAt: number): void => {
  queryClient.setQueryData(trpc.schedule.getScheduleEntries.queryKey(), [block] as never, {
    updatedAt,
  });
};

describe('the age of the programme in the offline banner', () => {
  let server: TestTrpc;

  beforeEach(() => {
    jest.useFakeTimers({ now, doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] });
    globalThis.ResizeObserver = class {
      readonly callback: ResizeObserverCallback;
      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
      }
      observe(): void {}
      disconnect(): void {}
      unobserve(): void {}
    };
    isOnline = false;
    server = createTestTrpc();
  });

  afterEach(() => {
    server.queryClient.clear();
    jest.useRealTimers();
  });

  it('says when the server sent the list, not when the phone restored it', async () => {
    cacheList(server, at('2027-07-28T12:05:00.000Z'));
    await show(server);
    expect(screen.getByRole('status')).toHaveTextContent('Du bist offline');
    expect(screen.getByRole('status')).toHaveTextContent('Stand: gestern, 14:05');
  });

  it('says nothing while there is no programme', async () => {
    await show(server);
    expect(screen.getByRole('status')).toHaveTextContent(/^Du bist offline$/);
  });

  it('takes the older of the list and the block shown', async () => {
    cacheList(server, at('2027-07-29T12:05:00.000Z'));
    server.queryClient.setQueryData(
      server.trpc.schedule.getById.queryKey({ id: block.id }),
      block as never,
      { updatedAt: at('2027-07-29T08:00:00.000Z') },
    );
    await show(server, block.id);
    expect(screen.getByRole('status')).toHaveTextContent('Stand: heute, 10:00');
  });

  it('shows nothing with a connection', async () => {
    isOnline = true;
    cacheList(server, at('2027-07-28T12:05:00.000Z'));
    await show(server);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText(/Stand/)).toBeNull();
  });
});
