'use client';

import type { Locale } from '@/types/types';
import { Cookie } from '@/types/types';
import Cookies from 'js-cookie';
import { useEffect } from 'react';

/**
 * Records the locale of the page the reader is on in the locale cookie, which decides the
 * locale of every prefix-less path and of the server code that cannot see the page.
 *
 * A page load has its cookie written by the proxy. A soft navigation into another locale does
 * not, because the proxy cannot tell it from a prefetch of a link the reader only scrolled past,
 * see `@/proxy/i18n-proxy`. A rendered page is what the reader actually opened.
 *
 * @param locale the locale the current page is rendered in
 */
export const useLocaleCookieSync = (locale: Locale): void => {
  useEffect(() => {
    if (Cookies.get(Cookie.LOCALE_COOKIE) === locale) return;
    // a session cookie on `/`, like the one the proxy writes
    Cookies.set(Cookie.LOCALE_COOKIE, locale, { path: '/' });
  }, [locale]);
};
