'use client';

import { SetHideHeader } from '@/components/header/hide-header-context';
import { Button } from '@/components/ui/buttons/button';
import { LoginButtonContent } from '@/components/ui/buttons/login-button-content';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkComponent } from '@/components/ui/link-component';
import { PlainBackground } from '@/components/ui/plain-background';
import { CenteredConveniatLogo } from '@/features/onboarding/components/centered-conveniat-logo';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useLogin } from '@/hooks/use-login';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { DesignCodes } from '@/utils/design-codes';
import { LogIn } from 'lucide-react';
import { useParams } from 'next/navigation';
import type React from 'react';

const loginText: StaticTranslationString = {
  en: 'This page requires authentication, please log in.',
  de: 'Diese Seite erfordert eine Authentifizierung, bitte melde dich an.',
  fr: 'Cette page nécessite une authentification, veuillez vous connecter.',
};

const loginButtonText: StaticTranslationString = {
  en: 'Login with Cevi.DB',
  de: 'Anmelden mit Cevi.DB',
  fr: 'Connexion avec Cevi.DB',
};

const loginTitle: StaticTranslationString = {
  en: 'Login required',
  de: 'Anmeldung nötig',
  fr: 'Connexion requise',
};

const helpLinkText: StaticTranslationString = {
  en: 'What is Cevi.DB?',
  de: 'Was ist Cevi.DB?',
  fr: 'Qu’est-ce que Cevi.DB ?',
};

/** Shown to guests on a page that needs a login: in the app as an empty state, on the web as a card. */
export const UnauthorizedPage = (): React.JSX.Element => {
  const currentLocale = useCurrentLocale(i18nConfig);
  const locale = (currentLocale ?? 'en') as Locale;
  const { design } = useParams<{ design?: string }>();
  const { login, isConnecting } = useLogin();

  if (design === DesignCodes.APP_DESIGN) {
    return (
      <article className="flex min-h-[calc(100dvh-200px)] items-center justify-center px-4">
        <SetHideHeader value />
        <PlainBackground />
        <EmptyState
          icon={LogIn}
          title={loginTitle[locale]}
          description={loginText[locale]}
          action={
            <div className="flex flex-col items-center gap-2">
              <Button
                variant="primary"
                size="touch"
                disabled={isConnecting}
                onClick={() => login()}
              >
                <LoginButtonContent isConnecting={isConnecting} locale={locale}>
                  {loginButtonText[locale]}
                </LoginButtonContent>
              </Button>
              <LinkComponent
                href="https://wiki.cevi.ch/index.php/Cevi.DB"
                openInNewTab
                className="flex min-h-11 items-center text-[15px] font-semibold text-green-700 underline-offset-4 hover:underline"
              >
                {helpLinkText[locale]}
              </LinkComponent>
            </div>
          }
        />
      </article>
    );
  }

  return (
    <article className="mx-4 flex min-h-[calc(100dvh-300px)] items-center justify-center py-16">
      <SetHideHeader value />
      <PlainBackground />

      <div className="flex w-full max-w-md flex-col items-center text-center">
        <CenteredConveniatLogo />

        <p className="mt-2 mb-8 text-lg text-balance text-gray-600">{loginText[locale]}</p>

        <button
          disabled={isConnecting}
          onClick={() => login()}
          className="font-heading flex cursor-pointer items-center gap-3 rounded-[12px] border-none bg-red-800 px-10 py-4 text-center text-xl font-bold text-red-50 shadow-none transition-all duration-200 hover:scale-[1.02] hover:bg-red-900 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
        >
          <LoginButtonContent isConnecting={isConnecting} locale={locale} icon={LogIn}>
            {loginButtonText[locale]}
          </LoginButtonContent>
        </button>

        <div className="mt-8">
          <LinkComponent
            href="https://wiki.cevi.ch/index.php/Cevi.DB"
            openInNewTab
            className="text-sm font-medium text-gray-500 underline-offset-4 hover:text-gray-800 hover:underline"
          >
            {helpLinkText[locale]}
          </LinkComponent>
        </div>
      </div>
    </article>
  );
};

export default UnauthorizedPage;
