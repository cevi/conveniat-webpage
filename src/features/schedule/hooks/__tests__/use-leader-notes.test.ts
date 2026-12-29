/**
 * @jest-environment jsdom
 */

import { useLeaderNotes, useSavedLeaderNotes } from '@/features/schedule/hooks/use-leader-notes';
import type { ProcedureHandler, TestTrpc } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-online-status', () => ({
  useOnlineStatus: (): boolean => onlineManager.isOnline(),
}));

const HOUR = 60 * 60 * 1000;
const saved = { 'entry-1': { safety: 'Helm tragen.' } };
let server: TestTrpc;

/** A phone with the given answers of the server, and what an earlier session left in its cache. */
const phone = (
  handlers: Record<string, ProcedureHandler>,
  cache: {
    isLeader?: boolean;
    list?: Partial<typeof saved> | null | undefined;
    own?: typeof saved | null;
  } = {},
): void => {
  server = createTestTrpc({ 'schedule.getLeaderAccess': () => cache.isLeader, ...handlers });
  const { trpc, queryClient } = server;
  queryClient.setQueryData(trpc.schedule.getLeaderAccess.queryKey(), cache.isLeader);
  queryClient.setQueryData(trpc.schedule.getLeaderNotesList.queryKey(), cache.list, {
    updatedAt: Date.now() - HOUR,
  });
  queryClient.setQueryData(
    trpc.schedule.getLeaderNotes.queryKey({ id: 'entry-1' }),
    cache.own?.['entry-1'],
    { updatedAt: Date.now() - 2 * HOUR },
  );
};

const openBlock = (hasLeaderSection = true): { current: ReturnType<typeof useLeaderNotes> } =>
  renderHook(() => useLeaderNotes('entry-1', hasLeaderSection, true), { wrapper: server.wrapper })
    .result;

afterEach(() => {
  server.queryClient.clear();
  onlineManager.setOnline(true);
});

describe('useLeaderNotes offline', () => {
  beforeEach(() => {
    onlineManager.setOnline(false);
  });

  it('shows the downloaded notes of a block that was never opened', () => {
    phone({}, { isLeader: true, list: saved });

    expect(openBlock().current).toMatchObject({
      leaderNotes: { safety: 'Helm tragen.' },
      missingLeaderNotes: undefined,
    });
  });

  it('tells a leader without a download that the notes are missing', () => {
    phone({}, { isLeader: true });

    expect(openBlock().current.missingLeaderNotes).toBe('offline');
  });

  it('tells a leader that a block added after the download has notes', () => {
    phone({}, { isLeader: true, list: {} });

    expect(openBlock().current.missingLeaderNotes).toBe('offline');
  });

  it.each([undefined, {}])('says nothing about a block without notes', (list) => {
    phone({}, { isLeader: true, list });

    expect(openBlock(false).current.missingLeaderNotes).toBeUndefined();
  });

  it.each([
    ['a participant', { isLeader: false }],
    ['a participant with a download', { isLeader: false, list: null }],
    ['somebody it knows nothing about', {}],
  ])('gives %s neither notes nor a hint', (_who, cache) => {
    phone({}, cache);

    const { current } = openBlock();
    expect(current.leaderNotes ?? undefined).toBeUndefined();
    expect(current.missingLeaderNotes).toBeUndefined();
  });

  it('hides the notes of an opened block once a later answer took the right away', () => {
    phone({}, { isLeader: false, list: null, own: saved });

    expect(openBlock().current.leaderNotes).toBeNull();
  });

  it('loads the notes once the connection is back', async () => {
    phone({ 'schedule.getLeaderNotes': () => ({ safety: 'Neu.' }) }, { isLeader: true });
    const result = openBlock();
    expect(result.current.missingLeaderNotes).toBe('offline');

    act(() => onlineManager.setOnline(true));

    await waitFor(() => expect(result.current.leaderNotes).toEqual({ safety: 'Neu.' }));
    expect(result.current.missingLeaderNotes).toBeUndefined();
  });
});

describe('useLeaderNotes online', () => {
  it('replaces the downloaded notes with an edit made since', async () => {
    const edited = { safety: 'Helm und Handschuhe tragen.' };
    phone(
      {
        'schedule.getLeaderNotes': () => edited,
        'schedule.getLeaderNotesList': () => ({ 'entry-1': edited }),
      },
      { isLeader: true, list: saved },
    );
    const result = openBlock();

    await waitFor(() => expect(result.current.leaderNotes).toEqual(edited));
  });

  it('says that the notes could not be loaded', async () => {
    phone(
      {
        'schedule.getLeaderNotes': () => {
          throw new Error('503');
        },
      },
      { isLeader: true },
    );
    const result = openBlock();

    await waitFor(() => expect(result.current.missingLeaderNotes).toBe('error'));
  });
});

describe('useSavedLeaderNotes', () => {
  it('asks for nothing on a phone without a download', () => {
    phone({}, { isLeader: true });
    renderHook(() => useSavedLeaderNotes(), { wrapper: server.wrapper });

    expect(server.calls).toEqual([]);
  });

  it('drops the downloaded notes once the server no longer hands them out', async () => {
    phone({ 'schedule.getLeaderNotesList': () => null }, { isLeader: true, list: saved });
    const { result } = renderHook(() => useSavedLeaderNotes(), { wrapper: server.wrapper });

    await waitFor(() => expect(result.current.data).toBeNull());
  });
});
