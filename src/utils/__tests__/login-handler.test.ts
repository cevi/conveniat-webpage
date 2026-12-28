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
});
