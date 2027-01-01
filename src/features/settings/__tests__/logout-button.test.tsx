/**
 * @jest-environment jsdom
 */

import { LogoutButton } from '@/features/settings/logout-button';
import { flushPersonalData } from '@/lib/flush-personal-data';
import { replaceLocation } from '@/utils/assign-location';
import { fetchSessionVerdict } from '@/utils/session-verdict';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { signOut } from 'next-auth/react';

jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));
jest.mock('next-auth/react', () => ({
  signOut: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/utils/session-verdict', () => ({
  fetchSessionVerdict: jest.fn(),
}));
const mockUnsubscribe = jest.fn<Promise<boolean>, []>();
jest.mock('@/utils/push-notifications/push-manager-utils', () => ({
  getPushSubscription: (): Promise<{ unsubscribe: () => Promise<boolean> }> =>
    Promise.resolve({ unsubscribe: mockUnsubscribe }),
}));
jest.mock('@/lib/flush-personal-data', () => ({
  flushPersonalData: jest.fn(),
}));
jest.mock('@/utils/assign-location', () => ({
  replaceLocation: jest.fn(),
}));

/** What the server says about the session while it cannot be reached. */
const noAnswer = undefined;

const setNavigatorOnline = (onLine: boolean): void => {
  Object.defineProperty(navigator, 'onLine', { value: onLine, configurable: true });
};

const renderLogoutButton = (): QueryClient => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(['chat', 'chats'], ['a chat of the signed-in user']);
  render(
    <QueryClientProvider client={queryClient}>
      <LogoutButton />
    </QueryClientProvider>,
  );
  return queryClient;
};

describe('LogoutButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    setNavigatorOnline(true);
    jest.mocked(fetchSessionVerdict).mockResolvedValue('expired');
    mockUnsubscribe.mockResolvedValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    setNavigatorOnline(true);
  });

  it('signs out, drops the cached data and leaves for the start page', async () => {
    const queryClient = renderLogoutButton();

    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));

    await waitFor(
      () => {
        expect(replaceLocation).toHaveBeenCalledWith('/');
      },
      { timeout: 3000 },
    );
    expect(flushPersonalData).toHaveBeenCalledWith({ clearCachedPages: true });
    expect(queryClient.getQueryData(['chat', 'chats'])).toBeUndefined();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  });

  it('leaves as signed out although the push subscription of the browser cannot be ended', async () => {
    mockUnsubscribe.mockRejectedValue(new Error('the push service does not answer'));
    renderLogoutButton();

    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));

    await waitFor(
      () => {
        expect(replaceLocation).toHaveBeenCalledWith('/');
      },
      { timeout: 3000 },
    );
  });

  it('leaves as signed out when only the answer of the server was lost', async () => {
    jest.mocked(signOut).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderLogoutButton();

    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));

    await waitFor(
      () => {
        expect(replaceLocation).toHaveBeenCalledWith('/');
      },
      { timeout: 3000 },
    );
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  });

  it('says a logout needs a connection and keeps everything while offline', async () => {
    setNavigatorOnline(false);
    const queryClient = renderLogoutButton();

    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Abmelden geht nur mit Verbindung');
    expect(screen.getByRole('button', { name: 'Abmelden' })).toBeEnabled();
    expect(signOut).not.toHaveBeenCalled();
    expect(flushPersonalData).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(['chat', 'chats'])).toEqual(['a chat of the signed-in user']);
    expect(replaceLocation).not.toHaveBeenCalled();
  });

  it('says so too, and keeps push on, when the sign out does not reach the server', async () => {
    jest.mocked(signOut).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    jest.mocked(fetchSessionVerdict).mockResolvedValue(noAnswer);
    const queryClient = renderLogoutButton();

    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Abmelden geht nur mit Verbindung');
    expect(flushPersonalData).not.toHaveBeenCalled();
    expect(mockUnsubscribe).not.toHaveBeenCalled();
    // kept, and asked for again: a 401 then tells a lost answer from a logout that never arrived
    expect(queryClient.getQueryData(['chat', 'chats'])).toEqual(['a chat of the signed-in user']);
    expect(queryClient.getQueryState(['chat', 'chats'])?.isInvalidated).toBe(true);
    expect(replaceLocation).not.toHaveBeenCalled();
  });
});
