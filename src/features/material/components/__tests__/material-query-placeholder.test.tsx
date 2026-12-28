/**
 * @jest-environment jsdom
 */
import { MaterialQueryPlaceholder } from '@/features/material/components/material-query-placeholder';
import { useTRPC } from '@/trpc/client';
import type { ProcedureHandler } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('next-auth/react', () => ({ signIn: jest.fn() }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const Role: React.FC = () => {
  const trpc = useTRPC();
  const me = useQuery(trpc.material.getMe.queryOptions());
  return me.data === undefined ? <MaterialQueryPlaceholder query={me} /> : 'Übersicht';
};

const renderRole = (getMe: ProcedureHandler): void => {
  const { wrapper } = createTestTrpc({ 'material.getMe': getMe });
  render(<Role />, { wrapper });
};

describe('MaterialQueryPlaceholder', () => {
  afterEach(() => {
    act(() => onlineManager.setOnline(true));
  });

  it('offers to try again after a failure', async () => {
    let isUp = false;
    renderRole(() => {
      if (!isUp) throw testTrpcError('INTERNAL_SERVER_ERROR');
      return { isMaterialTeam: true };
    });
    expect(await screen.findByText('Das konnte nicht geladen werden')).toBeInTheDocument();

    isUp = true;
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('Übersicht')).toBeInTheDocument();
  });

  it('says that the phone is offline instead of loading forever', () => {
    act(() => onlineManager.setOnline(false));
    renderRole(() => ({ isMaterialTeam: true }));

    expect(screen.getByText('Du bist offline')).toBeInTheDocument();
  });

  it('offers no retry for what trying again does not change', async () => {
    renderRole(() => {
      throw testTrpcError('NOT_FOUND');
    });

    expect(await screen.findByText('Nicht gefunden.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
  });
});
