/** @jest-environment jsdom */

import { LoginGate } from '@/components/login/login-gate';
import { RememberLogin } from '@/components/login/remember-login';
import { clearPersonalPreferences, writePreference } from '@/lib/preferences';
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';

const mockUseSession = jest.fn();
const mockFetchSessionVerdict = jest.fn();
const mockUseOnlineStatus = jest.fn();
const mockLogin = jest.fn();
jest.mock('next-auth/react', () => ({ useSession: (): unknown => mockUseSession() }));
jest.mock('@/utils/session-verdict', () => ({
  fetchSessionVerdict: (): unknown => mockFetchSessionVerdict(),
}));
jest.mock('@/hooks/use-online-status', () => ({
  useOnlineStatus: (): unknown => mockUseOnlineStatus(),
  recheckNetwork: jest.fn(),
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/hooks/use-login', () => ({
  useLogin: (): unknown => ({ login: mockLogin, isConnecting: false }),
}));

const nobody = { data: null, status: 'unauthenticated', update: jest.fn() };
const somebody = { data: { user: { uuid: 'u' } }, status: 'authenticated', update: jest.fn() };

const openChats = async (): Promise<ReturnType<typeof render>> => {
  const view = render(
    <>
      <RememberLogin />
      <LoginGate page="chat">my chats</LoginGate>
    </>,
  );
  await act(async () => {});
  return view;
};

describe('a page that needs a login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearPersonalPreferences({ isLogout: true });
    mockUseSession.mockReturnValue(nobody);
    mockUseOnlineStatus.mockReturnValue(true);
    mockFetchSessionVerdict.mockResolvedValue('expired');
  });

  it('shows a guest the login, which leads back to the open page', async () => {
    await openChats();

    expect(screen.queryByText('my chats')).not.toBeInTheDocument();
    expect(screen.getByText('Melde dich an, um zu chatten')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Anmelden mit Cevi.DB' }));
    expect(mockLogin).toHaveBeenCalledWith();
  });

  it('offers a guest without signal no login', async () => {
    mockUseOnlineStatus.mockReturnValue(false);
    await openChats();

    expect(screen.getByText('Zum Anmelden brauchst du Empfang')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Anmelden mit Cevi.DB' })).not.toBeInTheDocument();
  });

  it('does not take a server that does not answer for a guest', async () => {
    mockFetchSessionVerdict.mockReturnValue(Promise.resolve());
    await openChats();

    expect(screen.getByText('Der Server antwortet gerade nicht')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Anmelden mit Cevi.DB' })).not.toBeInTheDocument();
  });

  it('shows the page to somebody who is logged in, and remembers them without signal', async () => {
    mockUseSession.mockReturnValue(somebody);
    const { unmount } = await openChats();
    expect(screen.getByText('my chats')).toBeVisible();
    unmount();

    mockUseSession.mockReturnValue(nobody);
    mockUseOnlineStatus.mockReturnValue(false);
    await openChats();
    expect(screen.getByText('my chats')).toBeVisible();
  });

  it('asks for the login again once the session has expired and was cleaned up', async () => {
    writePreference('has-logged-in', true);
    clearPersonalPreferences({ isLogout: false });
    await openChats();

    expect(screen.getByText('Melde dich an, um zu chatten')).toBeVisible();
  });
});
