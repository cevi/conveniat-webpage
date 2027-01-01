'use client';
import { pageWithoutLogin } from '@/app/(onboarding)/login/page-without-login';
import { Button } from '@/components/ui/buttons/button';
import { CenteredConveniatLogo } from '@/features/onboarding/components/centered-conveniat-logo';
import type { Locale, StaticTranslationString } from '@/types/types';
import { handleSkipLogin } from '@/utils/login-handler';
import { contactUsTranslation, loginBlockedTranslation } from '@/utils/shared-translations';
import type React from 'react';

const titleText: StaticTranslationString = {
  de: 'Zugang gesperrt',
  en: 'Access blocked',
  fr: 'Accès bloqué',
};

const stillThereText: StaticTranslationString = {
  de: 'Ohne Anmeldung siehst du weiterhin das Programm, die Karte und die Notfallnummern.',
  en: 'Without a login you still see the programme, the map and the emergency numbers.',
  fr: 'Sans connexion, tu vois toujours le programme, la carte et les numéros d’urgence.',
};

const withoutLoginText: StaticTranslationString = {
  de: 'Ohne Anmeldung weiter',
  en: 'Continue without login',
  fr: 'Continuer sans connexion',
};

/**
 * What somebody a full admin blocked sees after a login: that they are blocked, whom to ask, and
 * the way on without a login. It offers no second login, which would end here again.
 */
export const LoginBlockedScreen: React.FC<{
  locale: Locale;
  /** the page that asked for the login; a page of the app leads to its start page */
  returnPath: string | undefined;
  contactHref: string;
}> = ({ locale, returnPath, contactHref }) => {
  const continueWithoutLogin = (): void => {
    handleSkipLogin();
    globalThis.location.assign(pageWithoutLogin(returnPath));
  };

  return (
    <article className="mx-4 flex h-full items-center justify-center">
      <div className="flex w-full max-w-sm flex-col p-8 text-center">
        <CenteredConveniatLogo />

        <h1 className="font-heading text-heading mb-3 text-[28px] font-extrabold">
          {titleText[locale]}
        </h1>
        <p role="alert" className="mb-3 text-[15px] leading-normal text-balance text-green-900">
          {loginBlockedTranslation[locale]}
        </p>
        <p className="mb-8 text-[15px] leading-normal text-balance text-green-700">
          {stillThereText[locale]}
        </p>

        <div className="flex flex-col gap-2">
          <Button variant="primary" size="touch" onClick={continueWithoutLogin}>
            {withoutLoginText[locale]}
          </Button>
          <Button asChild variant="quiet" size="touch">
            <a href={contactHref}>{contactUsTranslation[locale]}</a>
          </Button>
        </div>
      </div>
    </article>
  );
};
