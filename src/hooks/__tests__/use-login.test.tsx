/**
 * @jest-environment jsdom
 */
import { Button } from '@/components/ui/buttons/button';
import { LoginButtonContent } from '@/components/ui/buttons/login-button-content';
import { useLogin } from '@/hooks/use-login';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { getCsrfToken, getProviders, signIn } from 'next-auth/react';
import type React from 'react';

const toastError = jest.fn();
jest.mock('next-auth/react', () => ({
  getCsrfToken: jest.fn(),
  getProviders: jest.fn(),
  signIn: jest.fn(() => Promise.resolve()),
  signOut: jest.fn(),
}));
jest.mock('@/components/ui/toast', () => ({
  toast: { error: (...arguments_: unknown[]): unknown => toastError(...arguments_) },
}));
jest.mock('@/lib/flush-personal-data', () => ({ flushPersonalData: jest.fn() }));

const LoginButton: React.FC<{ name?: string }> = ({ name = 'Anmelden' }) => {
  const { login, isConnecting } = useLogin();
  return (
    <Button disabled={isConnecting} onClick={() => login('/entrypoint')}>
      <LoginButtonContent isConnecting={isConnecting} locale="de">
        {name}
      </LoginButtonContent>
    </Button>
  );
};

const waitingButton = (): HTMLElement | null => screen.queryByRole('button', { name: 'Verbinde…' });
const readyButton = (): HTMLElement => screen.getByRole('button', { name: 'Anmelden' });

/** The requests of the login and what they set off. */
const settle = async (): Promise<void> => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(0);
  });
};

const tapAndLeaveForCeviDatabase = async (): Promise<void> => {
  render(<LoginButton />);
  fireEvent.click(readyButton());
  await settle();
  expect(signIn).toHaveBeenCalledTimes(1);
  expect(waitingButton()).not.toBeNull();
};

describe('a login button', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest
      .mocked(getProviders)
      .mockResolvedValue({ 'cevi-db': {} } as unknown as Awaited<ReturnType<typeof getProviders>>);
    jest.mocked(getCsrfToken).mockResolvedValue('token');
  });

  afterEach(async () => {
    // a login still under way would keep the next test from starting one
    await jest.runAllTimersAsync();
    jest.useRealTimers();
  });

  it('waits from the tap on, before the server has answered, and starts one login only', async () => {
    jest.mocked(getProviders).mockReturnValue(new Promise(() => {}));
    render(<LoginButton />);

    fireEvent.click(readyButton());

    const button = waitingButton();
    expect(button?.hasAttribute('disabled')).toBe(true);
    if (button) fireEvent.click(button);
    await settle();
    expect(getProviders).toHaveBeenCalledTimes(1);
  });

  it('can be tapped again when the server does not answer, and so can the retry of the toast', async () => {
    document.documentElement.lang = 'fr';
    jest.mocked(getProviders).mockResolvedValueOnce(null);
    render(<LoginButton />);

    fireEvent.click(readyButton());
    await settle();

    expect(readyButton().hasAttribute('disabled')).toBe(false);
    const [message, options] = toastError.mock.calls[0] as [
      string,
      { action: { onClick: () => void } },
    ];
    expect(message).toContain('n’a pas abouti');
    act(() => options.action.onClick());
    expect(waitingButton()).not.toBeNull();
    await settle();
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('can be tapped again when the start of the login fails', async () => {
    jest.mocked(signIn).mockRejectedValueOnce(new Error('network'));
    render(<LoginButton />);

    fireEvent.click(readyButton());
    await settle();

    expect(readyButton().hasAttribute('disabled')).toBe(false);
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  it('can be tapped again when the back button brings the page back as it was', async () => {
    await tapAndLeaveForCeviDatabase();

    act(() => {
      globalThis.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });

    expect(readyButton().hasAttribute('disabled')).toBe(false);
    expect(toastError).not.toHaveBeenCalled();
  });

  it('can be tapped again when the user closes the browser the native app opened', async () => {
    await tapAndLeaveForCeviDatabase();
    act(() => {
      globalThis.dispatchEvent(new Event('native-app-login-opened'));
    });
    // the login itself takes as long as the user needs
    await act(() => jest.advanceTimersByTimeAsync(120_000));
    expect(waitingButton()).not.toBeNull();

    act(() => {
      globalThis.dispatchEvent(new Event('native-app-login-cancelled'));
    });

    expect(readyButton().hasAttribute('disabled')).toBe(false);
  });

  it('can be tapped again when the browser never leaves the page', async () => {
    await tapAndLeaveForCeviDatabase();

    await act(() => jest.advanceTimersByTimeAsync(60_000));

    expect(readyButton().hasAttribute('disabled')).toBe(false);
  });

  it('does not wait for a login another button of the page has started', async () => {
    jest.mocked(getProviders).mockReturnValue(new Promise(() => {}));
    render(
      <>
        <LoginButton name="Erster" />
        <LoginButton />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Erster' }));
    fireEvent.click(readyButton());

    expect(screen.getAllByRole('button', { name: 'Verbinde…' })).toHaveLength(1);
    expect(readyButton()).not.toBeNull();
    await settle();
    expect(getProviders).toHaveBeenCalledTimes(1);
  });
});
