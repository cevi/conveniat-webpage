'use client';

import type { Locale, StaticTranslationString } from '@/types/types';
import { Cookie } from '@/types/types';
import { Button } from '@payloadcms/ui';
import Cookies from 'js-cookie';
import { ExternalLinkIcon } from 'lucide-react';
import type React from 'react';

const openAppModeLabel: StaticTranslationString = {
  de: 'App-Ansicht öffnen',
  en: 'Open app view',
  fr: "Ouvrir la vue de l'app",
};

const openWebModeLabel: StaticTranslationString = {
  de: 'Web-Ansicht öffnen',
  en: 'Open web view',
  fr: 'Ouvrir la vue web',
};

/** Handled by the onboarding flow, which persists the app design in the `design-mode` cookie. */
const APP_MODE_URL = '/entrypoint?force-app-mode=true';

/**
 * The app design sticks to the browser through cookies, so opening the web view has to clear
 * them first, otherwise an editor who once opened the app view could never get back.
 */
const leaveAppMode = (): void => {
  Cookies.remove(Cookie.DESIGN_MODE, { path: '/' });
  Cookies.remove('x-app-mode-initial', { path: '/' });
};

/**
 * Links from the admin dashboard to the frontend, opened either in the app design or in the web
 * design, so editors can check how their content looks in both.
 */
export const FrontendModeLinks: React.FC<{ locale: Locale }> = ({ locale }) => (
  <>
    <Button
      el="anchor"
      url={APP_MODE_URL}
      newTab
      buttonStyle="pill"
      size="small"
      margin={false}
      icon={<ExternalLinkIcon aria-hidden />}
    >
      {openAppModeLabel[locale]}
    </Button>
    <Button
      el="anchor"
      url="/"
      newTab
      buttonStyle="pill"
      size="small"
      margin={false}
      icon={<ExternalLinkIcon aria-hidden />}
      // not `onClick`: Payload's button then prevents the link from opening
      extraButtonProps={{ onClick: leaveAppMode, onAuxClick: leaveAppMode }}
    >
      {openWebModeLabel[locale]}
    </Button>
  </>
);
