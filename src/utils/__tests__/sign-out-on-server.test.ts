/**
 * @jest-environment jsdom
 */

import { fetchSessionVerdict } from '@/utils/session-verdict';
import { isSigningOut, signOutOnServer } from '@/utils/sign-out-on-server';
import Cookies from 'js-cookie';
import { signOut } from 'next-auth/react';

jest.mock('next-auth/react', () => ({ signOut: jest.fn() }));
jest.mock('@/utils/session-verdict', () => ({ fetchSessionVerdict: jest.fn() }));
jest.mock('@/utils/device-id', () => ({ getOrCreateDeviceId: (): string => 'device-1' }));

const connectionLost = new TypeError('Failed to fetch');

/** What the server says about the session while it cannot be reached. */
const noAnswer = undefined;

describe('signOutOnServer', () => {
  beforeEach(() => {
    Cookies.remove('signing-out-device');
    jest.mocked(signOut).mockReset().mockResolvedValue({ url: '/' });
    jest.mocked(fetchSessionVerdict).mockReset().mockResolvedValue('expired');
  });

  it('names the device to the sign out, and to nothing after it worked', async () => {
    let cookieOfSignOut = '';
    jest.mocked(signOut).mockImplementation(() => {
      cookieOfSignOut = document.cookie;
      return Promise.resolve({ url: '/' });
    });

    await signOutOnServer();

    expect(cookieOfSignOut).toBe('signing-out-device=device-1');
    expect(document.cookie).toBe('');
  });

  it.each(['valid', undefined] as const)(
    'fails when the sign out fails and the server says %s about the session',
    async (verdict) => {
      jest.mocked(signOut).mockRejectedValue(connectionLost);
      jest.mocked(fetchSessionVerdict).mockResolvedValue(verdict);

      await expect(signOutOnServer()).rejects.toThrow();
      // the sign out may still have arrived, so the next requests say that it is open
      expect(document.cookie).toBe('signing-out-device=device-1');
    },
  );

  it('is done when only the answer to the sign out was lost', async () => {
    jest.mocked(signOut).mockRejectedValue(connectionLost);

    await expect(signOutOnServer()).resolves.toBeUndefined();
  });

  it('fails when the server refused the sign out, which next-auth does not report', async () => {
    jest.mocked(fetchSessionVerdict).mockResolvedValue('valid');

    await expect(signOutOnServer()).rejects.toThrow();
  });

  it('is done when the connection drops right after the answer', async () => {
    jest.mocked(fetchSessionVerdict).mockResolvedValue(noAnswer);

    await expect(signOutOnServer()).resolves.toBeUndefined();
  });

  it('tells a request answered with a 401 meanwhile that it is a logout, unless it failed', async () => {
    jest.mocked(fetchSessionVerdict).mockResolvedValueOnce('valid');
    await expect(signOutOnServer()).rejects.toThrow();
    expect(isSigningOut()).toBe(false);

    const signingOut = signOutOnServer();
    expect(isSigningOut()).toBe(true);
    await signingOut;
    // the page is on its way out, and a late answer can still arrive
    expect(isSigningOut()).toBe(true);
  });
});
