'use client';

import { Button } from '@/components/ui/buttons/button';
import { LoginButtonContent } from '@/components/ui/buttons/login-button-content';
import { EmptyState } from '@/components/ui/empty-state';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useLogin } from '@/hooks/use-login';
import { recheckNetwork, useOnlineStatus } from '@/hooks/use-online-status';
import { useVerifiedAuthStatus } from '@/hooks/use-verified-auth-status';
import { readPreference, subscribeToPreferences } from '@/lib/preferences';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { retryButtonTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import {
  Loader2,
  LogIn,
  LucideMessageCircleQuestion,
  MessageSquare,
  Package,
  RefreshCw,
  ServerOff,
  WifiOff,
} from 'lucide-react';
import type React from 'react';
import { useSyncExternalStore } from 'react';

/** The pages that need a login, with what the login is for. */
const pages = {
  chat: {
    icon: MessageSquare,
    title: {
      de: 'Melde dich an, um zu chatten',
      en: 'Log in to chat',
      fr: 'Connecte-toi pour discuter',
    },
  },
  forum: {
    icon: LucideMessageCircleQuestion,
    title: {
      de: 'Melde dich an, um das Forum zu lesen',
      en: 'Log in to read the forum',
      fr: 'Connecte-toi pour lire le forum',
    },
  },
  material: {
    icon: Package,
    title: {
      de: 'Melde dich an, um das Material deines Hofs zu sehen',
      en: 'Log in to see the material of your Hof',
      fr: 'Connecte-toi pour voir le matériel de ton Hof',
    },
  },
} satisfies Record<string, { icon: LucideIcon; title: StaticTranslationString }>;

const comesBackText: StaticTranslationString = {
  de: 'Danach geht es hier weiter.',
  en: 'You come back here afterwards.',
  fr: 'Tu reviens ensuite ici.',
};

const loginText: StaticTranslationString = {
  de: 'Anmelden mit Cevi.DB',
  en: 'Login with Cevi.DB',
  fr: 'Se connecter avec Cevi.DB',
};

const loadingText: StaticTranslationString = {
  de: 'Wird geladen',
  en: 'Loading',
  fr: 'Chargement',
};

const offlineTitle: StaticTranslationString = {
  de: 'Zum Anmelden brauchst du Empfang',
  en: 'You need signal to log in',
  fr: 'Il te faut du réseau pour te connecter',
};

const offlineDescription: StaticTranslationString = {
  de: 'Sobald du wieder Empfang hast, kannst du dich hier anmelden.',
  en: 'As soon as you have signal again, you can log in here.',
  fr: 'Dès que tu as de nouveau du réseau, tu peux te connecter ici.',
};

const unreachableTitle: StaticTranslationString = {
  de: 'Der Server antwortet gerade nicht',
  en: 'The server is not answering right now',
  fr: 'Le serveur ne répond pas pour le moment',
};

const unreachableDescription: StaticTranslationString = {
  de: 'Die App versucht es von selbst weiter.',
  en: 'The app keeps trying on its own.',
  fr: 'L’app réessaie toute seule.',
};

/** What somebody sees who is not logged in, or of whom that is not known yet. */
const GuestView: React.FC<{ page: keyof typeof pages; children: React.ReactNode }> = ({
  page,
  children,
}) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const isOnline = useOnlineStatus();
  const { authStatus, isAsking, askAgain } = useVerifiedAuthStatus(isOnline);
  const { login, isConnecting } = useLogin();

  if (authStatus === 'authenticated') return children;

  if (!isOnline || authStatus === 'unknown') {
    return (
      <div role="status" className="bg-page min-h-app-content pt-14">
        <EmptyState
          icon={isOnline ? ServerOff : WifiOff}
          title={(isOnline ? unreachableTitle : offlineTitle)[locale]}
          description={(isOnline ? unreachableDescription : offlineDescription)[locale]}
          action={
            <Button
              variant="quiet"
              size="touch"
              disabled={isAsking}
              onClick={() => {
                recheckNetwork();
                askAgain();
              }}
            >
              <RefreshCw className={cn(isAsking && 'animate-spin')} aria-hidden="true" />
              {retryButtonTranslation[locale]}
            </Button>
          }
        />
      </div>
    );
  }

  if (authStatus === 'loading') {
    return (
      <div
        role="status"
        aria-label={loadingText[locale]}
        className="bg-page min-h-app-content flex justify-center pt-24"
      >
        <Loader2 className="size-6 animate-spin text-green-700" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="bg-page min-h-app-content pt-14">
      <EmptyState
        icon={pages[page].icon}
        title={pages[page].title[locale]}
        description={comesBackText[locale]}
        action={
          <Button
            variant="primary"
            size="touch"
            className="w-80 max-w-full"
            disabled={isConnecting}
            onClick={() => login()}
          >
            <LoginButtonContent isConnecting={isConnecting} locale={locale} icon={LogIn}>
              {loginText[locale]}
            </LoginButtonContent>
          </Button>
        }
      />
    </div>
  );
};

/**
 * Shows a page that needs a login, or the login in its place for a guest. The login leads back to
 * the page that is open.
 *
 * Who logged in on this device keeps the page, also while the session loads and without signal,
 * where it shows what is saved. That their session has expired is the matter of
 * `expiredSessionLink`, which removes their data and sends them to the onboarding.
 */
export const LoginGate: React.FC<{ page: keyof typeof pages; children: React.ReactNode }> = ({
  page,
  children,
}) => {
  const hasLoggedIn = useSyncExternalStore(
    subscribeToPreferences,
    () => readPreference('has-logged-in'),
    // the prerendered page is the one of the many who are logged in
    () => true,
  );

  return hasLoggedIn ? children : <GuestView page={page}>{children}</GuestView>;
};
