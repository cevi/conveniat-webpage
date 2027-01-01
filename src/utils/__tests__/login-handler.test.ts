/**
 * @jest-environment jsdom
 */
import { handleLogin } from '@/utils/login-handler';
import { waitFor } from '@testing-library/react';
import { getCsrfToken, getProviders, signIn } from 'next-auth/react';

jest.mock('next-auth/react', () => ({
  getCsrfToken: jest.fn(),
  getProviders: jest.fn(),
  signIn: jest.fn(() => Promise.resolve()),
  signOut: jest.fn(),
}));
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

    handleLogin('/entrypoint', jest.fn());

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith('cevi-db', { callbackUrl: '/entrypoint' }, undefined),
    );
  });

  it('asks the server for admin mode, and Cevi.DB for the password, before the admin login', async () => {
    jest.mocked(getProviders).mockResolvedValue(providers);
    jest.mocked(getCsrfToken).mockResolvedValue('token');
    const fetchSpy = jest.fn().mockResolvedValue({ ok: true });
    globalThis.fetch = fetchSpy;

    handleLogin('/admin', jest.fn(), { adminMode: true });

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith(
        'cevi-db',
        { callbackUrl: '/admin' },
        { prompt: 'login' },
      ),
    );
    expect(fetchSpy).toHaveBeenCalledWith('/api/auth/admin-mode', { method: 'POST' });
  });

  it('stays on the page when the server cannot keep the request for admin mode', async () => {
    jest.mocked(getProviders).mockResolvedValue(providers);
    jest.mocked(getCsrfToken).mockResolvedValue('token');
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false });
    const onUnreachable = jest.fn();

    handleLogin('/admin', onUnreachable, { adminMode: true });

    await waitFor(() => expect(onUnreachable).toHaveBeenCalled());
    expect(signIn).not.toHaveBeenCalled();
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

    expect(handleLogin('/entrypoint', jest.fn())).toBe(true);
    expect(handleLogin('/entrypoint', jest.fn())).toBe(false);

    await waitFor(() => expect(signIn).toHaveBeenCalled());
    expect(getProviders).toHaveBeenCalledTimes(1);
  });
});
