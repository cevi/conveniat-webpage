/**
 * @jest-environment jsdom
 */

import { useAccountLanguage } from '@/hooks/use-account-language';
import { clearPersonalPreferences } from '@/lib/preferences';
import { createTestTrpc, testTrpcError, type TestTrpc } from '@/trpc/test-trpc';
import { Cookie } from '@/types/types';
import { rememberLanguage, rememberLanguageChoice } from '@/utils/switch-language';
import { renderHook, waitFor } from '@testing-library/react';
import Cookies from 'js-cookie';

let isOnline = true;
let authStatus = 'authenticated';
let isFailing = false;
let userId = 'anna';

jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => authStatus }));
jest.mock('next-auth/react', () => ({
  useSession: (): unknown => ({ data: { user: { uuid: userId } } }),
}));
jest.mock('@/hooks/use-online-status', () => ({ useOnlineStatus: (): boolean => isOnline }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

let server: TestTrpc;

/** Starts the app and lets what it sends settle; returns how to render it again and close it. */
const openApp = async (): Promise<{ rerender: () => Promise<void>; close: () => void }> => {
  const settle = (): Promise<void> =>
    waitFor(() => expect(server.queryClient.isMutating()).toBe(0));
  const { rerender, unmount } = renderHook(() => useAccountLanguage(), {
    wrapper: server.wrapper,
  });
  await settle();
  return {
    rerender: async (): Promise<void> => {
      rerender();
      await settle();
    },
    close: unmount,
  };
};

const openAndCloseApp = async (): Promise<void> => {
  const { close } = await openApp();
  close();
};

const sent = (): unknown[] => server.calls.map(({ input }) => input);

describe('useAccountLanguage', () => {
  beforeEach(() => {
    isOnline = true;
    authStatus = 'authenticated';
    isFailing = false;
    userId = 'anna';
    Cookies.remove(Cookie.LOCALE_COOKIE);
    clearPersonalPreferences({ isLogout: true });
    server = createTestTrpc({
      'language.updateLanguage': () => {
        if (isFailing) throw testTrpcError('INTERNAL_SERVER_ERROR');
      },
    });
  });

  it('offers the language of the app once, not on every start', async () => {
    rememberLanguage('fr');
    await openAndCloseApp();
    await openApp();

    expect(sent()).toEqual([{ locale: 'fr', isChosen: false }]);
  });

  it('sends a language picked before the login once the user is logged in', async () => {
    authStatus = 'unauthenticated';
    rememberLanguageChoice('fr');
    const app = await openApp();
    expect(sent()).toEqual([]);

    authStatus = 'authenticated';
    await app.rerender();

    expect(sent()).toEqual([{ locale: 'fr', isChosen: true }]);
  });

  it('sends a language picked offline when the connection is back', async () => {
    isOnline = false;
    rememberLanguageChoice('en');
    const app = await openApp();
    expect(sent()).toEqual([]);

    isOnline = true;
    await app.rerender();

    expect(sent()).toEqual([{ locale: 'en', isChosen: true }]);
  });

  it('sends a later choice as well', async () => {
    rememberLanguageChoice('fr');
    await openAndCloseApp();
    rememberLanguageChoice('de');
    await openApp();

    expect(sent()).toEqual([
      { locale: 'fr', isChosen: true },
      { locale: 'de', isChosen: true },
    ]);
  });

  it('tries again on the next start after a failure', async () => {
    isFailing = true;
    rememberLanguageChoice('fr');
    await openAndCloseApp();
    isFailing = false;
    await openApp();

    expect(sent()).toEqual([
      { locale: 'fr', isChosen: true },
      { locale: 'fr', isChosen: true },
    ]);
  });

  it('does not take the choice of whoever logged out for one of the next person', async () => {
    rememberLanguageChoice('fr');
    clearPersonalPreferences({ isLogout: true });
    await openApp();

    expect(sent()).toEqual([{ locale: 'fr', isChosen: false }]);
  });

  it('offers the language to the next person after an expired session as well', async () => {
    rememberLanguageChoice('fr');
    await openAndCloseApp();
    clearPersonalPreferences({ isLogout: false });
    userId = 'ben';
    await openAndCloseApp();
    await openApp();

    expect(sent()).toEqual([
      { locale: 'fr', isChosen: true },
      { locale: 'fr', isChosen: false },
    ]);
  });

  it('sends nothing while the device has no language, or one the app does not serve', async () => {
    await openAndCloseApp();
    Cookies.set(Cookie.LOCALE_COOKIE, 'it');
    await openApp();

    expect(sent()).toEqual([]);
  });
});
