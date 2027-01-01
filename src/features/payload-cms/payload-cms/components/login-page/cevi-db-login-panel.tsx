'use client';
import { LinkComponent } from '@/components/ui/link-component';
import { CenteredConveniatLogo } from '@/features/onboarding/components/centered-conveniat-logo';
import {
  adminModeExplanation,
  openInBrowserText,
  startAdminModeText,
} from '@/features/payload-cms/payload-cms/components/admin-mode/admin-mode-texts';
import { AdminPanelBackgroundFaker } from '@/features/payload-cms/payload-cms/components/login-page/admin-panel-background-faker';
import { supportMailLink } from '@/features/settings/utils/support-mail';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { handleLogin } from '@/utils/login-handler';
import {
  contactUsTranslation,
  loginBlockedTranslation,
  loginFailedTranslation,
} from '@/utils/shared-translations';
import { isNativeAppWebView } from '@/utils/standalone-check';
import { ExternalLink, LogIn } from 'lucide-react';
import type React from 'react';
import { useState, useSyncExternalStore } from 'react';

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
  /** Whether it failed because a full admin blocked the person. */
  isBlocked: boolean;
  supportEmail: string;
  adminModeHours: number;
  adminModeIdleMinutes: number;
}

const unsubscribe = (): void => {};
const subscribeToNothing = (): (() => void) => unsubscribe;

/**
 * Whether the page runs in the WebView of a native app, which opens the admin panel in the
 * system browser instead. False while the server renders.
 */
const useIsNativeApp = (): boolean =>
  useSyncExternalStore(subscribeToNothing, isNativeAppWebView, () => false);

/**
 * The Cevi.DB login button on the login view of the Payload admin panel, which starts admin mode.
 * The background is styled identical to the frontend, to create a seamless transition between the
 * two. In the native app it points to the browser instead.
 */
export const CeviDatabaseLoginPanel: React.FC<CeviDatabaseLoginPanelProperties> = ({
  returnPath,
  hasFailed,
  isBlocked,
  supportEmail,
  adminModeHours,
  adminModeIdleMinutes,
}) => {
  const locale = (useCurrentLocale(i18nConfig) ?? 'de') as Locale;
  const [couldNotStart, setCouldNotStart] = useState(false);
  const isNativeApp = useIsNativeApp();

  const handleLoginClick = (): void => {
    setCouldNotStart(false);
    handleLogin(returnPath, () => setCouldNotStart(true), { adminMode: true });
  };

  return (
    <article className="mx-4 flex min-h-[calc(100dvh-200px)] items-center justify-center py-16">
      <AdminPanelBackgroundFaker hideLogo />

      <div className="flex w-full max-w-md flex-col items-center text-center">
        <CenteredConveniatLogo />

        <h1 className="text-conveniat-green mt-2 text-xl font-bold">Admin Panel</h1>

        {(hasFailed || couldNotStart) && (
          <p role="alert" className="mt-6 max-w-sm text-base font-medium text-red-800">
            {
              (isBlocked && !couldNotStart ? loginBlockedTranslation : loginFailedTranslation)[
                locale
              ]
            }
          </p>
        )}
        {isBlocked && (
          <a
            href={supportMailLink(supportEmail, locale)}
            className="mt-3 font-bold text-red-800 underline-offset-4 hover:underline"
          >
            {contactUsTranslation[locale]}
          </a>
        )}

        {isNativeApp ? (
          <>
            <p className="mt-12 max-w-sm text-base text-gray-700">{openInBrowserText[locale]}</p>
            <LinkComponent
              href="/admin"
              openInNewTab
              className="mt-4 flex items-center gap-2 font-bold text-red-800 underline-offset-4 hover:underline"
            >
              <ExternalLink className="size-4" />
              {`${globalThis.location.host}/admin`}
            </LinkComponent>
          </>
        ) : (
          <>
            <button
              onClick={handleLoginClick}
              className="font-heading mt-12 flex cursor-pointer items-center gap-3 rounded-[12px] border-none bg-red-800 px-10 py-4 text-center text-xl font-bold text-red-50 shadow-none transition-all duration-200 hover:scale-[1.02] hover:bg-red-900 active:scale-[0.98]"
            >
              <LogIn className="size-6" />
              {startAdminModeText[locale]}
            </button>
            <p className="mt-4 max-w-sm text-sm text-gray-600">
              {adminModeExplanation(adminModeHours, adminModeIdleMinutes)[locale]}
            </p>
          </>
        )}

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
