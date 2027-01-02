'use client';

import { connectingText } from '@/components/ui/buttons/login-button-content';
import { Card } from '@/components/ui/card';
import { useAuthStatus } from '@/hooks/use-auth-status';
import { useLogin } from '@/hooks/use-login';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Loader2, LogIn } from 'lucide-react';
import type React from 'react';

const loginText: StaticTranslationString = {
  de: 'Anmelden',
  en: 'Log in',
  fr: 'Se connecter',
};

/**
 * The login in the menu of the app, for a guest only. It leads back to the page that is open.
 * The menu is rendered on the server without the session, so the row asks itself.
 */
export const LoginMenuItem: React.FC<{
  locale: Locale;
  /** what the login opens, see `LoginMenuEntry` */
  description: string;
}> = ({ locale, description }) => {
  const isGuest = useAuthStatus() === 'unauthenticated';
  const { login, isConnecting } = useLogin();
  if (!isGuest) return <></>;

  return (
    <Card>
      <button
        type="button"
        disabled={isConnecting}
        onClick={() => login()}
        className="hover:bg-quiet focus-visible:focus-row text-heading relative flex min-h-[44px] w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-[15px] leading-snug font-semibold"
      >
        {isConnecting ? (
          <Loader2 aria-hidden="true" className="size-5 shrink-0 animate-spin" />
        ) : (
          <LogIn aria-hidden="true" className="size-5 shrink-0" />
        )}
        <span className="flex-1">
          {(isConnecting ? connectingText : loginText)[locale]}
          <span className="block text-[13px] font-normal text-green-700">{description}</span>
        </span>
      </button>
    </Card>
  );
};
