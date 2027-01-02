'use client';

import { enabledLocales } from '@/features/payload-cms/payload-cms/locales';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { readPreference, writePreference } from '@/lib/preferences';
import { useTRPC } from '@/trpc/client';
import { Cookie } from '@/types/types';
import { useMutation } from '@tanstack/react-query';
import Cookies from 'js-cookie';
import { useSession } from 'next-auth/react';
import { useEffect } from 'react';

/** The language kept on this device, unless this deployment does not serve it. */
const readDeviceLanguage = (): (typeof enabledLocales)[number] | undefined => {
  const stored = Cookies.get(Cookie.LOCALE_COOKIE);
  return enabledLocales.find((locale) => locale === stored);
};

/**
 * Tells the server the language of the app, once the user is logged in and online: one they
 * picked, in the onboarding before the login or offline too, and otherwise once per person the one
 * the app is in, for an account without a language. What fails is sent again on the next start or
 * when the connection is back.
 */
export const useAccountLanguage = (): void => {
  const trpc = useTRPC();
  const isOnline = useOnlineStatus();
  const userId = useSession().data?.user.uuid;
  const canSend = useAuthStatus() === 'authenticated' && isOnline;
  const { mutate: updateLanguage } = useMutation(trpc.language.updateLanguage.mutationOptions());

  useEffect(() => {
    if (!canSend || userId === undefined) return;
    const state = readPreference('account-language');
    const locale = readDeviceLanguage();
    const isSaved = state === 'saved' && readPreference('account-language-saved-for') === userId;
    if (isSaved || locale === undefined) return;

    updateLanguage(
      { locale, isChosen: state === 'chosen' },
      {
        onSuccess: () => {
          // a language picked in another tab meanwhile still has to be sent
          if (readPreference('account-language') !== state || readDeviceLanguage() !== locale) {
            return;
          }
          writePreference('account-language', 'saved');
          writePreference('account-language-saved-for', userId);
        },
      },
    );
  }, [canSend, updateLanguage, userId]);
};
