/**
 * @jest-environment jsdom
 */
import { ChatCreationGate } from '@/features/chat/components/chat-overview-view/chat-creation-gate';
import type { ProcedureHandler } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const pausedText = 'Die Chat-Erstellung ist derzeit von Administratoren pausiert.';

const renderGate = (checkCapability: ProcedureHandler, retry = 0): void => {
  const { wrapper, queryClient } = createTestTrpc({ 'chat.checkCapability': checkCapability });
  queryClient.setDefaultOptions({ queries: { retry, retryDelay: 0 } });
  render(<ChatCreationGate>Neuer Chat</ChatCreationGate>, { wrapper });
};

describe('ChatCreationGate', () => {
  afterEach(() => {
    act(() => onlineManager.setOnline(true));
  });

  it('does not blame the admins when the request failed', async () => {
    renderGate(() => {
      throw testTrpcError('INTERNAL_SERVER_ERROR');
    });

    expect(await screen.findByText('Das konnte nicht geladen werden')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeEnabled();
    expect(screen.queryByText(pausedText)).toBeNull();
  });

  it('does not blame the admins when the phone is offline', async () => {
    act(() => onlineManager.setOnline(false));
    // the service worker is asked once even offline; the retry then waits for the network
    renderGate(() => {
      if (!onlineManager.isOnline()) throw testTrpcError('INTERNAL_SERVER_ERROR');
      return true;
    }, 1);

    expect(await screen.findByText('Du bist offline')).toBeInTheDocument();
    expect(screen.queryByText(pausedText)).toBeNull();
  });

  it('says that chat creation is paused when it is', async () => {
    renderGate(() => false);

    expect(await screen.findByText(pausedText)).toBeInTheDocument();
    expect(screen.queryByText('Neuer Chat')).toBeNull();
  });
});
