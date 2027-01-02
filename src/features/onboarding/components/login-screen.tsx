'use client';

import { Button } from '@/components/ui/buttons/button';
import { LoginButtonContent } from '@/components/ui/buttons/login-button-content';
import { useLogin } from '@/hooks/use-login';
import type { StaticTranslationString } from '@/types/types';
import type React from 'react';
import { useState } from 'react';

const loginText: StaticTranslationString = {
  en: 'In an emergency the app only warns you if you are logged in. Some other features need a login too.',
  de: 'Im Notfall warnt dich die App nur, wenn du angemeldet bist. Auch einige andere Funktionen brauchen eine Anmeldung.',
  fr: 'En cas d’urgence, l’app ne t’alerte que si tu es connecté·e. D’autres fonctions demandent aussi une connexion.',
};

const loginButtonText: StaticTranslationString = {
  en: 'Login with Cevi.DB',
  de: 'Anmelden mit Cevi.DB',
  fr: 'Se connecter avec Cevi.DB',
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

export const LoginScreen: React.FC<{ locale: 'de' | 'fr' | 'en' }> = ({ locale }) => {
  const { login, isConnecting } = useLogin();
  const [hasError, setHasError] = useState(false);

  const handleLoginClick = (): void => {
    setHasError(false);
    login(entrypointWithTarget(), () => setHasError(true));
  };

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
        disabled={isConnecting}
      >
        <LoginButtonContent isConnecting={isConnecting} locale={locale}>
          {loginButtonText[locale]}
        </LoginButtonContent>
      </Button>
      {hasError && (
        <p className="text-danger-text mt-4 text-center text-[15px] text-balance" role="alert">
          {errorText[locale]}
        </p>
      )}
    </>
  );
};
