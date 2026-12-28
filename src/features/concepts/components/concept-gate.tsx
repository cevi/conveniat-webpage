'use client';

import { Button } from '@/components/ui/buttons/button';
import { CONCEPT_PATH } from '@/features/concepts/constants';
import { useGuestLink } from '@/features/concepts/hooks/use-guest-link';
import { conceptText } from '@/features/concepts/texts';
import type { Locale } from '@/types/types';
import { errorMessageTranslation, retryButtonTranslation } from '@/utils/shared-translations';
import type React from 'react';

const GateScreen: React.FC<{ title?: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <main className="mx-auto flex min-h-[70svh] max-w-[440px] flex-col items-center justify-center gap-[14px] px-[16px] text-center text-[15px] leading-normal">
    {title !== undefined && (
      <h1 className="text-heading font-body text-[22px] font-bold text-balance">{title}</h1>
    )}
    {children}
  </main>
);

/**
 * Stands where a visitor does not see the page. Only the browser knows whether they came with a
 * guest link, so it opens that first and shows the login or the refusal when there is none.
 */
export const ConceptGate: React.FC<{
  slug: string;
  locale: Locale;
  isLoggedIn: boolean;
  /** whether the visitor was a guest here, through a link that no longer works */
  hadGuestAccess: boolean;
  /** the login page, for somebody who is not logged in */
  login: React.ReactNode;
}> = ({ slug, locale, isLoggedIn, hadGuestAccess, login }) => {
  const { state, retry } = useGuestLink(slug, false);

  if (state === 'checking') return;
  if (state === 'opening') {
    return (
      <GateScreen>
        <p role="status">{conceptText('linkOpening', locale)}</p>
      </GateScreen>
    );
  }
  if (state === 'failed') {
    return (
      <GateScreen>
        <p role="alert">{errorMessageTranslation[locale]}</p>
        <Button variant="primary" size="touch" className="h-[44px]" onClick={retry}>
          {retryButtonTranslation[locale]}
        </Button>
      </GateScreen>
    );
  }
  if (state === 'invalid' || (hadGuestAccess && !isLoggedIn)) {
    return (
      <GateScreen title={conceptText('unavailableTitle', locale)}>
        <p>{conceptText('linkInvalid', locale)}</p>
        {!isLoggedIn && (
          <Button asChild variant="outlined" size="touch" className="h-[44px]">
            <a href={`/login?callbackUrl=${encodeURIComponent(`${CONCEPT_PATH}/${slug}`)}`}>
              {conceptText('toLogin', locale)}
            </a>
          </Button>
        )}
      </GateScreen>
    );
  }
  if (!isLoggedIn) return login;
  return (
    <GateScreen title={conceptText('unavailableTitle', locale)}>
      <p>{conceptText('unavailable', locale)}</p>
    </GateScreen>
  );
};

/** Opens a guest link for a guest who sees the page already, like through a newer link. */
export const GuestLinkRenewal: React.FC<{ slug: string }> = ({ slug }) => {
  useGuestLink(slug, true);
  return;
};
