/**
 * @jest-environment jsdom
 */
import { EmergencyComponent } from '@/features/emergency/components/emergency-component';
import type { ProcedureHandler } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';

let isOnline = true;

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
// the rich text of an opened card brings the converters of the whole site with it
jest.mock('@/features/payload-cms/components/content-blocks/lexical-rich-text-section', () => ({
  LexicalRichTextSection: (): null => null,
}));
jest.mock('next/navigation', () => ({ useRouter: (): object => ({ push: jest.fn() }) }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => 'authenticated' }));
jest.mock('@/hooks/use-online-status', () => ({
  useOnlineStatus: (): boolean => isOnline,
  recheckNetwork: jest.fn(),
}));

const card = { id: 'card', title: 'Verletzte Person', isNonMinifiable: false };
const fail: ProcedureHandler = () => {
  throw testTrpcError('INTERNAL_SERVER_ERROR');
};

const renderEmergency = (
  getEmergencyCards: ProcedureHandler,
  saved?: object[],
): ReturnType<typeof createTestTrpc> => {
  const testTrpc = createTestTrpc({
    'emergency.getEmergencyCards': getEmergencyCards,
    'emergency.getAlertSettings': fail,
  });
  if (saved !== undefined) {
    testTrpc.queryClient.setQueryData(
      testTrpc.trpc.emergency.getEmergencyCards.queryKey(),
      saved as never,
      { updatedAt: 1 },
    );
  }
  render(<EmergencyComponent />, { wrapper: testTrpc.wrapper });
  return testTrpc;
};

describe('EmergencyComponent', () => {
  afterEach(() => {
    isOnline = true;
    act(() => onlineManager.setOnline(true));
  });

  it('says that the cards could not be loaded, and still offers the alarm', async () => {
    renderEmergency(fail);

    expect(
      await screen.findByText('Die Notfallkarten konnten nicht geladen werden'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeEnabled();
    expect(screen.queryByText('Keine Notfallkarten gefunden')).toBeNull();
    expect(screen.getByText('Alarmieren')).toBeInTheDocument();
  });

  it('says that the phone is offline, and offers the call', () => {
    isOnline = false;
    act(() => onlineManager.setOnline(false));
    renderEmergency(() => [card]);

    expect(screen.getByText('Du bist offline')).toBeInTheDocument();
    expect(screen.queryByText('Keine Notfallkarten gefunden')).toBeNull();
    expect(screen.getByRole('link', { name: /112/ })).toHaveAttribute('href', 'tel:112');
  });

  it('says that there are no cards only when the server said so', async () => {
    renderEmergency(() => []);

    expect(await screen.findByText('Keine Notfallkarten gefunden')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
  });

  it('keeps the saved cards when the refresh fails', async () => {
    const { calls, queryClient, trpc } = renderEmergency(fail, [card]);

    await waitFor(() =>
      expect(queryClient.getQueryState(trpc.emergency.getEmergencyCards.queryKey())?.status).toBe(
        'error',
      ),
    );
    expect(calls.map((call) => call.path)).toContain('emergency.getEmergencyCards');
    expect(screen.getByText('Verletzte Person')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
  });
});
