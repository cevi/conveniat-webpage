/**
 * @jest-environment jsdom
 */

import { useLocaleCookieSync } from '@/hooks/use-locale-cookie-sync';
import type { Locale } from '@/types/types';
import { renderHook } from '@testing-library/react';
import Cookies from 'js-cookie';

const localeCookie = (): string | undefined => Cookies.get('next-locale');

beforeEach(() => {
  Cookies.remove('next-locale', { path: '/' });
});

describe('the locale cookie follows the rendered page', () => {
  it('takes the locale of a page reached by a soft navigation', () => {
    Cookies.set('next-locale', 'de', { path: '/' });

    renderHook(() => useLocaleCookieSync('en'));

    expect(localeCookie()).toBe('en');
  });

  it('keeps a cookie that already names the page locale, with its expiry', () => {
    // the onboarding stores the chosen locale for two years; rewriting it would end it with the session
    const set = jest.spyOn(Cookies, 'set');
    Cookies.set('next-locale', 'fr', { path: '/', expires: 730 });
    set.mockClear();

    renderHook(() => useLocaleCookieSync('fr'));

    expect(set).not.toHaveBeenCalled();
    set.mockRestore();
  });

  it('is written when the reader has none yet', () => {
    renderHook(() => useLocaleCookieSync('fr'));

    expect(localeCookie()).toBe('fr');
  });

  it('moves along when the page changes locale', () => {
    const { rerender } = renderHook(
      ({ locale }: { locale: Locale }) => useLocaleCookieSync(locale),
      {
        initialProps: { locale: 'de' as Locale },
      },
    );
    expect(localeCookie()).toBe('de');

    rerender({ locale: 'fr' });

    expect(localeCookie()).toBe('fr');
  });
});
