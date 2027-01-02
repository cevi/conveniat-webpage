'use client';

import { OnboardingStep } from '@/features/onboarding/types';
import { enabledLocales, LOCALE } from '@/features/payload-cms/payload-cms/locales';
import type { Locale } from '@/types/types';
import { Cookie, i18nConfig } from '@/types/types';
import { rememberLanguage, rememberLanguageChoice } from '@/utils/switch-language';
import Cookies from 'js-cookie';
import { useCallback, useEffect, useState } from 'react';

const getInitialLocale = (): Locale => {
  // Always return 'de' initially to match the server-side default and avoid hydration mismatch.
  // The useEffect hook will update the locale to the user's preference (cookie/browser) immediately after mount.
  return LOCALE.DE;
};

interface UseOnboardingLocaleResult {
  locale: Locale;
  handleLanguageChange: (newLocale: string) => void;
}

export const useOnboardingLocale = (onboardingStep: OnboardingStep): UseOnboardingLocaleResult => {
  const [locale, setLocale] = useState<Locale>(getInitialLocale);
  // `locale` starts as the server's default. Kept in the cookie, that default would count as the
  // language somebody chose, so nothing is kept before the reader's own language is known.
  const [isLanguageKnown, setIsLanguageKnown] = useState(false);
  const [isChosen, setIsChosen] = useState(false);

  // Sync locale state with cookie on mount to handle hydration and browser preference
  useEffect(() => {
    const cookieLocale = Cookies.get(Cookie.LOCALE_COOKIE);

    // English is the neutral fallback for a visitor whose browser language we do not serve.
    // Deployments that do not serve English at all fall back to the default locale instead —
    // otherwise the whole onboarding would render in a language the rest of the app cannot show.
    let targetLocale: Locale = enabledLocales.includes(LOCALE.EN)
      ? LOCALE.EN
      : (i18nConfig.defaultLocale as Locale);

    const supportedLocales = enabledLocales as string[];

    if (cookieLocale && supportedLocales.includes(cookieLocale)) {
      targetLocale = cookieLocale as Locale;
    } else if (typeof navigator !== 'undefined') {
      const browserLang = navigator.language.split('-')[0];
      if (browserLang && supportedLocales.includes(browserLang)) {
        targetLocale = browserLang as Locale;
      }
    }

    // Small delay to ensure client-side stability after mount
    setTimeout(() => {
      setLocale((current) => (current === targetLocale ? current : targetLocale));
      setIsLanguageKnown(true);
    }, 0);
  }, []);

  const handleLanguageChange = useCallback((newLocale: string): void => {
    setLocale(newLocale as Locale);
    setIsLanguageKnown(true);
    setIsChosen(true);
  }, []);

  // Set the locale cookie
  useEffect(() => {
    if (isLanguageKnown && onboardingStep >= OnboardingStep.Login) {
      // the language of the phone must not replace one picked on another device
      if (isChosen) rememberLanguageChoice(locale);
      else rememberLanguage(locale);
    }
  }, [isChosen, isLanguageKnown, locale, onboardingStep]);

  return {
    locale,
    handleLanguageChange,
  };
};
