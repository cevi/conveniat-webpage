'use client';
import { LinkComponent } from '@/components/ui/link-component';
import { CenteredConveniatLogo } from '@/features/onboarding/components/centered-conveniat-logo';
import { AdminPanelBackgroundFaker } from '@/features/payload-cms/payload-cms/components/login-page/admin-panel-background-faker';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { handleLogin } from '@/utils/login-handler';
import { loginFailedTranslation } from '@/utils/shared-translations';
import { LogIn } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const loginButtonText: StaticTranslationString = {
  en: 'Login with Cevi.DB',
  de: 'Anmelden mit Cevi.DB',
  fr: 'Connexion avec Cevi.DB',
};

const helpLinkText: StaticTranslationString = {
  en: 'What is Cevi.DB?',
  de: 'Was ist Cevi.DB?',
  fr: 'Qu’est-ce que Cevi.DB ?',
};

interface CeviDatabaseLoginPanelProperties {
  /** The page of the admin panel the login returns to; without one it is the start page. */
  returnPath: string | undefined;
  /** Whether the person arrives here from a login that failed. */
  hasFailed: boolean;
}

/**
 * The Cevi.DB login button on the login view of the Payload admin panel. The background is
 * styled identical to the frontend, to create a seamless transition between the two.
 */
export const CeviDatabaseLoginPanel: React.FC<CeviDatabaseLoginPanelProperties> = ({
  returnPath,
  hasFailed,
}) => {
  const locale = (useCurrentLocale(i18nConfig) ?? 'de') as Locale;
  const [couldNotStart, setCouldNotStart] = useState(false);

  const handleLoginClick = (): void => {
    setCouldNotStart(false);
    handleLogin(returnPath, () => setCouldNotStart(true));
  };

  return (
    <article className="mx-4 flex min-h-[calc(100dvh-200px)] items-center justify-center py-16">
      <AdminPanelBackgroundFaker hideLogo />

      <div className="flex w-full max-w-md flex-col items-center text-center">
        <CenteredConveniatLogo />

        <h1 className="text-conveniat-green mt-2 text-xl font-bold">Admin Panel</h1>

        {(hasFailed || couldNotStart) && (
          <p role="alert" className="mt-6 max-w-sm text-base font-medium text-red-800">
            {loginFailedTranslation[locale]}
          </p>
        )}

        <button
          onClick={handleLoginClick}
          className="font-heading mt-12 flex cursor-pointer items-center gap-3 rounded-[12px] border-none bg-red-800 px-10 py-4 text-center text-xl font-bold text-red-50 shadow-none transition-all duration-200 hover:scale-[1.02] hover:bg-red-900 active:scale-[0.98]"
        >
          <LogIn className="size-6" />
          {loginButtonText[locale]}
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
