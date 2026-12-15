'use client';

import { useLocaleCookieSync } from '@/hooks/use-locale-cookie-sync';
import type { Locale } from '@/types/types';
import type React from 'react';

/**
 * Keeps the locale cookie on the locale of the rendered page, see {@link useLocaleCookieSync}.
 */
export const LocaleCookieSync: React.FC<{ locale: Locale }> = ({ locale }) => {
  useLocaleCookieSync(locale);
  return <></>;
};
