'use client';
import { Button } from '@/components/ui/buttons/button';
import { LoginButtonContent } from '@/components/ui/buttons/login-button-content';
import { CenteredConveniatLogo } from '@/features/onboarding/components/centered-conveniat-logo';
import { useLogin } from '@/hooks/use-login';
import type { Locale, StaticTranslationString } from '@/types/types';
import { loginFailedTranslation } from '@/utils/shared-translations';
import Link from 'next/link';
import type React from 'react';
import { useState } from 'react';

const loginText: StaticTranslationString = {
  en: 'Some app functionality require authentication, please log in.',
  de: 'Einige Funktionen der App erfordern eine Authentifizierung, bitte melde dich an.',
  fr: "Certaines fonctionnalités de l'application nécessitent une authentification, veuillez vous connecter.",
};

/** For a visitor sent here by a link that needs a login, like a file in a chat or a form. */
const protectedContentText: StaticTranslationString = {
  en: 'You need to log in to see this content.',
  de: 'Für diesen Inhalt musst du angemeldet sein.',
  fr: 'Tu dois être connecté pour voir ce contenu.',
};

const loginButtonText: StaticTranslationString = {
  en: 'Login with Cevi.DB',
  de: 'Anmelden mit Cevi.DB',
  fr: 'Connexion avec Cevi.DB',
};

const backText: StaticTranslationString = {
  en: 'Back',
  de: 'Zurück',
  fr: 'Retour',
};

/** The text and the button of the login page, and after a failed login what went wrong. */
export const LoginScreen: React.FC<{
  locale: Locale;
  /** the page that asked for the login; without one it ends at the start of the app */
  returnPath: string | undefined;
  /** whether the visitor arrives here from a login that failed */
  hasFailed: boolean;
}> = ({ locale, returnPath, hasFailed }) => {
  const [couldNotStart, setCouldNotStart] = useState(false);
  const { login, isConnecting } = useLogin();

  const handleLoginClick = (): void => {
    setCouldNotStart(false);
    login(returnPath ?? '/entrypoint', () => setCouldNotStart(true));
  };

  return (
    <article className="mx-4 flex h-full items-center justify-center">
      <div className="flex w-full max-w-sm flex-col p-8 text-center">
        <CenteredConveniatLogo />

        {hasFailed || couldNotStart ? (
          <p role="alert" className="text-danger-text mb-8 text-[15px] leading-normal text-balance">
            {loginFailedTranslation[locale]}
          </p>
        ) : (
          <p className="mb-8 text-[15px] leading-normal text-balance text-green-700">
            {(returnPath === undefined ? loginText : protectedContentText)[locale]}
          </p>
        )}
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="touch" onClick={handleLoginClick} disabled={isConnecting}>
            <LoginButtonContent isConnecting={isConnecting} locale={locale}>
              {loginButtonText[locale]}
            </LoginButtonContent>
          </Button>
          {/* a file has no page to go back to, it would only ask for the login again */}
          {hasFailed && returnPath !== undefined && !returnPath.startsWith('/api/') && (
            <Button asChild variant="quiet" size="touch">
              <Link href={returnPath} prefetch={false}>
                {backText[locale]}
              </Link>
            </Button>
          )}
        </div>
      </div>
    </article>
  );
};
