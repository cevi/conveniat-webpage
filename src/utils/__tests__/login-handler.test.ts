/**
 * @jest-environment jsdom
 */
import { toast } from '@/components/ui/toast';
import { handleLogin } from '@/utils/login-handler';
import { waitFor } from '@testing-library/react';
import { getCsrfToken, getProviders, signIn } from 'next-auth/react';

jest.mock('next-auth/react', () => ({
  getCsrfToken: jest.fn(),
  getProviders: jest.fn(),
  signIn: jest.fn(() => Promise.resolve()),
  signOut: jest.fn(),
}));
jest.mock('@/components/ui/toast', () => ({ toast: { error: jest.fn() } }));
jest.mock('@/lib/flush-personal-data', () => ({ flushPersonalData: jest.fn() }));

describe('starting the Cevi.DB login', () => {
  const providers = { 'cevi-db': {} } as unknown as Awaited<ReturnType<typeof getProviders>>;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('goes to the login when the server answers', async () => {
    jest.mocked(getProviders).mockResolvedValue(providers);
    jest.mocked(getCsrfToken).mockResolvedValue('token');

    handleLogin('/entrypoint');

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith('cevi-db', { callbackUrl: '/entrypoint' }),
    );
  });

  // next-auth reports a failed request as null and as an empty token
  it.each([
    ['providers', null, 'token'],
    ['token', providers, ''],
  ])('stays on the page when the server gives no %s', async (_name, answer, token) => {
    jest.mocked(getProviders).mockResolvedValue(answer);
    jest.mocked(getCsrfToken).mockResolvedValue(token);
    const onUnreachable = jest.fn();

    handleLogin('/entrypoint', onUnreachable);

    await waitFor(() => expect(onUnreachable).toHaveBeenCalled());
    expect(signIn).not.toHaveBeenCalled();
  });

  it('reports a login whose request to Cevi.DB never got out', async () => {
    jest.mocked(getProviders).mockResolvedValue(providers);
    jest.mocked(getCsrfToken).mockResolvedValue('token');
    jest.mocked(signIn).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const onUnreachable = jest.fn();

    handleLogin('/entrypoint', onUnreachable);

    await waitFor(() => expect(onUnreachable).toHaveBeenCalledTimes(1));
  });

  it('says so on the page, in its language, and tries again from there', async () => {
    document.documentElement.lang = 'fr';
    jest.mocked(getProviders).mockResolvedValueOnce(null).mockResolvedValue(providers);
    jest.mocked(getCsrfToken).mockResolvedValue('token');

    handleLogin('/app/story');

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    const [message, options] = jest.mocked(toast.error).mock.calls[0] ?? [];
    expect(message).toContain('n’a pas abouti');
    expect(signIn).not.toHaveBeenCalled();

    options?.action?.onClick();
    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith('cevi-db', { callbackUrl: '/app/story' }),
    );
  });

  it('gives up on a server that never answers, and does not leave the page later', async () => {
    jest.useFakeTimers();
    const { promise, resolve: answer } = Promise.withResolvers<typeof providers>();
    jest.mocked(getProviders).mockReturnValue(promise);
    jest.mocked(getCsrfToken).mockResolvedValue('token');
    const onUnreachable = jest.fn();

    handleLogin('/entrypoint', onUnreachable);
    await jest.advanceTimersByTimeAsync(30_000);
    expect(onUnreachable).toHaveBeenCalledTimes(1);

    answer(providers);
    await jest.advanceTimersByTimeAsync(0);
    expect(signIn).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('starts one login for two quick taps', async () => {
    jest.mocked(getProviders).mockResolvedValue(providers);
    jest.mocked(getCsrfToken).mockResolvedValue('token');

    handleLogin('/entrypoint');
    handleLogin('/entrypoint');

    await waitFor(() => expect(signIn).toHaveBeenCalled());
    expect(getProviders).toHaveBeenCalledTimes(1);
  });
});
