'use client';

import { Button } from '@/components/ui/buttons/button';
import { useNativeAppLoginEvents } from '@/features/onboarding/hooks/use-native-app-login-events';
import type { StaticTranslationString } from '@/types/types';
import { handleLogin } from '@/utils/login-handler';
import { Loader2 } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

const loginText: StaticTranslationString = {
  en: 'Some app functionality require authentication, please log in.',
  de: 'Einige Funktionen der App erfordern eine Authentifizierung, bitte melde dich an.',
  fr: 'Certaines fonctions de l’app demandent une authentification, connecte-toi s’il te plaît.',
};

const loginButtonText: StaticTranslationString = {
  en: 'Login with Cevi.DB',
  de: 'Anmelden mit Cevi.DB',
  fr: 'Se connecter avec Cevi.DB',
};

const loadingText: StaticTranslationString = {
  en: 'Connecting...',
  de: 'Verbinde...',
  fr: 'Connexion...',
};

const errorText: StaticTranslationString = {
  en: 'Connection failed. Please try again.',
  de: 'Verbindung fehlgeschlagen. Bitte erneut versuchen.',
  fr: 'Échec de la connexion. Réessaie s’il te plaît.',
};

export const loginDismissText: StaticTranslationString = {
  en: 'Skip for now',
  de: 'Überspringen',
  fr: "Passer pour l'instant",
};

/** What a link or a share asked the entrypoint to open; the login has to bring it back. */
const TARGET_PARAMETERS = new Set(['redirectTo', 'url', 'path', 'chatId', 'text', 'title']);

const entrypointWithTarget = (): string => {
  const parameters = new URLSearchParams(
    [...new URLSearchParams(globalThis.location.search)].filter(([name]) =>
      TARGET_PARAMETERS.has(name),
    ),
  );
  return parameters.size === 0 ? '/entrypoint' : `/entrypoint?${parameters.toString()}`;
};

/** Timeout for the redirect to hitobito (not the full OAuth flow) */
const REDIRECT_TIMEOUT_MS = 15_000;

export const LoginScreen: React.FC<{ locale: 'de' | 'fr' | 'en' }> = ({ locale }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const timeoutReference = useRef<NodeJS.Timeout | null>(null);

  // Clean up timeout on unmount (in case component unmounts during redirect)
  useEffect(() => {
    return (): void => {
      if (timeoutReference.current) {
        clearTimeout(timeoutReference.current);
      }
    };
  }, []);

  const clearRedirectTimeout = useCallback((): void => {
    if (timeoutReference.current) clearTimeout(timeoutReference.current);
  }, []);

  const handleLoginClick = useCallback(() => {
    // Reset error state and start loading
    setHasError(false);
    setIsLoading(true);

    const showError = (): void => {
      clearRedirectTimeout();
      setIsLoading(false);
      setHasError(true);
    };
    // if the redirect succeeded, this component would be unmounted
    timeoutReference.current = setTimeout(showError, REDIRECT_TIMEOUT_MS);

    // Trigger the OAuth redirect
    handleLogin(entrypointWithTarget(), showError);
  }, [clearRedirectTimeout]);

  const stopWaiting = useCallback((): void => {
    clearRedirectTimeout();
    setIsLoading(false);
  }, [clearRedirectTimeout]);

  // In the native app the login opens in the system browser and this page stays: the redirect
  // succeeded, so the timeout must not report it as failed, and closing the browser ends the wait.
  useNativeAppLoginEvents({ onOpened: clearRedirectTimeout, onCancelled: stopWaiting });

  return (
    <>
      <p className="mb-8 text-[15px] leading-normal text-balance text-green-700">
        {loginText[locale]}
      </p>
      <Button
        variant="primary"
        size="touch"
        className="w-full"
        onClick={handleLoginClick}
        disabled={isLoading}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>{loadingText[locale]}</span>
          </>
        ) : (
          loginButtonText[locale]
        )}
      </Button>
      {hasError && (
        <p className="text-danger-text mt-4 text-center text-[15px] text-balance" role="alert">
          {errorText[locale]}
        </p>
      )}
    </>
  );
};
